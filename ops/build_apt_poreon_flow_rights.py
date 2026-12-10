"""Build the small Poreon rights overlay from the official Seoul/MOLIT exports.

Use the unchanged Apt Flow snapshot and benchmarkPrices from a reproduction of
that snapshot's archive. Benchmark prices remain private; output relative only.
"""
import argparse
import csv
import hashlib
import json
from decimal import Decimal
from pathlib import Path

import xlrd

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--input',type=Path,required=True)
p.add_argument('--recent-molit',type=Path,required=True)
p.add_argument('--base',type=Path,required=True)
p.add_argument('--benchmark-audit',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
base=json.loads(a.base.read_text())
bench=json.loads(a.benchmark_audit.read_text())['benchmarkPrices']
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
with a.recent_molit.open(encoding='cp949',newline='') as f:
    hdr=next(s for s in f if s.startswith('"NO"'))
    for r in csv.DictReader(f,fieldnames=next(csv.reader([hdr]))):
        if r['시군구']=='서울특별시 강동구 둔촌동' and r['번지'] in ('170-1','633') and name(r['단지명']):
            when=date(r['계약년월']+r['계약일'].zfill(2))
            assert '2025-12-01'<=when<='2026-11-30'
            add(r['분/입주권'],when,r['전용면적(㎡)'],r['거래금액(만원)'],r['층'],r['거래유형'],r['해제사유발생일'])
periods={}
for i,period in enumerate(base['periods']):
    start,end,label=(period[k] for k in ('start','end','label'))
    if base['areas']['둔촌']['points'][i] or period.get('anchorMissing') or label not in bench:
        continue
    valid=[r for r in rows if start<=r[1]<=end]
    if valid:
        best=max(valid,key=lambda r:(Decimal(r[3])/r[2],r[1],r[0]))
        index=round(float(100*Decimal(best[3])/best[2]/Decimal(bench[label])),4)
        periods[label]={'start':start,'end':end,'kind':best[0],'point':[index,sum(r[0]==best[0] for r in valid)]}
assert rows and min(r[1] for r in rows)=='2022-02-27'
a.out.write_text(json.dumps({'area':'둔촌','sample':['A10021122','올림픽파크 포레온',12032],'periods':periods,
    'sources':{'seoul':'https://land.seoul.go.kr/land/rtms/transactionInfo.do','molit':'https://rt.molit.go.kr/pt/xls/xls.do','archives':sources}},ensure_ascii=False,indent=2)+'\n')
print(f'{len(rows)} unique eligible rights, {len(periods)} relative-index windows')
