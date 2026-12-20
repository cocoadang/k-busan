"""Rebuild period-specific ranks from ordinary-sale public archives and verified identities."""
import argparse,calendar,csv,datetime as dt,hashlib,json,re,subprocess,unicodedata
from collections import Counter,defaultdict
from pathlib import Path
from apt_flow_historical_stock import HistoricalRepresentative, historical_observation, historical_sample
from apt_flow_month_receipts import (
 LEGACY_END, REGIONS, affected_windows, flow_receipts, month_bounds,
 rolled_months, selects_partition, source_in_window,
)
P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--input',type=Path,required=True)
P.add_argument('--out',type=Path,required=True)
P.add_argument('--audit',type=Path,required=True)
P.add_argument('--verified-months',type=Path,help='Reviewed original full-month MOLIT contracts and query receipts')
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
 s=re.sub(r'경기도\s+(고양|용인|화성|수원|성남|부천|안산|안양)(?=[가-힣]+구)',r'경기도 \1시 ',s or '')
 # Bucheon's same legal-dong and cadastral lot survive the 2016 removal and
 # 2024 reinstatement of its three administrative districts.
 s=re.sub(r'(경기도\s+부천시)\s*(?:원미|소사|오정)구\s*',r'\1 ',s)
 # Keep the same legal dong and lot across documented district renames.
 s=re.sub(r'(인천광역시\s+)(?:남구|미추홀구)\s+',r'\1미추홀구 ',s)
 s=re.sub(r'(인천광역시\s+)(?:중구|동구|제물포구|영종구)\s+',r'\1중동권 ',s)
 s=re.sub(r'(인천광역시\s+)(?:서구|서해구|검단구)\s+',r'\1서구권 ',s)
 return norm(s)
def lot(s):
 m=re.fullmatch(r'(산\s*)?(\d+)(?:-(\d+))?(?:번지)?',(s or '').strip())
 return ((('산' if m[1] else '')+str(int(m[2]))),str(int(m[3] or 0))) if m else None
def land(address):
 m=re.fullmatch(r'(.+?[동리읍면가])\s+((?:산\s*)?\d+(?:-\d+)?)(?:번지)?',(address or '').strip())
 return (loc(m[1]),lot(m[2])) if m else None
def road(s):
 m=re.search(r'([\w·.\-]+(?:로|길))\s+(\d+(?:-\d+)?)(?:\s|\)|$)',s or '')
 return norm(''.join(m.groups())) if m else ''
def geo(place):
 return next((r for r in ('서울','경기','인천') if place.startswith(r)),None)
expanded=load(H/'expanded-zones.json') if (H/'expanded-zones.json').exists() else {'areas':[],'complexes':[]}
verified_links=load(H/'gap-exact-links.json') if (H/'gap-exact-links.json').exists() else []
extended={v['id']:v for v in expanded.get('complexes',[])}
verified_link_ids={v['id'] for v in verified_links}
for row in verified_links:extended[row['id']]=row
for zone in expanded['areas']:
 if not (zone['region'] in ('경기','인천') and len(zone['anchor'])==2):
  raise ValueError(f'Invalid additional living area: {zone}')

S=load(H/'tiers.json');areas={v['name']:v for v in S['rows']}
expanded_area_names={zone['name'] for zone in expanded['areas']}
if len(expanded_area_names)!=len(expanded['areas']):raise ValueError('Duplicate expanded living area name')
existing_area_names=set(areas)-expanded_area_names
for zone in expanded['areas']:
 published=areas.get(zone['name'],{})
 if published and published['district']!=zone['district']:raise ValueError('Conflicting living area '+zone['name'])
 areas[zone['name']]={**published,**zone}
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
 position=roster.get(i,roster.get(r,{}))
 stock[i]={'id':r,'name':row['name'],'district':d,'dong':row['legalDong'] or row['legalEupMyeon'],'homes':int(row['households'] or 0),'approvalDate':row['approved'],'address':position.get('address') or row['address'],'region':geo(prefix),'coordinates':position.get('coordinates')}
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
  s={'11':'서울특별시','28':'인천광역시','41':'경기도'}[p[:2]]+' '+v['district']+' '+v['dong']
  l=(loc(s),(('산' if p[10]=='2' else '')+str(int(p[11:15])),str(int(p[15:19]))))
  claim(i,l,name(evidence['saleRegisterName']),v['approvalDate'][:4],road(v.get('address')))
