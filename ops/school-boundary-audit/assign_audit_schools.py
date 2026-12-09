from osgeo import gdal, ogr, osr
import argparse, collections, csv, hashlib, io, json, math, pathlib, tempfile, zipfile
gdal.UseExceptions()
p=argparse.ArgumentParser(description='Match the complete complex polygon to an official unique elementary-school district.')
p.add_argument('stock_json', type=pathlib.Path)
p.add_argument('zone_zip', type=pathlib.Path)
p.add_argument('zone_school_link_zip', type=pathlib.Path)
p.add_argument('output_json', type=pathlib.Path)
args=p.parse_args()
INPUTS=[args.stock_json]
ZONE=args.zone_zip
LINK=args.zone_school_link_zip
links=collections.defaultdict(dict)
with zipfile.ZipFile(LINK) as z, z.open(z.namelist()[0]) as f, io.TextIOWrapper(f,encoding='utf-8-sig') as stream:
 for row in csv.DictReader(stream):
  if row['학교급구분']=='초등학교' and row['학교ID'].strip():
   links[row['학구ID'].strip()][row['학교ID'].strip()]=row['학교명'].strip()
with tempfile.TemporaryDirectory() as tmp:
 with zipfile.ZipFile(ZONE) as z:
  for member in z.namelist():
   ext=member.split('.')[-1]
   if ext in {'shp','shx','prj','dbf','cpg'}:
    (pathlib.Path(tmp)/('zones.'+ext)).write_bytes(z.read(member))
 ds=ogr.Open(tmp); layer=ds.GetLayer()
 src=osr.SpatialReference(); src.ImportFromEPSG(4326); src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
 dst=layer.GetSpatialRef().Clone(); dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
 tr=osr.CoordinateTransformation(src,dst)
 def envelope_cells(o):
  x,x2,y,y2=o.GetEnvelope()
  return [(i,j) for i in range(math.floor(x/2000),math.floor(x2/2000)+1) for j in range(math.floor(y/2000),math.floor(y2/2000)+1)]
 grid=collections.defaultdict(set); zones=[]
 for feat in layer:
  if feat.GetField('SD_CD') not in {'11','41'}:continue
  geom=feat.GetGeometryRef().Clone()
  if not geom.IsValid():geom=geom.MakeValid()
  idx=len(zones)
  zones.append((feat.GetField('HAKGUDO_ID'),feat.GetField('HAKGUDO_GB'),geom))
  for cell in envelope_cells(geom):grid[cell].add(idx)
 out={'assigned':{},'conflicting':{},'missing':{}}
 counts=collections.defaultdict(collections.Counter)
 for f in INPUTS:
  region=f.name.split('-')[0]
  for key,entry in json.loads(f.read_text()).items():
   assert not any(key in d for d in out.values())
   try:
    parts=[]
    original=ogr.Geometry(ogr.wkbMultiPolygon)
    if not entry.get('outline'):raise ValueError('no outline')
    for rings in entry['outline']:
     polygon=ogr.Geometry(ogr.wkbPolygon)
     for pts in rings:
      ring=ogr.Geometry(ogr.wkbLinearRing)
      for lat,lon in pts:ring.AddPoint_2D(lon,lat)
      ring.CloseRings();polygon.AddGeometry(ring)
     original.AddGeometry(polygon)
    original.Transform(tr)
    if not original.IsValid():original=original.MakeValid()
    area=original.GetArea()
    assert area>0
    candidates=set().union(*(grid[c] for c in envelope_cells(original)))
    hits=[]; mapped={}; has_joint=False; unmatched=[]; union=None
    for i in sorted(candidates):
     zone_id,kind,geom=zones[i]
     if not original.Intersects(geom):continue
     ov=original.Intersection(geom)
     if ov.GetArea()<=0.01:continue
     hits.append(zone_id)
     has_joint |= kind!='0'
     schools=links[zone_id]
     if not schools:unmatched.append(zone_id)
     mapped.update(schools)
     union=ov if union is None else union.Union(ov)
    unseen=area-(union.GetArea() if union is not None else 0.0)
    if has_joint or len(mapped)>1:
     dest='conflicting'; code='joint_or_multiple_schools'
    elif unseen > 0.01 or unmatched or not mapped:
     dest='missing'; code='geometry_not_fully_covered' if unseen>0.01 else 'school_id_unlinked'
    else:
     dest='assigned'; code='unique_full_outline'
    if dest=='assigned':
     (sid,name),=mapped.items()
     out[dest][key]={'schoolId':sid,'schoolName':name,'zoneIds':sorted(hits)}
    else:
     result={'reason':code,'zoneIds':sorted(hits),'uncoveredSqM':round(max(0,unseen),3)}
     if mapped:result['candidateSchoolIds']=sorted(mapped)
     if unmatched:result['unlinkedZoneIds']=sorted(unmatched)
     out[dest][key]=result
   except (RuntimeError,ValueError,AssertionError) as error:
    dest='missing'; code='invalid_geometry';out[dest][key]={'reason':code}
   counts[region][dest]+=1; counts[region][code]+=1
   if sum(counts[region][k] for k in out)%1500==0: print(region,counts[region],flush=True)
 meta={'zoneArchive':ZONE.name,'zoneSource':'https://www.data.go.kr/data/15159265/fileData.do',
       'inputSHA256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (ZONE,LINK,*INPUTS)},
       'regionCounts':{k:dict(v) for k,v in counts.items()},'counts':{k:len(v) for k,v in out.items()},
       'method':'Official non-joint elementary zones only. Positive-area intersections >0.01 m2; uncovered area >0.01 m2 excluded. No campus routes, no assignment claims outside the verified catalog outlines. Keys are the IDs passed in the canonical stock file.'}
 target=args.output_json
 target.write_text(json.dumps({'provenance':meta,**out},ensure_ascii=False,separators=(',',':'))+'\n')
 print(json.dumps(meta,ensure_ascii=False,indent=2))
