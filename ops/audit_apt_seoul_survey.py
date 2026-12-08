"""Preview Seoul's official survey-point relief; do not mutate production."""
import argparse, gzip, json
from collections import Counter
from pathlib import Path
import numpy as np
from osgeo import ogr
from pyproj import Transformer
from scipy.spatial import cKDTree

p=argparse.ArgumentParser()
p.add_argument('asset_dir',type=Path)
p.add_argument('reference_dir',type=Path)
p.add_argument('out',type=Path)
p.add_argument('directory',type=Path)
args=p.parse_args()
ogr.UseExceptions()
idx=json.loads((args.asset_dir/'index.json').read_text())
packs={int(f.stem):f.read_bytes() for f in args.asset_dir.glob('*.pack')}
rows={}
for layer in ('tiles','extra','precision','renumbered'):
 for k,start,n in idx.get(layer,{}).values():
  for item in json.loads(gzip.decompress(packs[k][start:start+n])):
   i=item[0]
   if i not in idx.get('withdrawn',[]):
    rows[idx.get('aliases',{}).get(i,i)]=item

def sample_layer(g):
 path=next((args.reference_dir/g).rglob('N3P_F002.shp'))
 ds=ogr.Open(str(path)); layer=ds.GetLayer()
 if layer.GetSpatialRef().GetAuthorityCode(None)!='5174':
  raise ValueError('unexpected terrain CRS')
 data=[]
 for f in layer:
  z=f['HEIGHT']; v=f.GetGeometryRef()
  if v and z is not None and f['NUME']==z and np.isfinite(z) and -10<=z<=900:
   data.append((v.GetX(),v.GetY(),z))
 a=np.array(data)
 return a,cKDTree(a[:,:2])

facts=args.asset_dir.parent.parent/'apt-catalog-facts'/'20261208'
seoul={'catalog-'+i for f in facts.glob('?.json') for i,r in json.loads(f.read_text()).items() if r[1].startswith(('서울 ','서울특별시 '))}
seoul.update(r['id'] for r in json.loads(args.directory.read_text())['directory'] if r.get('region')=='서울')
samples=[sample_layer(g) for g in ('raw1','raw2')]
xy=Transformer.from_crs(4326,5174,always_xy=True)
out={}; rejected=Counter()
for i,(_,name,(lat,lon),bounds,_) in rows.items():
 # Province supplied independently from the shipped catalog facts for catalog IDs.
 # Scope is set using the registry and not inferred from the name or bounding box.
 if i not in seoul:
  continue
 x,y=xy.transform(lon,lat)
 obs=[]
 for data,tree in samples:
  a=data[tree.query_ball_point([x,y],210)]
  if len(a)<10: break
  d=a[:,:2]-[x,y]
  a=a[np.hypot(d[:,0],d[:,1])>=60]
  if len(a)<10 or len(set(zip(a[:,0]>=x,a[:,1]>=y)))<4: break
  lo,hi=np.percentile(a[:,2],[10,90])
  obs.append([round(float(lo),2),round(float(hi),2),len(a)])
 if len(obs)<2:
  rejected['insufficient survey coverage']+=1;continue
 a,b=obs; t=lambda z: sum(z>limit for limit in (2.5,5,7.5,10,15,20,25,30,35,45))
 if max(abs(a[j]-b[j]) for j in (0,1))>5 or t(a[1]-a[0])!=t(b[1]-b[0]):
  rejected['edition disagreement']+=1;continue
 out[i]={'complex':name,'range_m':round(b[1]-b[0],2),'score':10-t(b[1]-b[0]),'editions':obs}
args.out.write_text(json.dumps({'registryChecked':len(seoul),'withBoundary':sum(i in seoul for i in rows),'rejected':rejected,'observations':out},ensure_ascii=False,indent=2)+'\n')
print('registry',len(seoul),'boundaries',sum(i in seoul for i in rows),'observations',len(out),'rejected',rejected)