# Additional independently reviewed addresses. Every PNU/name/year is tied
# to public identity/stock from REB or K-apt, not an inferred match by apartment name.
verified_new={}
for row in extended.values():
 i=row['id']; key=land(row['legalAddress']); y=row['approvalDate'][:4]
 if not key or not row.get('registrationSource') or not row.get('locationSource'):
  raise ValueError('Missing official identity or location proof: '+i)
 if i in metadata and metadata[i]['homes']!=row['homes']:
  raise ValueError('Conflicting registered households: '+i)
 if i not in metadata:eligible(i,row)
 if i not in metadata:continue
 verified_new[i]=row
 for n in row['registeredNames']:claim(i,key,name(n),y,road(row.get('roadAddress')))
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
reviewed_join={}
placeholder_keys={}
for i,d in verified_new.items():
 if i in verified_link_ids and d.get('matchKeys'):
  rows=[]
  for legal,raw_name,year,expected_road in d['matchKeys']:
   if not land(legal) and d.get('rawPlaceholderLot'):
    canonical=land(d['legalAddress'])
    address,placeholder=legal.rsplit(' ',1)
    if not canonical or loc(address)!=canonical[0] or not road(expected_road):
     raise ValueError('Unsafe temporary sale-lot link: '+i)
    k=(loc(address),placeholder,name(raw_name),str(year),road(expected_road))
    if k in placeholder_keys:raise ValueError('Competing temporary sale-lot link: '+i)
    placeholder_keys[k]=canonical
    legal=d['legalAddress']
   rows.append((legal,raw_name,year,expected_road))
  reviewed_join[i]=rows
primary_selector_by_member={i:r['inheritSelector'] for i,r in verified_new.items() if r.get('inheritSelector')}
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
 if row['단지종류']!='1' or not addr.startswith(('서울특별시 ','경기도 ','인천광역시 ')):continue
 l=land(addr)
 names=frozenset(name(row[k]) for k in ('단지명_공시가격','단지명_건축물대장','단지명_도로명주소') if row[k])
 y=row['사용승인일'][:4]
 if l and names and re.fullmatch(r'\d{4}',y):
  rr=road(row['도로명주소']); register=(row['단지고유번호'],y,names,rr); reference_stock[l].add(register)
  if rr and row['세대수'].isdigit():
   h=int(row['세대수']); current_register_by_road[l[0],rr].add((l,register,h))
   for alias in names:current_register_by_name[l[0],alias,y,h].add((l,register))
data=defaultdict(set);months=Counter();venues=defaultdict(set);canceled=defaultdict(set)
full_months=defaultdict(set)
archive_audit=[]
archive_index=load(H/'molit-coverage.json') if (H/'molit-coverage.json').is_file() else {}
modes_without_method=set()
receipts, receipt_files = flow_receipts(H, load(args.verified_months)) if args.verified_months else ({},{})
forward=rolled_months(receipts)
last_contract_day=month_bounds(forward[-1] if forward else LEGACY_END)[1].isoformat()
# Source windows must not overlap (city exports win before Seoul MOLIT window).
def ingest(l,n,y,r,via,dd,a,price,floor,cancel):
 if not(dd and '2006-01-01'<=dd<=last_contract_day and l and l[1] and geo(l[0])):return
 region=geo(l[0]);months[(region,dd[:7])]+=1
 if via not in ('중개거래','중개','직거래') and dd<'2021-11-01':modes_without_method.add((region,dd[:7]))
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
  if not selects_partition(receipts,p.name,'서울',dd):continue
  ingest(l,name(r['건물명']),r['건축년도'],'',r['신고구분'].strip(),dd,float(a),int(pay.replace(',','')),r['층'],bool(r['취소일'].strip() and r['취소일'].strip()!='-'))
