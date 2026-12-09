"""Rebuild period-specific ranks from ordinary-sale public archives and verified identities."""
import argparse,calendar,csv,datetime as dt,hashlib,json,re,subprocess,unicodedata
from collections import Counter,defaultdict
from pathlib import Path
P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--input',type=Path,required=True)
P.add_argument('--out',type=Path,required=True)
P.add_argument('--audit',type=Path,required=True)
args=P.parse_args()
H=args.input
R=Path(__file__).resolve().parents[1]
def load(p):return json.loads(Path(p).read_text())
def write(p,o):Path(p).write_text(json.dumps(o,ensure_ascii=False,separators=(',',':'))+'\n')
def dict_csv(path,encoding):
 with path.open(encoding=encoding,newline='') as f:
  yield from csv.DictReader(f)
def norm(s):return re.sub(r'[^가-힣a-z0-9]','',unicodedata.normalize('NFKC',s or '').lower())
def name(s):return norm(s).removesuffix('아파트').removesuffix('apt')
def loc(s):
 return norm(re.sub(r'경기도\s+(고양|용인|화성|수원|성남|부천|안산|안양)(?=[가-힣]+구)',r'경기도 \1시 ',s or ''))
def lot(s):
 m=re.fullmatch(r'(산\s*)?(\d+)(?:-(\d+))?(?:번지)?',(s or '').strip())
 return ((('산' if m[1] else '')+str(int(m[2]))),str(int(m[3] or 0))) if m else None
def land(address):
 m=re.fullmatch(r'(.+?[동리읍면가])\s+((?:산\s*)?\d+(?:-\d+)?)(?:번지)?',(address or '').strip())
 return (loc(m[1]),lot(m[2])) if m else None
def road(s):
 m=re.search(r'([\w·.\-]+(?:로|길))\s+(\d+(?:-\d+)?)(?:\s|\)|$)',s or '')
 return norm(''.join(m.groups())) if m else ''
def geo(place):return '서울' if place.startswith('서울') else '경기'
S=load(H/'tiers.json');areas={v['name']:v for v in S['rows']}
primary=load(H/'directory.json')['directory']
market=load(H/'market-dir.json')['directory']
roster=load(H/'roster.json')
aliases=load(H/'aliases.json').get('aliases',{})
reviewed={}
for p in sorted((H/'reviewed').glob('market-*.json')):reviewed.update(load(p))
if (H/'reviewed-latest.json').exists():reviewed.update(load(H/'reviewed-latest.json'))
stock={};claims=defaultdict(set);metadata={};display_set=set();verified_ids=set()
def eligible(id,v):
 h=int(v.get('homes') or 0); c=v.get('coordinates')
 # Only geocoded complexes with ordinary-sale stock enter, plus explicit admin sources.
 if h>=400 and c and len(c)==2 and (v.get('details') or {}).get('rentalShare')!=100:
  metadata[id]={**v,'homes':h}
def claim(i,location,n,y,rd):
 if location and n and re.fullmatch(r'\d{4}', y or ''):
  claims[i].add((location,n,y,rd))
for row in dict_csv(H/'kapt-stock.csv','utf-8-sig'):
 i='catalog-'+row['id']
 r=aliases.get(i,i)
 prefix=' '.join(dict.fromkeys(k for k in (row['province'],row['municipality'],row['district'],row['legalEupMyeon'],row['legalDong']) if k))
 l=land(prefix+' '+row['parcel'])
 d=(row['municipality']+' '+row['district']).strip() if row['province']=='경기도' and row['municipality']!=row['district'] and row['district'] else row['district'] or row['municipality']
 stock[i]={'id':r,'name':row['name'],'district':d,'dong':row['legalDong'] or row['legalEupMyeon'],'homes':int(row['households'] or 0),'approvalDate':row['approved'],'coordinates':roster.get(i,roster.get(r,{})).get('coordinates')}
 if r in roster or i in roster:
  if r.startswith('catalog-'):eligible(r,stock[i])
  claim(r,l,name(row['name']),row['approved'][:4],road(row['address']))
