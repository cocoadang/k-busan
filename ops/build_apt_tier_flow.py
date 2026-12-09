"""Offline only: build the Apt flow from existing official ordinary-sale exports."""
from pathlib import Path
from collections import defaultdict,Counter
import argparse,calendar,csv,hashlib,json,re,unicodedata
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--input',required=True,type=Path,help='Directory of checksum-verified inputs (see ops/apt-tier-flow.md)')
parser.add_argument('--out',required=True,type=Path)
parser.add_argument('--audit',required=True,type=Path)
args=parser.parse_args()
H=args.input
R=Path(__file__).resolve().parents[1]
def load(p):return json.loads(Path(p).read_text())
def dump(p,o):Path(p).write_text(json.dumps(o,ensure_ascii=False,separators=(',',':'))+'\n')
months=['2025-06','2025-09','2025-12','2026-03','2026-06','2026-09','2026-11']
periods=[]
for m in months:
 y,n=map(int,m.split('-')); prev=y*12+n-1-5
 periods.append({'label':m,'start':f'{prev//12:04d}-{prev%12+1:02d}-01','end':f'{m}-{calendar.monthrange(y,n)[1]}'})
def norm(s):
 return re.sub(r'[^가-힣a-z0-9]','',unicodedata.normalize('NFKC',s or '').lower())
def name(s):return norm(s).removesuffix('아파트').removesuffix('apt')
def rd(s):
 m=re.search(r'([\w·.\-]+(?:로|길))\s+(\d+(?:-\d+)?)(?:\s|\)|$)',s or '')
 return norm(''.join(m.groups())) if m else ''
def loc(s):
 s=re.sub(r'경기도\s+(고양|용인|화성|수원|성남|부천|안산|안양)(?=[가-힣]+구)',r'경기도 \1시 ',s or '')
 return norm(s)
def lot(s):
 m=re.fullmatch(r'(산\s*)?(\d+)(?:-(\d+))?(?:번지)?',(s or '').strip())
 return ((('산' if m[1] else '')+str(int(m[2]))),str(int(m[3] or 0))) if m else None
def parcel(s):
 m=re.fullmatch(r'(.+?[동리읍면])\s+((?:산\s*)?\d+(?:-\d+)?)(?:번지)?',(s or '').strip())
 return (loc(m[1]),lot(m[2])) if m else None
S=load(H/'tiers.json')
baseline={i:x for i,x in enumerate(S['rows'])}
wanted=defaultdict(list)
for i,v in baseline.items():
 for r in v.get('rankedComparisons',[]):
  id=r.get('marketId') or r.get('id')
  if id and r.get('homes',0)>=400 and r.get('tradeKind',0)==0:wanted[id].append((i,r))
direct=defaultdict(set)
reviewed={}
for p in (R/'src/housing/apt-map-outlines').glob('market-*.json'):
 reviewed.update(load(p))
full_directory=load(H/'directory.json')['directory']
for d in full_directory:
 id=d['id']
 if not d.get('parcel') or not d.get('approvalDate') or not d.get('district') or not d.get('dong'):continue
 ad=d.get('address',''); district=d['district']; seoul=ad.startswith('서울') or d['region']=='서울'
 city=re.search(r'^경기도 (\S+[시군])(?:\s|$)',ad)
 if not seoul and district.endswith('구') and city and not district.startswith(city[1]+' '):district=city[1]+' '+district
 l=(loc(('서울특별시' if seoul else '경기도')+' '+district+' '+d['dong']),lot(d['parcel']))
 if l[1]:direct[id].add((name(d['name']),d['approvalDate'][:4],l,rd(ad)))
for r in csv.DictReader((H/'kapt-stock.csv').open(encoding='utf-8-sig')):
 id='catalog-'+r['id']
 if id not in wanted:continue
 prefix=' '.join(dict.fromkeys(x for x in (r['province'],r['municipality'],r['district'],r['legalEupMyeon'],r['legalDong']) if x))
 l=parcel(prefix+' '+r['parcel'])
 if l and r['approved']:direct[id].add((name(r['name']),r['approved'][:4],l,rd(r['address'])))
for i in wanted:
 r=reviewed.get(i,{})
 if r.get('officialAptId') in direct:
  direct[i].update(direct[r['officialAptId']])
 pnu=r.get('pnu'); evidence=r.get('referenceSource') or {}
 if isinstance(pnu,str) and len(pnu)==19 and r.get('approvalDate') and evidence.get('saleRegisterName') and r.get('district') and r.get('dong'):
  p=('서울특별시' if pnu.startswith('11') else '경기도')+' '+r['district']+' '+r['dong']
  l=(loc(p), (('산' if pnu[10]=='2' else '')+str(int(pnu[11:15])),str(int(pnu[15:19]))))
  direct[i].add((name(evidence['saleRegisterName']),r['approvalDate'][:4],l,rd(r.get('address'))))
