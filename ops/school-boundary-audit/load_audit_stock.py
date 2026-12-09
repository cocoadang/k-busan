"""Read and de-duplicate the Apt boundary release, catalog references and saved directory."""
import argparse, collections, gzip, json, pathlib
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('repository', type=pathlib.Path)
p.add_argument('directory_json', type=pathlib.Path)
p.add_argument('workdir', type=pathlib.Path)
args=p.parse_args()
repo, o = args.repository, args.workdir
o.mkdir(parents=True, exist_ok=True)
packs=repo/'public/apt-catalog-outlines/20261208'  # Current release encoding and epoch
index=json.loads((packs/'index.json').read_text())
by={}
withdrawn=set(index.get('withdrawn',[]))
data={}; stats=collections.Counter()
for band in ('tiles','extra','precision','renumbered','officialCoordinates'):
 for _,(pack,start,l) in index.get(band,{}).items():
  if pack not in data:data[pack]=(packs/f'{pack}.pack').read_bytes()
  for id,name,center,bounds,outline,*src in json.loads(gzip.decompress(data[pack][start:start+l])):
   if id in withdrawn:continue
   canonical=index['aliases'].get(id,id)
   v={'name':name,'coordinates':center,'outline':outline,'source':src[0] if src else 'vworld','catalog':True}
   if canonical in by and id!=canonical and by[canonical].get('original')==canonical:continue
   v['original']=id;by[canonical]=v
   stats[band]+=1
print('catalogShape',len(by),stats,flush=True)
records=repo/'src/housing/apt-map-outlines'
for file in sorted(records.glob('market-*.json')):
 for id,r in json.loads(file.read_text()).items():
  canonical=index['aliases'].get(id,id)
  outline = r.get('outline') if r.get('outlineSource','vworld') not in {'plan','building_layout','building_footprints','project_area','housing_plan','sales_plan'} else None
  if canonical in by:
   by[canonical]['marketOnly']=True
   if outline and by[canonical].get('outline')!=outline:
    by[canonical].update(outline=outline,source=r.get('outlineSource','vworld'),coordinates=r['coordinates'])
   continue
  by[canonical]=dict(name=r['name'], coordinates=r['coordinates'], outline=outline,source=r.get('outlineSource','vworld'),marketOnly=True,original=id)
print('with market',len(by),flush=True)
rows=json.loads(args.directory_json.read_text())['directory']
for r in rows:
 id=r['id'];old=by.get(id,{})
 by[id]=dict(name=r['name'],coordinates=r.get('coordinates') or old.get('coordinates'),outline=r.get('outline') or old.get('outline'),source=r.get('outlineSource') or old.get('source'),operating=True,oldGrade=r.get('grades',[None]*6)[5],marketOnly=False,original=old.get('original',id))
print('total',len(by), 'operating',sum(r.get('operating',False) for r in by.values()),'shape',sum(bool(r.get('outline')) for r in by.values()),flush=True)
(o/'stock.json').write_text(json.dumps(by,ensure_ascii=False,separators=(',',':'))+'\n')