def file_sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
for p in sorted(H.glob('*-molit*.csv')):
 receipt=receipt_files.get(p.name)
 if receipt and p.name in archive_index:raise ValueError('Archive and replacement receipt overlap: '+p.name)
 entry=receipt or archive_index.get(p.name)
 if entry:
  if file_sha(p)!=entry['sha256']:raise ValueError('Original file hash differs: '+p.name)
  if not re.fullmatch(r'20\d{2}-\d{2}-\d{2}',entry['start']) or not re.fullmatch(r'20\d{2}-\d{2}-\d{2}',entry['end']):raise ValueError('Bad source contract dates')
  expected=entry['region']
 else:
  if p.name not in ('seoul-molit.csv','gyeonggi-molit-1.csv','gyeonggi-molit-2.csv'):
   raise ValueError('New archive requires verified export dates and SHA-256: '+p.name)
  expected='서울' if p.name.startswith('seoul') else '경기'
 file_months=Counter();source_districts=set();file_rows=0
 with p.open(encoding='cp949',newline='') as f:
  for line in f:
   if line.lstrip('\ufeff').startswith('"NO"'):break
  else:raise ValueError(f'Missing MOLIT header {p.name}')
  reader=csv.DictReader(f,fieldnames=next(csv.reader([line.lstrip('\ufeff')])))
  for row in reader:
   m=row['계약년월']
   if not m or not re.fullmatch(r'20\d{4}',m) or not (row['계약일'] or '').strip():
    if receipt:raise ValueError('Missing or invalid contract date in '+p.name)
    continue
   dd=f'{m[:4]}-{m[4:]}-{int(row["계약일"]):02d}'; legal=row['시군구']; region=geo(legal)
   if region!=expected:raise ValueError(f'Unexpected region {region} in {p.name}')
   if entry and not entry['start']<=dd<=entry['end']:raise ValueError(f'Transaction {dd} outside manifest: {p.name}')
   file_months[dd[:7]]+=1;file_rows+=1
   if len(legal.split())>=2:source_districts.add(legal.split()[1])
   if receipt:dt.date.fromisoformat(dd)
   if not selects_partition(receipts,p.name,region,dd):continue
   if not receipt and p.name.startswith('seoul') and dd<'2025-12-01':continue
   r=(loc(legal),lot(row['번지']))
   if not r[1] and placeholder_keys:
    r=placeholder_keys.get((r[0],row['번지'],name(row['단지명']),row['건축년도'],road(row['도로명'])),r)
   if not (row['전용면적(㎡)'] and row['거래금액(만원)']):continue
   cancel=(row.get('해제사유발생일') or '').strip() not in ('','-')
   ingest(r,name(row['단지명']),row['건축년도'],road(row['도로명']),row.get('거래유형','').strip(),dd,float(row['전용면적(㎡)']),int(row['거래금액(만원)'].replace(',','')),row['층'],cancel)
 archive_audit.append({'file':p.name,'region':expected,'fileRows':file_rows,'districts':sorted(source_districts),'monthly':file_months})
 if receipt:
  if file_rows!=receipt['officialTotal']:raise ValueError('Official unfiltered query total differs: '+p.name)
  full_months[expected].add(receipt['month'])
 elif entry:
  if file_rows!=entry['rows']:raise ValueError('Export row count differs: '+p.name)
  start=dt.date.fromisoformat(entry['start']);end=dt.date.fromisoformat(entry['end'])
  if expected in ('경기','인천') and len(source_districts)<(27 if expected=='경기' else 6):
   raise ValueError('Province-wide source must cover its municipal districts: '+p.name)
  for ym,n in file_months.items():
   y,m=map(int,ym.split('-'))
   if n>100 and start<=dt.date(y,m,1) and end>=dt.date(y,m,calendar.monthrange(y,m)[1]):full_months[expected].add(ym)
for k,c in canceled.items():
 if k in data:data[k].difference_update(c)
prior_matches=load(H/'prior-verified-matches.json').get('matched',{}) if (H/'prior-verified-matches.json').exists() else {}
bylot=defaultdict(list)
for k,rows in data.items():
 if rows:bylot[k[0]].append(k)
matches={};unclear=0
for i,d in metadata.items():
 candidates=set()
 if i in reviewed_join:
  for legal,display,y,rd in reviewed_join[i]:
   k=(land(legal),name(display),str(y))
   official_road=road(rd)
   if k in data and (not official_road or not venues[k]-{''} or official_road in venues[k]):candidates.add(k)
  if candidates:matches[i]=tuple(sorted(candidates))
  continue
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
 manual=[i for i in m if i in reviewed_join]
 if len(manual)==1:skip.update(set(m)-set(manual))
 elif len(m)==2 and len(reviewed_current)==1:skip.update(set(m)-set(reviewed_current))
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
def rule_ok(i,k,*,historical=False):
 rules=review_rules.get(k,{})
 ids={selector(i),*(selector(a) for a in maybe_same[i])}
 if i in primary_selector_by_member:ids.add(primary_selector_by_member[i])
 for alias,a in aliases.items():
  if a==i:ids.add(selector(alias))
 return not ids.intersection(rules.get('exclude',[])) and (historical or not rules.get('only') or bool(ids.intersection(rules['only'])))
