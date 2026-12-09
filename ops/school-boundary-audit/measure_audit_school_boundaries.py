import argparse, collections, csv, io, json, pathlib, re, unicodedata, zipfile
import osmium
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.ops import transform
from shapely import from_wkb
from shapely.strtree import STRtree
p=argparse.ArgumentParser(description='Audit projected elementary school-to-complex polygon gaps using verified assignments.')
p.add_argument('stock_json', type=pathlib.Path)
p.add_argument('assigned_json', type=pathlib.Path)
p.add_argument('school_locations_zip', type=pathlib.Path)
p.add_argument('osm_pbf', type=pathlib.Path)
p.add_argument('output_dir', type=pathlib.Path)
args=p.parse_args()
PBF=args.osm_pbf
P=args.school_locations_zip
def norm(s):return re.sub(r'[^가-힣a-z0-9]+','',unicodedata.normalize('NFKC',s).lower()).removesuffix('등학교')
points=collections.defaultdict(set)
with zipfile.ZipFile(P) as z,z.open(z.namelist()[0]) as f,io.TextIOWrapper(f,encoding='utf-8-sig') as s:
 for row in csv.DictReader(s):
  sid=row['학교ID'].strip()
  if row['학교급구분'].strip()!='초등학교': continue
  try: lat,lon=float(row['위도']),float(row['경도'])
  except ValueError: continue
  if 36.8 < lat < 38.4 and 125.8 < lon < 128.1:points[sid].add((norm(row['학교명']),lon,lat))
names={name for pp in points.values() for name,_,_ in pp}
class Boundaries(osmium.SimpleHandler):
 def __init__(self):
  super().__init__()
  self.wkb=osmium.geom.WKBFactory()
  self.polys=collections.defaultdict(dict)
  self.invalid=0
 def area(self,a):
  if a.tags.get('amenity')!='school':return
  labels={norm(v) for tag in ('name','name:ko','official_name','official_name:ko','alt_name','alt_name:ko') for v in a.tags.get(tag,'').split(';') if v}
  hits=labels & names
  if not hits:return
  try:g=from_wkb(bytes.fromhex(self.wkb.create_multipolygon(a)))
  except (RuntimeError,ValueError):self.invalid+=1;return
  if g.is_empty or not g.is_valid or g.area<=0:self.invalid+=1;return
  ident=('way' if a.from_way() else 'relation')+'/'+str(a.orig_id())
  for k in hits:self.polys[k][ident]=g
b=Boundaries(); b.apply_file(str(PBF),locations=True,idx='flex_mem',filters=[osmium.filter.KeyFilter('amenity','type','landuse','name','name:ko','official_name')])
local=Transformer.from_crs(4326,5186,always_xy=True).transform
matches={}; unmatched=collections.Counter()
for sid,pp in points.items():
 if len(pp)!=1:unmatched['missing_or_multiple_official_school_points']+=1;continue
 name,lon,lat=next(iter(pp)); point=Point(lon,lat)
 hits=[(ident,g) for ident,g in b.polys[name].items() if g.covers(point)]
 if len(hits)!=1:unmatched['no_matching_perimeter' if not hits else 'multiple_perimeters']+=1;continue
 ident,g=hits[0]
 matches[sid]=(ident,transform(local,g))
print('campuses',len(matches),unmatched,flush=True)
campuses = list(matches.items())
campus_index = STRtree([entry[1][1] for entry in campuses])
school_names = {}
with zipfile.ZipFile(P) as z, z.open(z.namelist()[0]) as f, io.TextIOWrapper(f,encoding='utf-8-sig') as stream:
 for row in csv.DictReader(stream):
  sid = row['학교ID'].strip()
  if sid in matches and row['학교급구분'].strip() == '초등학교':
   school_names[sid] = row['학교명'].strip()