proof={}
for jobs in sorted(H.glob('evidence-*')):
 for p in jobs.glob('*-evidence.json'):
  if p.name not in ('A-evidence.json','catalog-evidence.json'):continue
  for i,r in load(p).items():
   if i in wanted:
    src,y,road=r['reported'];proof[i]=((r['legal'],tuple(r['lot'])),src,y)
reb=defaultdict(set)
for p in csv.DictReader((H/'reb.csv').open(encoding='cp949')):
 if p['단지종류']!='1' or not p['주소'].startswith(('서울특별시 ','경기도 ')): continue
 l=parcel(p['주소']); names=frozenset(name(p[k]) for k in ('단지명_공시가격','단지명_건축물대장','단지명_도로명주소') if p[k])
 if l and names and p['사용승인일']:reb[l].add((p['단지고유번호'].strip(),p['사용승인일'][:4],names,rd(p['도로명주소'])))
allrows=defaultdict(list)
rawvenues=defaultdict(set)
rowsByPeriod=Counter()
def add(rid,ds,a,price,floor,broker,cancelled,road=''):
 if '2025-01-01'<=ds<='2026-11-30' and a>0 and price>0:
  rawvenues[rid].add(road)
  allrows[rid].append((ds,a,price,floor,broker,cancelled))
  rowsByPeriod[(rid[0][0][:2],ds[:7])]+=1
archives=[H/'seoul-molit.csv',H/'gyeonggi-molit-1.csv',H/'gyeonggi-molit-2.csv']
for p in archives:
 with p.open(encoding='cp949',newline='') as stream:
  for line in stream:
   if line.startswith('"NO"'):break
  for r in csv.DictReader(stream,fieldnames=next(csv.reader([line]))):
   m=r['계약년월']; ds=f'{m[:4]}-{m[4:]}-{int(r["계약일"]):02d}'; l=(loc(r['시군구']),lot(r['번지']))
   if l[1]:
    add((l,name(r['단지명']),r['건축년도']),ds,float(r['전용면적(㎡)']),int(r['거래금액(만원)'].replace(',','')),int(r['층']),r['거래유형']=='중개거래',r['해제사유발생일']!='-',rd(r['도로명']))
seoul=H/'seoul-linked.csv'
with seoul.open(encoding='cp949',newline='') as stream:
 for r in csv.DictReader(stream):
  m=r['계약일']
  if not m or not ('20250101'<=m<'20251201') or r['건물용도']!='아파트' or r['권리구분'].strip():continue
  if r['지번구분명']=='산':continue
  if not all(r[k].strip() for k in ('건물명','건물면적(㎡)','물건금액(만원)','층','본번','부번')):continue
  ds=f'{m[:4]}-{m[4:6]}-{m[6:]}'
  l=(loc('서울특별시 '+r['자치구명']+' '+r['법정동명']),lot(r['본번']+'-'+r['부번']))
  if l[1]:add((l,name(r['건물명']),r['건축년도']),ds,float(r['건물면적(㎡)']),int(r['물건금액(만원)']),int(float(r['층'])),r['신고구분']=='중개거래',bool(r['취소일'].strip()))
# Never join a historical series by name alone. Existing reviewed MOLIT examples
# may also establish a name/lot identity when multiple exact contracts agree.
targets=set()
for i in wanted:
 if i not in proof and i in reviewed and reviewed[i].get('rows'):
  targets.update(tuple(q) for q in reviewed[i]['rows'])
byTuple=defaultdict(set)
for k,rs in allrows.items():
 for row in rs:
  if not row[5] and row[:4] in targets:byTuple[row[:4]].add(k)