# When a proven current living area already applies it stays authoritative.
# Otherwise assign an address-verified point to the nearest new anchor once.
def km(a,b):
 from math import radians, cos, sin, asin, sqrt
 lat1,lon1,lat2,lon2=map(radians,(*a,*b))
 return 12742*asin(sqrt(sin((lat2-lat1)/2)**2+cos(lat1)*cos(lat2)*sin((lon2-lon1)/2)**2))
new_zones=[z for z in expanded['areas']]
def scope_ok(zone, i, region):
 d=metadata[i]
 ctx=' '.join((d.get('address') or '',d.get('district') or '',d.get('dong') or ''))
 if region!=zone['region']:return False
 return any(all(token in ctx for token in key.split()) for key in zone['scopeAliases'])
for i, keys in matches.items():
 fixed_zone=verified_new.get(i,{}).get('fixedArea')
 if fixed_zone:
  if fixed_zone not in areas:raise ValueError('Unrecognized exact living area '+fixed_zone)
  assignment[i]=fixed_zone
  continue
 if assignment.get(i) in existing_area_names:continue
 regions={geo(q[0][0]) for q in keys}
 if len(regions)!=1:continue
 region=next(iter(regions))
 point=metadata[i].get('coordinates')
 if not point:continue
 ranked=[(km(point,z['anchor']),z['name'],z['radiusKm']) for z in new_zones if scope_ok(z,i,region)]
 eligible_zones=[(distance,n) for distance,n,radius in ranked if distance<=radius]
 if eligible_zones:assignment[i]=min(eligible_zones)[1]
# Supplement only missing periods from independently evidenced identities. These rows never
# compete with the existing regular samples, even if they have more than 400 households.
fallback_matches={};fallback_meta={};fallback_below={}
fallback_links=H/'fallback-exact-links.json'
bangbae=load(R/'ops/apt-flow-historical-bangbae.json')
gwacheon=load(R/'ops/apt-flow-historical-gwacheon-200602.json')
curated=[]
for area,province,district,dong,through,complexes in (
 ('방배','서울특별시','서초구','방배동',bangbae['through'],bangbae['complexes']),
 ('과천','경기도','과천시','별양동','2006-02',gwacheon['complexes']),
):
 for entry in complexes:
  address=f"{province} {district} {dong} {entry['legalLot']}"
  curated.append({
   **entry,'district':district,'dong':dong,'address':address,'legalAddress':address,'fixedArea':area,
   'matchKeys':[[address,entry.get('tradeName','주공4'),entry['built'],entry.get('road','')]],
   'reviewedHistoricalThrough':through,
  })
curated_ids={row['id'] for row in curated}
provided=load(fallback_links) if fallback_links.is_file() else []
for row in [*[v for v in provided if v['id'] not in curated_ids],*curated]:
 i=row['id'];h=int(row['homes']);accepted=set()
 if i in fallback_meta or i in fallback_below or not row.get('registrationSource') or not row.get('locationSource'):
  raise ValueError('Unverified or duplicate fallback identity: '+i)
 if len(row['coordinates'])!=2 or not land(row['legalAddress']) or h<=0:
  raise ValueError('Incomplete fallback metadata: '+i)
 if row.get('legacyPredecessor') and not (row.get('fixedArea') and row.get('predecessorSource')):
  raise ValueError('Historical predecessor requires independently evidenced living area: '+i)
 for address,reported,year,expected_road in row['matchKeys']:
  k=(land(address),name(reported),str(year));expected=road(expected_road)
  if k[0] is None or not k[1] or not re.fullmatch(r'\d{4}',k[2]):
   raise ValueError('Bad fallback match key: '+i)
  if data.get(k) and (not expected or not (venues[k]-{''}) or expected in venues[k]):
   accepted.add(k)
 if not accepted:continue
 if h<400:
  fallback_below[i]=(row,accepted);continue
 fallback_matches[i]=tuple(sorted(accepted));fallback_meta[i]=row
 if row.get('inheritSelector'):primary_selector_by_member[i]=row['inheritSelector']
# Prevent supplemental IDs from resurrecting otherwise excluded records or overlapping other zones.
prior_owner=defaultdict(set)
for owner,keys in matches.items():
 for key in keys:prior_owner[key].add(owner)