for d in primary:
 i=d['id'];eligible(i,d)
 district=d.get('district') or ''; ad=d.get('address') or ''
 seoul=ad.startswith('서울') or d.get('region')=='서울'
 city=re.search(r'^경기도 (\S+[시군])(?:\s|$)',ad)
 if not seoul and district.endswith('구') and city and not district.startswith(city[1]+' '):district=city[1]+' '+district
 l=(loc(('서울특별시' if seoul else '경기도')+' '+district+' '+(d.get('dong') or '')),lot(d.get('parcel')))
 claim(i,l,name(d.get('name')),(d.get('approvalDate') or '')[:4],road(ad))
market_ids={m['id'] for m in market}
for d in [*market, *({'id':i,**v} for i,v in reviewed.items() if i not in market_ids)]:
 i=d['id']; v=reviewed.get(i,{}); base=metadata.get(i,{})
 if d.get('approvalDate'):
  eligible(i,{**base,**d,'district':d.get('district') or base.get('district') or v.get('district'), 'dong':d.get('dong') or base.get('dong') or v.get('dong')})
 if v.get('officialAptId') in claims:claims[i].update(claims[v['officialAptId']])
 p=v.get('pnu'); evidence=v.get('referenceSource') or {}
 if isinstance(p,str) and len(p)==19 and v.get('approvalDate') and evidence.get('saleRegisterName') and v.get('district') and v.get('dong'):
  s=('서울특별시' if p.startswith('11') else '경기도')+' '+v['district']+' '+v['dong']
  l=(loc(s),(('산' if p[10]=='2' else '')+str(int(p[11:15])),str(int(p[15:19]))))
  claim(i,l,name(evidence['saleRegisterName']),v['approvalDate'][:4],road(v.get('address')))
# Exact user-reviewed current matches shape the same living-area model; historical selection
# otherwise ranks the entire eligible population, without preferential latest-period picks.
fixed={};maybe_same=defaultdict(set)
for area,v in areas.items():
 for row in v.get('rankedComparisons',[]):
  i=row.get('marketId') or row.get('id')
  if not i or row.get('tradeKind',0)!=0:continue
  display_set.add(i);fixed[i]=area
  if i in metadata:
   if not metadata[i].get('district'):metadata[i]['district']=v['district']
   if not metadata[i].get('dong') and len(v.get('dongs',[]))==1:metadata[i]['dong']=v['dongs'][0]
review_rules=load(H/'selection.json')['selection']
for area,rule in review_rules.items():
 for group in rule.get('include',[]):
  ids=[k[6:] if k.startswith('large:') else 'catalog-'+k[10:] for k in group]
  for i in ids:maybe_same[i].update(ids)
# Imported verified link proof only for these site IDs; aliases can be stale under redevelopment,
# so a name still has to resolve to the same current parcel/year in the raw archive.
exact={}
for f in sorted(H.glob('evidence-*/[Ac]*-evidence.json')):
 if f.name not in ('A-evidence.json','catalog-evidence.json'):continue
 for i,r in load(f).items():
  if i in metadata:
   rn,y,rr=r['reported']; exact[i]=((r['legal'],tuple(r['lot'])),rn,y)
if (H/'new-proptech-proof.json').exists():
 for i,v in load(H/'new-proptech-proof.json').items():
  _,rn,_,l,_,y,*_=v
  if i in metadata:exact[i]=((l[0],tuple(l[1])),rn,y)
reference_stock=defaultdict(set); current_register_by_road=defaultdict(set); current_register_by_name=defaultdict(set)
for row in dict_csv(H/'reb.csv','cp949'):
 addr=row['주소']
 if row['단지종류']!='1' or not addr.startswith(('서울특별시 ','경기도 ')):continue
 l=land(addr)
 names=frozenset(name(row[k]) for k in ('단지명_공시가격','단지명_건축물대장','단지명_도로명주소') if row[k])
 y=row['사용승인일'][:4]
 if l and names and re.fullmatch(r'\d{4}',y):
  rr=road(row['도로명주소']); register=(row['단지고유번호'],y,names,rr); reference_stock[l].add(register)
  if rr and row['세대수'].isdigit():
   h=int(row['세대수']); current_register_by_road[l[0],rr].add((l,register,h))
   for alias in names:current_register_by_name[l[0],alias,y,h].add((l,register))
