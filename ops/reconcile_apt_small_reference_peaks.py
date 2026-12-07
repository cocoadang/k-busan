"""Confirm monthly size-band peaks against archived official Seoul sale rows.

Run from the repository root with the normalized OA-21275 CSV.gz and its
extraction date. No maximum is inferred from a multi-sale aggregate: exact
complex, month and area band, count and unrounded sum must reconcile.
"""
from collections import defaultdict
from decimal import Decimal as D
import argparse,csv,gzip,json,hashlib,re,unicodedata,ast
from pathlib import Path
args=argparse.ArgumentParser()
args.add_argument('seoul_csv_gz',type=Path)
args.add_argument('snapshot',help='official snapshot extraction date (YYYY-MM-DD)')
opts=args.parse_args()
p=Path('src/housing/aptSmallReference.json')
raw=json.loads(p.read_text())
targets=json.loads(Path('src/housing/aptYongsanReviewedTargets.json').read_text())
def nk(s):
 return re.sub(r'아파트$', '', re.sub(r'[^\w]', '', unicodedata.normalize('NFKC',s).casefold()).replace('_',''))
tree=ast.parse(Path('ops/build_apt_small_reference.py').read_text())
aliases=next(ast.literal_eval(x.value) for x in tree.body if isinstance(x,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='REVIEWED_NAMES' for t in x.targets))
mapping={(t['district'],t['dong'],lot,alias):t['referenceId'] for t in targets if not t['aptId'] for lot,alias in t['saleNames']}
by=defaultdict(set);excluded=defaultdict(set)
with gzip.open(opts.seoul_csv_gz,'rt',encoding='utf-8') as f:
 for r in csv.DictReader(f):
  district,dong=r['district'],r['dong']
  if not r['lot_main'] or not r['floor']: continue
  lot=('산' if r['parcel_kind']=='2' else '')+f"{int(r['lot_main'])}-{int(r['lot_sub'] or 0)}"
  name=nk(r['name']); special=mapping.get((district,dong,lot,name))
  ident=special or hashlib.sha256(f'{district}/{dong}/{lot}'.encode()).hexdigest()[:24]
  alias=aliases.get((district,dong,lot)); name=alias[1] if alias and alias[0]==name else name
  key=(ident,r['contract_yyyymmdd'][:6],'' if special else name)
  a,price,floor=D(r['area_m2']),int(r['amount_manwon']),int(r['floor'])
  if a<59 or a>=1000 or price<=0 or floor<=0: continue
  item=(r['contract_yyyymmdd'],a,price,floor)
  if r['cancellation_yyyymmdd'] or r['dealing']=='직거래': excluded[key].add(item)
  elif r['dealing']=='중개거래': by[key].add(item)
out={}; counts=[0,0]
for index,(_,_,month,ident,buckets,_,label,others) in enumerate(raw['rows']):
  special=ident in mapping.values()
  name=nk(label)
  district,dong=raw['rows'][index][:2]
  for (d,h,lot),(old,new) in aliases.items():
   if (d,h,old)==(district,dong,name) and hashlib.sha256(f'{d}/{h}/{lot}'.encode()).hexdigest()[:24]==ident: name=new;break
  key=(ident,month,'' if special else name)
  grouped=defaultdict(list)
  for _,a,price,_ in by[key]-excluded[key]: grouped[int(a)].append(D(59)*price/a)
  for area,count,total in [(59,*buckets[0]),(84,*buckets[1]),*others]:
   if area<59 or count<2: continue
   counts[1]+=1
   values=grouped[area]
   if len(values)==count and abs(sum(values)-D(str(total)))<=D('0.00000501'):
    out.setdefault(index,[]).extend([area,round(float(max(values)),5)])
    counts[0]+=1
print('matched, total',counts)
Path('src/housing/aptSmallReferencePeaks.json').write_text(json.dumps(dict(snapshot=opts.snapshot,aggregateSha256=hashlib.sha256(p.read_bytes()).hexdigest(),rows=out),separators=(',',':'))+'\n')