curated_keys={key for i,keys in fallback_matches.items() if i in curated_ids for key in keys}
fallback_matches={i:keys for i,keys in fallback_matches.items() if i in curated_ids or curated_keys.isdisjoint(keys)}
fallback_owners=Counter(key for keys in fallback_matches.values() for key in keys)
located_fallback=[{**v,'comparisonId':i} for i,v in fallback_meta.items()]
fallback_assignment=json.loads(subprocess.run(['node','--import','tsx',str(R/'ops/apt_flow_membership.ts')],cwd=R,check=True,text=True,input=json.dumps({'official':primary,'eligible':located_fallback,'fixed':{}},ensure_ascii=False),capture_output=True).stdout) if located_fallback else {}
fallback_by=defaultdict(list)
for i,keys in fallback_matches.items():
 v=fallback_meta[i];regions={geo(q[0][0]) for q in keys}
 if len(regions)!=1:continue
 region=next(iter(regions))
 if any(fallback_owners[q]!=1 for q in keys):continue
 # Match the same independently bounded existing area (if any), then nearest valid expanded anchor.
 k=v.get('fixedArea') or fallback_assignment.get(i)
 if k not in existing_area_names and not v.get('fixedArea'):
  ctx=' '.join(v[k] for k in ('address','district','dong'))
  valid=[(km(v['coordinates'],z['anchor']),z['name'],z['radiusKm']) for z in new_zones if
   z['region']==region and any(all(t in ctx for t in x.split()) for x in z['scopeAliases'])]
  possible=[(dist,zn) for dist,zn,radius in valid if dist<=radius]
  k=min(possible)[1] if possible else None
 if k not in areas:continue
 linked=set().union(*(prior_owner[q] for q in keys))
 if any(assignment.get(old)!=k or not rule_ok(old,k,historical=i in curated_ids) for old in linked):continue
 if not rule_ok(i,k,historical=i in curated_ids):continue
 fallback_by[k].append((i,region))
monthly_fallback={}
for i,keys in fallback_matches.items():
 sums=defaultdict(lambda:[0,0])
 for key in keys:
  for dd,a,p,floor in data[key]:
   mm=dd[:7];s=sums[mm];s[0]=max(s[0],p/a);s[1]+=1
 monthly_fallback[i]=sums
samples_by=defaultdict(list)
for i,k in assignment.items():
 if k in areas and rule_ok(i,k):
  regions={geo(q[0][0]) for q in matches[i]}
  assert len(regions)==1
  samples_by[k].append((i,next(iter(regions))))
first_year=min(int(m[:4]) for geo0,m in months if geo0=='서울')
periods=[(first_year,m) for m in range(1,6)]
for y in range(first_year,2027):
 for m in (3,6,9,12):
  if (y,m)<(first_year,6) or (y,m)>(2026,11):continue
  periods.append((y,m))
periods.append((2026,11))
# Compute each verified candidate before choosing the newest observed endpoint.
periods.extend(tuple(map(int, month.split('-'))) for month in forward)
def in_base_archive(r,ym):
 if months[r,ym]<=100:return False
 if r=='서울':return True
 if r=='경기' and ym>='2025-01':return True
 return False