data=defaultdict(set);months=Counter();venues=defaultdict(set);canceled=defaultdict(set)
# Source windows must not overlap (city exports win before Seoul MOLIT window).
def ingest(l,n,y,r,via,dd,a,price,floor,cancel):
 if not(dd and '2006-01-01'<=dd<='2026-11-30' and l and l[1]):return
 months[(geo(l[0]),dd[:7])]+=1
 if a<59 or price<=0 or via=='직거래' or (via not in ('중개거래','중개') and dd>='2021-11-01'):return
 if not n or not re.fullmatch(r'\d{4}',y or '') or int(y)>int(dd[:4]):return
 key=(l,n,y);venues[key].add(r)
 event=(dd,a,price,floor)
 if cancel:canceled[key].add(event)
 else:data[key].add(event)
def deal(s):
 return f'{s[:4]}-{s[4:6]}-{s[6:]}' if s and len(s)==8 and s.isdecimal() else s if s and re.fullmatch(r'\d{4}-\d{2}-\d{2}',s) else ''
histfiles=list(sorted(H.glob('seoul-era-*.csv')))
# A single authoritative city export per period, no overlapping date years.
for p in histfiles:
 for r in dict_csv(p,'utf-8-sig'):
  dd=deal(r['계약일'])
  if not dd or dd>='2025-12-01' or r['건물용도']!='아파트' or r['권리구분'].strip():continue
  a,pay=r['건물면적(㎡)'],r['물건금액(만원)']
  if not a.strip() or not pay.strip() or not r['본번'].strip():continue
  l=(loc('서울특별시 '+r['자치구명']+' '+r['법정동명']),lot(('산' if r['지번구분명']=='산' else '')+r['본번']+'-'+(r['부번'] or '0')))
  ingest(l,name(r['건물명']),r['건축년도'],'',r['신고구분'].strip(),dd,float(a),int(pay.replace(',','')),r['층'],bool(r['취소일'].strip() and r['취소일'].strip()!='-'))
for p in sorted(H.glob('*-molit*.csv')):
 with p.open(encoding='cp949',newline='') as f:
  for h in f:
   if h.startswith('"NO"'):break
  else:raise ValueError(f'Missing MOLIT header {p.name}')
  for r in csv.DictReader(f,fieldnames=next(csv.reader([h]))):
   m=r['계약년월'];dd=f'{m[:4]}-{m[4:]}-{int(r["계약일"]):02d}';l=(loc(r['시군구']),lot(r['번지']))
   if p.name.startswith('seoul') and dd<'2025-12-01':continue
   ingest(l,name(r['단지명']),r['건축년도'],road(r['도로명']),r['거래유형'],dd,float(r['전용면적(㎡)']),int(r['거래금액(만원)'].replace(',','')),r['층'],r['해제사유발생일']!='-')
for k,c in canceled.items():
 if k in data:data[k].difference_update(c)
prior_matches=load(H/'prior-verified-matches.json').get('matched',{}) if (H/'prior-verified-matches.json').exists() else {}
bylot=defaultdict(list)
for k,rows in data.items():
 if rows:bylot[k[0]].append(k)
