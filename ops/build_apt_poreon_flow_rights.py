"""Build the small Poreon rights overlay from the official Seoul/MOLIT exports.

Use the unchanged Apt Flow snapshot and benchmarkPrices from a reproduction of
that snapshot's archive. Benchmark prices remain private; output relative only.
"""
import argparse
import csv
import hashlib
import json
from decimal import Decimal
from datetime import date as Date, datetime, timezone, timedelta
from apt_flow_month_receipts import SOURCE
from pathlib import Path

import xlrd

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--input',type=Path,required=True)
p.add_argument('--recent-molit',type=Path,required=True)
p.add_argument('--recent-molit-receipt',type=Path,help='Reviewed original Seoul rights query receipt; mandatory for a new Flow revision')
p.add_argument('--base',type=Path,required=True)
p.add_argument('--benchmark-audit',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
base=json.loads(a.base.read_text())
audit=json.loads(a.benchmark_audit.read_text())
bench=audit['benchmarkPrices']
revision=base.get('revision')
if revision != audit.get('flowRevision'):
    raise ValueError('Rights benchmark audit is not from this base Flow revision')
receipt=json.loads(a.recent_molit_receipt.read_text()) if a.recent_molit_receipt else None
recent_end=base['periods'][-1]['end']
if revision and receipt is None:
    raise ValueError('A revised Flow requires a verified Seoul rights receipt')
if receipt is not None:
    retrieved=datetime.fromisoformat(receipt['retrievedAt'])
    if (receipt['url'] != SOURCE or receipt['region'] != '서울' or
        receipt['dataset'] != 'apartment_rights' or receipt['queryScope'] != 'province_all_districts_unfiltered' or
        receipt['start'] != '2025-12-01' or receipt['end'] != recent_end or
        retrieved.tzinfo is None or retrieved > datetime.now(timezone.utc) or
        retrieved.astimezone(timezone(timedelta(hours=9))).date() <= Date.fromisoformat(recent_end)+timedelta(days=30) or
        receipt['sha256'] != hashlib.sha256(a.recent_molit.read_bytes()).hexdigest() or
        type(receipt['officialTotal']) is not int or receipt['officialTotal'] < 0):
        raise ValueError('Rights query receipt missing verified range, retrieval or raw integrity')
name=lambda x:''.join(x.split())=='올림픽파크포레온'
date=lambda t:f'{t[:4]}-{t[4:6]}-{t[6:]}'
rows=set()
sources=[]
def source(path):
    sources.append({'file':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
def add(kind,when,area,price,floor,via,cancel):
    if kind not in ('입주권','분양권') or via!='중개거래' or (cancel or '').strip() not in ('','-'):
        return
    size=Decimal(area)
    amount=int(price.replace(',',''))
    if size>=59 and amount>0 and int(floor)>0:
        rows.add((kind,when,size,amount,int(floor)))
for y in range(2020,2026):
    file=a.input/f'rights-{y}.xls'
    source(file)
    for sheet in xlrd.open_workbook(file).sheets():
        cols=sheet.row_values(0)
        for i in range(1,sheet.nrows):
            r=dict(zip(cols,sheet.row_values(i)))
            stamp=r['계약일']
            assert stamp.startswith(str(y)) and r['시군구'].startswith('강동구 ')
            if r['시군구']=='강동구 둔촌동' and r['번지'] in ('170-1','633') and name(r['단지명']) and stamp<'20251201':
                add(r['구분'],date(stamp),r['건물전용면적(㎡)'],r['거래금액(만원)'],r['층'],r['거래유형'],r['계약해제일'])
source(a.recent_molit)
file_rows=0
with a.recent_molit.open(encoding='cp949',newline='') as f:
    hdr=next(s for s in f if s.startswith('"NO"'))
    for r in csv.DictReader(f,fieldnames=next(csv.reader([hdr]))):
        file_rows+=1
        when=date(r['계약년월']+r['계약일'].zfill(2))
        if receipt is not None and (not r['시군구'].startswith('서울특별시 ') or not '2025-12-01'<=when<=recent_end):
            raise ValueError('Seoul rights query contains a row outside the reviewed scope')
        if r['시군구']=='서울특별시 강동구 둔촌동' and r['번지'] in ('170-1','633') and name(r['단지명']):
            assert '2025-12-01'<=when<=recent_end
            add(r['분/입주권'],when,r['전용면적(㎡)'],r['거래금액(만원)'],r['층'],r['거래유형'],r['해제사유발생일'])
if receipt is not None and file_rows!=receipt['officialTotal']:
    raise ValueError('Seoul rights query total differs from CSV')
periods={}
typed_periods={}
for i,period in enumerate(base['periods']):
    start,end,label=(period[k] for k in ('start','end','label'))
    if period.get('anchorMissing') or not bench.get(label):
        continue
    valid=[r for r in rows if start<=r[1]<=end]
    by_kind={}
    for kind in ('입주권','분양권'):
        typed=[r for r in valid if r[0]==kind]
        if not typed:
            continue
        price=max(Decimal(r[3])/r[2] for r in typed)
        by_kind[kind]=[round(float(100*price/Decimal(bench[label])),4),len(typed)]
    if by_kind:
        typed_periods[label]={'start':start,'end':end,'byKind':by_kind}
    # Keep an ordinary-gap legacy marker for older deployed clients.
    if valid and not base['areas']['둔촌']['points'][i]:
        best=max(valid,key=lambda r:(Decimal(r[3])/r[2],r[1],r[0]))
        periods[label]={'start':start,'end':end,'kind':best[0],'point':by_kind[best[0]]}
if not revision:assert rows and min(r[1] for r in rows)=='2022-02-27'
output={'area':'둔촌','sample':['A10021122','올림픽파크 포레온',12032],'periods':periods,'typedPeriods':typed_periods,
    'sources':{'seoul':'https://land.seoul.go.kr/land/rtms/transactionInfo.do','molit':SOURCE,'archives':sources}}
if revision:
    output['baseRevision']=revision
if receipt is not None:
    output['sources']['recentReceipt']={key:receipt[key] for key in
        ('url','region','dataset','queryScope','start','end','retrievedAt','sha256','officialTotal')}
a.out.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
print(f'{len(rows)} unique eligible rights, {len(periods)} relative-index windows')