def window(y,m):
 last=y*12+m-1
 prev=max(first_year*12,last-5)
 months_in_window=last-prev+1
 years=[(prev+i)//12 for i in range(months_in_window)];nums=[(prev+i)%12+1 for i in range(months_in_window)]
 needed=[f'{y:04d}-{m:02d}' for y,m in zip(years,nums)]
 # Existing Gyeonggi export opens Dec 8, 2024, not a full month.
 covered=[r for r in ('서울','경기','인천') if all(x in full_months[r] or in_base_archive(r,x) for x in needed)]
 start=needed[0]+'-01';end=f'{y:04d}-{m:02d}-{calendar.monthrange(y,m)[1]}'
 return {'label':needed[-1],'start':start,'end':end,'months':months_in_window,'coverage':'·'.join(covered) or '자료 없음','tradeMethodUnknown':any((r,x) in modes_without_method for r in covered for x in needed)},covered
result={k:{'district':v['district'],'coordinates':v.get('anchor'),'region':v.get('region'),'total':len(samples_by[k]),'sample':[],'points':[],'periodSamples':[]} for k,v in areas.items()}
manifest=[]
benchmark_prices={}
filled=[]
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
 candidate_fills=[]
 for k,area in result.items():
  if k in picked:continue
  candidates=[]
  for i,region in fallback_by[k]:
   if region not in coverage:continue
   d=fallback_meta[i]
   if t['label']>d.get('reviewedHistoricalThrough',t['label']):continue
   sub=[(p,n) for mm,(p,n) in monthly_fallback[i].items() if start<=mm<=end]
   if not sub:continue
   candidates.append(HistoricalRepresentative(
    i,d['name'],d['homes'],tuple(d['coordinates']),max(p for p,n in sub),sum(n for p,n in sub),
   ))
  sample=historical_sample(candidates)
  if sample:
   picked[k]=historical_observation(sample)
   candidate_fills.extend((t['label'],k,c.id,c.peak,c.sales) for c in sample)
 # Publish a conservative verified pull date only when every source partition
 # in the window has its own documented whole-month query receipt.
 evidence=source_in_window(receipts,t['label'],tuple(coverage)) if t['months']==6 else []
 if evidence:
  t['verifiedFrom']=min(item['retrieved_at_kst'] for item in evidence)
  t['verifiedAsOf']=max(item['retrieved_at_kst'] for item in evidence)
 if '압구정' in picked:filled.extend(candidate_fills)
 # Show early source coverage even when the benchmark cannot price that period.
 # Publish no relative scores (including for the anchor) instead of falling forward.
 if '압구정' not in picked:
  if t['months']>=6:continue
  t['anchorMissing']=True
  t['observedSales']=sum(point[1] for point,_ in picked.values())
  picked={}
 manifest.append(t)
 if '압구정' in picked:benchmark_prices[t['label']]=picked['압구정'][0][0]
 for k,area in result.items():
  point,sample=picked.get(k,(None,None))
  area['points'].append([round(100*point[0]/picked['압구정'][0][0],4),point[1]] if point else None)
  area['periodSamples'].append(sample)
# Keep historical cadence plus the newest eligible date, not the newest input
# when that input fails to produce a same-window benchmark.
if forward:
 latest=manifest[-1]['label']
 kept=[i for i,t in enumerate(manifest) if t['label']<=LEGACY_END or
       int(t['label'][-2:]) in (3,6,9,12) or t['label']==latest]
 manifest=[manifest[i] for i in kept]
 for area in result.values():
  for prop in ('points','periodSamples'):
   area[prop]=[area[prop][i] for i in kept]
# Keep existing unavailable markers; only publish added labels with an actual
# index in at least one region-complete window.
result={k:v for k,v in result.items() if k in existing_area_names or any(v['points'])}
for k,area in result.items():
 if k in existing_area_names:continue
 last=next((sample for sample in reversed(area['periodSamples']) if sample), None)
 if last:
  from statistics import median
  xy=[(metadata.get(i) or fallback_meta[i])['coordinates'] for i,_,_ in last if (metadata.get(i) or fallback_meta[i]).get('coordinates')]
  if xy:area['coordinates']=[round(median(p[axis] for p in xy),7) for axis in (0,1)]
pool=[];pooled={}
for next_area,a in result.items():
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
 labels={m for m,k,_,_,_ in filled if k==next_area}
 if labels:a['fallbackPeriods']=[j for j,p in enumerate(manifest) if p['label'] in labels]
output={'version':5,'representatives':pool,'periods':manifest,'anchor':'압구정','areas':result,'sources':{'seoul':'https://data.seoul.go.kr/dataList/OA-21275/S/1/datasetView.do','molit':'https://rt.molit.go.kr/pt/xls/xls.do','historicalSeoul':'https://land.seoul.go.kr/land/rtms/transactionInfo.do'}}
if receipts:
 identity=json.dumps([output,sorted((r,m,v['sha256'],v['retrievedAt']) for (r,m),v in receipts.items()),benchmark_prices],ensure_ascii=False,sort_keys=True)
 output['revision']=hashlib.sha256(identity.encode()).hexdigest()
write(args.out,output)
write(args.audit,{'flowRevision':output.get('revision'),'verifiedMonthReceipts':list(receipts.values()),'affectedByVerifiedMonths':{m:affected_windows(m,[p['label'] for p in manifest]) for _,m in receipts},'benchmarkPrices':benchmark_prices,'archiveAudit':archive_audit,'matchedComplexes':len(matches),'fallbackFills':filled,'fallbackHeldBelow400':sorted(fallback_below),'fallbackMatched':len(fallback_matches),'assigned':sum(len(a) for a in samples_by.values()),'heldAmbiguous':unclear,'duplicateClaimsHeld':len(skip),'sourceMonthRows':{str(k):v for k,v in months.items()},'periodCoverage':[[p['label'],p['coverage'],sum(bool(a['points'] and a['points'][j]) for a in result.values())] for j,p in enumerate(manifest)]})