za=json.loads(args.assigned_json.read_text())['assigned']
stock=json.loads(args.stock_json.read_text())
result={}; omitted={}; by=collections.defaultdict(collections.Counter)
def fmt(e):return json.dumps(e,ensure_ascii=False,separators=(',',':'))+'\n'
for key,r in stock.items():
 group='operating' if r.get('operating') else 'catalog'
 record=za.get(key)
 if not r.get('outline'):status='no_apt_geometry'
 else:
  try:
   complex=MultiPolygon([Polygon([(lon,lat) for lat,lon in rings[0]], [[(lon,lat) for lat,lon in ring] for ring in rings[1:]]) for rings in r['outline']])
   if complex.is_empty or not complex.is_valid: raise ValueError('invalid outline')
   geom=transform(local,complex)
   touching=[]
   for i in campus_index.query(geom,predicate='touches'):
    sid,(ident,school)=campuses[int(i)]
    shared=geom.boundary.intersection(school.boundary).length
    if shared>0:touching.append((shared,sid,ident))
   nearby=[]
   if not touching:
    for i in campus_index.query(geom,predicate='dwithin',distance=5):
     sid,(ident,school)=campuses[int(i)]
     nearby.append((geom.distance(school),sid,ident))
   closest=min(nearby,default=None)
   if closest and 0<closest[0]<=5:
    metres,sid,ident=closest
    status='gap_lte5'
    result[key]={'schoolId':sid,'schoolName':school_names[sid],'boundaryDistanceM':metres,
      'schoolBoundarySource':'https://www.openstreetmap.org/'+ident,'aptBoundarySource':r.get('source'),
      'status':status,'sharedBoundaryM':0,'overlapSqM':0,'name':r['name'],'group':group}
   elif touching:
    shared,sid,ident=max(touching)
    status='contact'
    result[key]={'schoolId':sid,'schoolName':school_names[sid],'boundaryDistanceM':0,
      'schoolBoundarySource':'https://www.openstreetmap.org/'+ident,'aptBoundarySource':r.get('source'),
      'status':status,'sharedBoundaryM':shared,'overlapSqM':0,'name':r['name'],'group':group,
      'touchingSchools':sorted(school_names[hit[1]] for hit in touching)}
   elif record is None:status='unverified_unique_assignment'
   elif record['schoolId'] not in matches:status='unverified_school_geometry'
   else:
    ident,school=matches[record['schoolId']]
    meters=geom.distance(school); shared=geom.boundary.intersection(school.boundary).length
    overlap=geom.intersection(school).area if meters<=0 else 0
    if overlap>0:status='overlap_review'
    elif 5<meters<10:status='gap_lt10'
    elif meters>0:status='gap_ge10'
    else:status='zero_ambiguous'
    result[key]={'schoolId':record['schoolId'],'schoolName':record['schoolName'],'boundaryDistanceM':meters,
      'schoolBoundarySource':'https://www.openstreetmap.org/'+ident,'aptBoundarySource':r.get('source'),
      'status':status,'sharedBoundaryM':shared,'overlapSqM':overlap,'name':r['name'],'group':group}
  except (TypeError,ValueError):status='invalid_apt_geometry'
 if key not in result:omitted[key]={'name':r['name'],'group':group,'reason':status}
 by[group][status]+=1
metrics={'count':len(stock),'groups':{k:dict(v) for k,v in by.items()},'campuses':len(matches)}
parent=args.output_dir
parent.mkdir(parents=True, exist_ok=True)
(parent/'operating-and-catalog-measured.json').write_text(fmt({'metrics':metrics,'results':result,'omitted':omitted}))
(parent/'score-overrides-review.json').write_text(fmt({k:r for k,r in result.items() if r['status'] in {'contact','gap_lt10','overlap_review','point_contact_review'}}))
overrides={k:[v['schoolName'],v['boundaryDistanceM'],v['schoolBoundarySource'].split('openstreetmap.org/')[1],'touch' if v['status']=='contact' else 'near-five' if v['status']=='gap_lte5' else 'near']
 for k,v in sorted(result.items()) if v['status'] in ('contact','gap_lte5','gap_lt10')}
(parent/'threshold-score-overrides-dec09.json').write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(row,ensure_ascii=False) for k,row in overrides.items())+'\n}\n')
print(json.dumps(metrics,ensure_ascii=False,indent=2),flush=True)