matches={};unclear=0
for i,d in metadata.items():
 candidates=set()
 if i in exact and data.get(exact[i]):candidates={exact[i]}
 elif i in prior_matches:
  l,n,y=prior_matches[i]; k=((l[0],tuple(l[1])),n,y)
  if data.get(k):candidates={k}
 if not candidates:
  for l,n,y,rr in claims[i]:
   same=(l,n,y)
   if data.get(same):candidates.add(same)
   # Known legal district prefix alone is not enough: full parcel and build year also match.
   pre=name(d.get('dong')).removesuffix('동')
   if len(pre)>=2:
    for nn in (n.removeprefix(pre),pre+n):
     q=l,nn,y
     if data.get(q) and (not rr or not (venues[q]-{''}) or rr in venues[q]):candidates.add(q)
   verified=[v for v in reference_stock[l] if v[1]==y and n in v[2] and (not v[3] or not rr or rr==v[3])]
   actual=[(p,v) for p,v,h in current_register_by_road[l[0],rr] if h==d['homes'] and v[1]==y and n in v[2]]
   if len(actual)==1:
    p,v=actual[0]
    candidates.update(k for k in bylot[p] if k[2]==y and k[1] in v[2] and (not (venues[k]-{''}) or rr in venues[k]))
   if not candidates:
    modern=current_register_by_name[l[0],n,y,d['homes']]
    if len(modern)==1:
     p,v=next(iter(modern))
     candidates.update(k for k in bylot[p] if k[2]==y and k[1] in v[2] and (not (venues[k]-{''}) or (venues[k]&{rr,v[3]})-{'',None}))
   if len(verified)==1:
    v=verified[0]
    candidates.update(k for k in bylot[l] if k[2]==y and k[1] in v[2] and (not (venues[k]-{''}) or not v[3] or v[3] in venues[k]))
 if len(candidates)==1:matches[i]=tuple(candidates)
 elif candidates:unclear+=1
# Recognized management identities have individually verified phases, not coincident-lot mergers.
addr='서울특별시강남구압구정동'
phases=tuple(((addr,(n,'0')),f'신현대{phase}차',y) for n,phase,y in [('426',9,'1982'),('433',11,'1983'),('434',12,'1982')])
assert all(k in data and '압구정로151' in venues[k] for k in phases)
if 'A13511004' in metadata:matches['A13511004']=phases
owners=defaultdict(list)
for i,group in matches.items():
 for k in group:owners[k].append(i)
skip=set()
for k,m in owners.items():
 if len(m)==1:continue
 if 'A13511004' in m and k in phases:
  skip.update(i for i in m if i!='A13511004');continue
 # Same official row cannot count twice. Prefer an already-linked canonical operational
 # ID, or an explicitly reviewed alias group. Unknown separate management groups stay held.
 large=[i for i in m if i.startswith('A')]
 reviewed_current=[i for i in m if i in display_set]
 if len(m)==2 and len(reviewed_current)==1:skip.update(set(m)-set(reviewed_current))
 elif len(large)==1 and len(m)==2:skip.update(set(m)-set(large))
 else:
  linked=all(set(m)-{i}<=maybe_same[i] for i in m)
  if linked:skip.update(sorted(m)[1:])
  else:skip.update(m)
for i in skip:matches.pop(i,None)
def selector(i):
 return 'large:'+i if i.startswith('A') else 'reference:'+i.removeprefix('catalog-')
def to_location(i):
 meta=metadata[i]
 target={k:meta.get(k) for k in ('name','district','dong','coordinates','homes','planningArea')}
 if not target.get('planningArea'):target['planningArea']=meta.get('livingArea')
 return {**target,'id':i if i.startswith('A') else selector(i),'comparisonId':i}
assignment=json.loads(subprocess.run(['node','--import','tsx',str(R/'ops/apt_flow_membership.ts')],cwd=R,check=True,text=True,input=json.dumps({'official':primary,'eligible':[to_location(i) for i in matches if metadata[i].get('district') and metadata[i].get('dong')],'fixed':fixed},ensure_ascii=False),capture_output=True).stdout)
def rule_ok(i,k):
 rules=review_rules.get(k,{})
 ids={selector(i),*(selector(a) for a in maybe_same[i])}
 for alias,a in aliases.items():
  if a==i:ids.add(selector(alias))
 return not ids.intersection(rules.get('exclude',[])) and (not rules.get('only') or bool(ids.intersection(rules['only'])))
samples_by=defaultdict(list)
for i,k in assignment.items():
 if k in areas and rule_ok(i,k):
  regions={geo(q[0][0]) for q in matches[i]}
  assert len(regions)==1
  samples_by[k].append((i,next(iter(regions))))