byTupleKeys=defaultdict(list)
for k in allrows:byTupleKeys[k[0][0]].append(k)
mapping={}
historic_groups={}
# Official 서울시 2025-136 designation plus the unified OpenApt A13511004
# (1,924 households). Each parcel/report phase also has the same civic road
# address 압구정로 151 in the MOLIT original. This is one management complex and
# each underlying report cohort is kept separate before computing its peak.
sinhyeondae_place='서울특별시강남구압구정동'
sinhyeondae=[
 ((sinhyeondae_place,('426','0')),'신현대9차','1982'),
 ((sinhyeondae_place,('433','0')),'신현대11차','1983'),
 ((sinhyeondae_place,('434','0')),'신현대12차','1982'),
]
assert all(k in allrows and '압구정로151' in rawvenues[k] for k in sinhyeondae)
historic_groups['A13511004']=sinhyeondae
tied=(H/'live-ties.json')
live=load(tied) if tied.is_file() else {}
for i in wanted:
 if i in proof and proof[i] in allrows:
  mapping[i]=proof[i];continue
 hits=set()
 for n,y,l,road in direct[i]:
  k=l,n,y
  if k in allrows and (not road or road in rawvenues[k]):hits.add(k)
  alias=[r for r in reb.get(l,[]) if r[1]==y and n in r[2] and (not road or r[3]==road)]
  if len(alias)==1:
   rr=alias[0]
   rh={(l,a,y) for a in rr[2] if (l,a,y) in allrows and rr[3] and rr[3] in rawvenues[(l,a,y)]}
   if len(rh)==1:hits |= rh
 if not hits:
  # Optional locality prefix, but only when parcel, approval year and full
  # numbered road address match the exact official report independently.
  for n,y,l,road in direct[i]:
   if not road:continue
   dong=next((d['dong'] for d in full_directory if d['id']==i),'')
   prefix=name(dong).removesuffix('동')
   if prefix and len(prefix)>=2:
    for kname in {n.removeprefix(prefix),prefix+n}-{n}:
     kk=(l,kname,y)
     if kk in allrows and road in rawvenues[kk]:hits.add(kk)
 if not hits and isinstance(live.get(i),list):
  possible=defaultdict(set)
  for n,y,l,road in direct[i]:
   if not road:continue
   keys=[k for k in byTupleKeys.get(l[0],[]) if k[2]==y and road in rawvenues[k]]
   known={tuple(row) for row in live[i] if row[0]>='2025-12-01'}
   for k in keys:
    dates={r[0] for r in allrows[k] if not r[5] and r[:4] in known}
    if len(dates)>=2:possible[k] |= dates
  hits=set(possible)
 if not hits and i in reviewed and reviewed[i].get('approvalDate'):
  r=reviewed[i]; y=r['approvalDate'][:4]; road=rd(r.get('address'))
  agree=defaultdict(set)
  for q in r.get('rows',[]):
   for k in byTuple[tuple(q)]:
    if k[2]==y and (road and road in rawvenues[k]):agree[k].add(q[0])
  hits={k for k,v in agree.items() if len(v)>=2}
 if len(hits)==1:mapping[i]=hits.pop()
used=defaultdict(list)
for i,k in mapping.items():used[k].append(i)
for i,ks in historic_groups.items():
 for k in ks:used[k].append(i)
for k,ids in used.items():
 if len(set(ids))>1:
  for i in ids:mapping.pop(i,None)
def period_values(keys):
 rows=[r for k in keys for r in allrows[k]]
 reported={r[:4] for r in rows if r[4] and not r[5] and r[1]>=59}
 return [[max((p/a for d,a,p,f in reported if v['start']<=d<=v['end']),default=0),sum(v['start']<=d<=v['end'] for d,a,p,f in reported)] for v in periods]
per={i:period_values([k]) for i,k in mapping.items()}
per.update({i:period_values(keys) for i,keys in historic_groups.items()})
result={}
for j,a in baseline.items():
 seen=set(); reps=[]
 for r in a.get('rankedComparisons',[]):
  i=r.get('marketId') or r.get('id')
  if i and i not in seen and len(wanted.get(i,[]))==1:
   seen.add(i); reps.append((i,r))
 fixed=[(i,r) for i,r in reps if i in per and all(v[1] for v in per[i])]
 # At least two entities in multi-representative living areas; no substitution.
 minimum=1 if len(reps)==1 and len(a.get('rankedComparisons',[]))==1 else 2
 vals=[]
 if len(fixed)>=minimum:
  h=sum(r['homes'] for i,r in fixed)
  vals=[[round(sum(per[i][j][0]*r['homes'] for i,r in fixed)/h),sum(per[i][j][1] for i,r in fixed)] for j in range(len(periods))]
 result[a['name']]={'district':a['district'],'total':len(a.get('rankedComparisons',[])),'sample':[[i,r['name'],r['homes']] for i,r in fixed] if vals else [],'points':vals}
assert all(rowsByPeriod[(p,m)]>100 for p in ('서울','경기') for m in [f'{y}-{j:02d}' for y in (2025,2026) for j in range(1,13 if y==2025 else 12)])
assert result['압구정']['points'],'anchor not established'
assets={'version':1,'periods':periods,'anchor':'압구정','areas':result,'sources':{'seoul':'https://data.seoul.go.kr/dataList/OA-21275/S/1/datasetView.do','molit':'https://rt.molit.go.kr/pt/xls/xls.do'}}
dump(args.out,assets)
dump(args.audit,{'matched':mapping,'verifiedGroupedIds':historic_groups,'counts':{str(k):v for k,v in rowsByPeriod.items()},'fingerprints':{p.name:hashlib.file_digest(p.open('rb'),'sha256').hexdigest() for p in [seoul,*archives]},'matchedPeriodValues':per})
print('wanted',len(wanted),'matched',len(set(mapping) | set(historic_groups)),'shown',sum(bool(v['points']) for v in result.values()),'areas',len(result))
print('anchor',result['압구정']); print('unrated',[k for k,v in result.items() if not v['points']])
