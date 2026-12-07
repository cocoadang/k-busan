"""Audit the current school metric and derive measured boundary-distance fallbacks."""
import argparse,collections,csv,io,json,re,zipfile
from pathlib import Path
import osmium
from pyproj import Transformer
from shapely import from_wkb,make_valid
from shapely.geometry import Point,Polygon
from shapely.ops import transform,unary_union

project=Transformer.from_crs(4326,5186,always_xy=True).transform
schoolbase='https://www.data.go.kr/data/15021148/standard.do'
def namekey(n): return re.sub(r'[^가-힣a-z0-9]', '', n.lower()).removesuffix('등학교')
def school_file(path):
 by=collections.defaultdict(list)
 with zipfile.ZipFile(path) as z:
  for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig')):
   if r['학교급구분']!='초등학교' or r['운영상태']!='운영' or not r['위도'] or not r['경도']: continue
   lon,lat=float(r['경도']),float(r['위도'])
   if not (125.4<lon<129.5 and 34.5<lat<38.7): continue
   by[namekey(r['학교명'])].append((r['학교ID'],r['학교명'],Point(project(lon,lat))))
 return by

class Campuses(osmium.SimpleHandler):
 def __init__(self,names):
  super().__init__();self.names=names;self.factory=osmium.geom.WKBFactory();self.by=collections.defaultdict(dict)
 def area(self,a):
  if a.tags.get('amenity')!='school':return
  names={namekey(a.tags.get(f,'')) for f in ('name','name:ko','official_name','alt_name')} & self.names
  if not names:return
  try:
   poly=make_valid(transform(project,from_wkb(bytes.fromhex(self.factory.create_multipolygon(a)))))
   if not 1800<=poly.area<=200000:return
   ref='way' if a.from_way() else 'relation'
   for n in names: self.by[n][ref,a.orig_id()]=poly
  except (ValueError,RuntimeError):pass

def footprint(row):
 outline=row.get('outline')
 if not outline:return None
 try:
  polys=[make_valid(Polygon(*[[(project(lon,lat)) for lat,lon in ring] for ring in rings][:1],holes=[[(project(lon,lat)) for lat,lon in ring] for ring in rings[1:]])) for rings in outline]
  out=unary_union(polys)
  return out if out.area>1000 else None
 except (ValueError,TypeError): return None

def main():
 p=argparse.ArgumentParser();p.add_argument('directory');p.add_argument('schools');p.add_argument('repo');p.add_argument('out');p.add_argument('--pbf');a=p.parse_args()
 old_review=json.load(open(Path(a.repo)/'src/housing/aptReviewedSchoolRoutes.json'))['complexes']
 catalog=json.load(open(a.directory));schools=school_file(a.schools)
 outlines=Campuses(set(schools))
 if a.pbf:outlines.apply_file(a.pbf,locations=True,idx='flex_mem',filters=[osmium.filter.KeyFilter('amenity','name','name:ko','official_name','alt_name')])
 out=Path(a.out);out.mkdir(exist_ok=True,parents=True);evidence={}
 summary=collections.Counter()
 with (out/'Apt-초등학교-최단거리-전수점검.csv').open('w',encoding='utf-8-sig',newline='') as stream:
  w=csv.writer(stream);w.writerow(['단지ID','지역','단지','기존 학교 항목','기존점수','실거리 확인 등급','학교명','학교ID','산출 거리(m)','기존 거리(m)','거리 기준 점수','검토 결과','출처'])
  for r in catalog['directory']:
   summary['total']+=1;g=r['grades'][5];label=g.get('label') or '';m=re.search(r'(?:보행망|도보망?|직선거리)\s+([\d,]+)\s*m',label);old=int(m[1].replace(',','')) if m else None
   score=g.get('score');aptid=r['id'];oldnames=label.split(' · ')[0];official='공식 통학구역' in label or g.get('source','').endswith('15159265/fileData.do')
   if oldnames.startswith('단지 '):
    oldnames=re.sub(r' (?:정문|후문|출입구)$','',label.split(' · ')[1]) if ' · ' in label else ''
   if oldnames.startswith(('추정','학교')): oldnames=''
   apt=footprint(r)
   pt=Point(project(r['coordinates'][1],r['coordinates'][0]));options=[]
   for n in oldnames.split(' / '):
    for schoolid,name,position in schools[namekey(n)]:
     if pt.distance(position)>5000:continue
     shapes=[(poly.distance(position),-poly.area,ref,poly) for ref,poly in outlines.by[namekey(name)].items() if poly.distance(position)<=100]
     src=schoolbase;geom=position;kind='schoolPoint'
     if shapes:
      _,_,ref,poly=min(shapes);geom=poly;src=f'https://www.openstreetmap.org/{ref[0]}/{ref[1]}';kind='campus'
     distance=(apt if apt is not None else pt).distance(geom)
     options.append((distance,name,schoolid,kind,src))
   pick=min(options,default=None); d=name=sid=kind=src=proposed=''
   verified=g.get('adjacentSchool') or aptid in old_review or (g.get('crossings') is not None and not g.get('pending'))
   if not pick:state='기존 학교명을 공식 위치자료와 연결하지 못함'
   else:
    distance,name,sid,kind,src=pick;d=round(distance)
    summary[kind]+=1
    if apt is None:state='단지 경계 없음: 기준점 비교만'
    else:
     summary['boundary']+=1;summary[kind+'Boundary']+=1
     proposed=min(8,10-sum(d>x for x in (100,150,200,275,350,425,500,625,750,1000)))
     if verified:state='검토된 통학 근거 유지'
     elif '등록 출입구 기준' in label and old is not None:state='등록 출입구 보행거리 유지'
     elif kind!='campus':state='학교 경계 미확인: 공식 학교 위치 기준 참고'
     elif not official:state='배정 확증 없음: 거리 참고'
     elif type(score) is int and old is not None:
      state='거리 기준 점수 변경' if proposed!=score else '거리 기준 점수 일치'
      evidence[aptid]={'meters':d,'name':name,'schoolId':sid,'source':src,'oldMeters':old,'oldScore':score,'score':proposed}
      if proposed!=score:summary['up' if proposed>score else 'down']+=1
     else:state='운영 거리 확인 필요'
   summary[state]+=1
   basis={'schoolPoint':'학교 공식 위치점','campus':'공개 학교 경계'}.get(kind,'')
   w.writerow([aptid,r.get('region'),r['name'],label,score,(('단지 경계' if apt is not None else '단지 기준점')+' → '+basis) if basis else '',name,sid,d,old,proposed,state,src])
 rows = [(key,[r['name'],r['meters'],r['oldMeters'],r['source'].removeprefix('https://www.openstreetmap.org/'),r['schoolId'],r['score']]) for key,r in sorted(evidence.items())]
 (out/'aptSchoolBoundaryDistances.json').write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v,ensure_ascii=False) for k,v in rows)+'\n}\n',encoding='utf-8')
 print(dict(summary))
if __name__=='__main__':main()