periods=[]
first_year=min(int(m[:4]) for geo0,m in months if geo0=='서울')
for y in range(first_year,2027):
 for m in (3,6,9,12):
  if (y,m)<(first_year,6) or (y,m)>(2026,11):continue
  periods.append((y,m))
periods.append((2026,11))
def window(y,m):
 prev=y*12+m-1-5
 years=[(prev+i)//12 for i in range(6)];nums=[(prev+i)%12+1 for i in range(6)]
 needed=[f'{y:04d}-{m:02d}' for y,m in zip(years,nums)]
 # Existing Gyeonggi export opens Dec 8, 2024, not a full month.
 covered=[r for r in ('서울','경기') if all(months[r,x]>100 and not (r=='경기' and x=='2024-12' and not (H/'gyeonggi-complete-dec24').exists()) for x in needed)]
 start=needed[0]+'-01';end=f'{y:04d}-{m:02d}-{calendar.monthrange(y,m)[1]}'
 return {'label':needed[-1],'start':start,'end':end,'coverage':'·'.join(covered) or '자료 없음','tradeMethodUnknown':start<'2021-11-01'},covered
result={k:{'district':v['district'],'coordinates':v.get('anchor'),'total':len(samples_by[k]),'sample':[],'points':[],'periodSamples':[]} for k,v in areas.items()}
manifest=[]
monthly={}
for i,keys in matches.items():
 sums=defaultdict(lambda:[0,0])
 for key in keys:
  for dd,a,p,floor in data[key]:
   mm=dd[:7]; s=sums[mm];s[0]=max(s[0],p/a);s[1]+=1
 monthly[i]=sums
for y,m in periods:
 t,coverage=window(y,m)
 if not coverage:continue
 start=t['start'][:7];end=t['end'][:7];picked={}
 for k,area in result.items():
  rules=review_rules.get(k,{})
  max_count=5
  c=[]
  for i,region in samples_by[k]:
   if region not in coverage:continue
   sub=[(p,n) for mm,(p,n) in monthly[i].items() if start<=mm<=end]
   if sub:
    d=metadata[i]; c.append((max(p for p,n in sub),d['homes'],sum(n for p,n in sub),i,d['name']))
  top=sorted(c,key=lambda x:(-x[0],-x[1],-x[2],x[3]))[:max_count]
  if top:
   price=round(sum(p*h for p,h,n,i,label in top)/sum(h for p,h,n,i,label in top))
   picked[k]=([price,sum(n for p,h,n,i,label in top)],[[i,label,h] for p,h,n,i,label in top])
 # A relative ranking is not possible if the same-period anchor is missing.
 if '압구정' not in picked:continue
 manifest.append(t)
 for k,area in result.items():
  point,sample=picked.get(k,(None,None))
  area['points'].append([round(100*point[0]/picked['압구정'][0][0],4),point[1]] if point else None)
  area['periodSamples'].append(sample)
pool=[];pooled={}
for k,a in result.items():
 if not any(a['points']):a['points']=[];a['periodSamples']=[]
 a.pop('sample',None)
 indices=[]
 for period in a.pop('periodSamples'):
  if period is None:indices.append(None);continue
  row=[]
  for member in period:
   key=tuple(member)
   if key not in pooled:pooled[key]=len(pool);pool.append(member)
   row.append(pooled[key])
  indices.append(row)
 a['sampleIndices']=indices
write(args.out,{'version':3,'representatives':pool,'periods':manifest,'anchor':'압구정','areas':result,'sources':{'seoul':'https://data.seoul.go.kr/dataList/OA-21275/S/1/datasetView.do','molit':'https://rt.molit.go.kr/pt/xls/xls.do','historicalSeoul':'https://land.seoul.go.kr/land/rtms/transactionInfo.do'}})
write(args.audit,{'matchedComplexes':len(matches),'assigned':sum(len(a) for a in samples_by.values()),'heldAmbiguous':unclear,'duplicateClaimsHeld':len(skip),'sourceMonthRows':{str(k):v for k,v in months.items()},'periodCoverage':[[p['label'],p['coverage'],sum(bool(a['points'] and a['points'][j]) for a in result.values())] for j,p in enumerate(manifest)]})
