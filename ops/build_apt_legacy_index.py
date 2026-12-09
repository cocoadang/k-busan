"""Publish survey benchmarks independently from registered apartment trades."""
import argparse,csv,hashlib,json,re
from pathlib import Path
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--reb',type=Path,required=True,help='Source-documented extracted REB monthly rows')
ap.add_argument('--bis',type=Path,required=True,help='Original Bank for International Settlements series QKRN628BIS via FRED')
ap.add_argument('--out',type=Path,required=True)
arg=ap.parse_args()
reb=json.loads(arg.reb.read_text())
rows=[row for row in reb['rows'] if '2003-11'<=row[0]<='2005-12']
def seq(date):
 y,m=map(int,date.split('-')); return y*12+m
assert len(rows)==26 and rows[0][0]=='2003-11' and rows[-1][0]=='2005-12'
assert all(seq(b[0])-seq(a[0])==1 for a,b in zip(rows,rows[1:]))
assert reb['columns']==['month','서울','경기','인천'] and all(min(r[1:])>0 for r in rows)
def normalize(n,b):return round(n/b*100,4)
regional={
 'key':'reb-apartment','label':'서울·경기·인천 아파트','frequency':'month',
 'provider':'한국부동산원(당시 한국감정원)','source':reb['source']['datasetUrl'],'methodSource':reb['source']['methodologyUrl'],
 'note':'지역별 아파트 매매 표본조사의 월간 지수입니다.',
 'baseline':rows[0][0],'dates':[r[0] for r in rows],
 'series':[{'name':n,'values':[normalize(r[i],rows[0][i]) for r in rows]} for i,n in enumerate(reb['columns'][1:],1)],
 'originalSourceSha256':reb['source']['sha256'],
}
with arg.bis.open(newline='') as fp:
 indexed=[(r['observation_date'][:7],float(r['QKRN628BIS'])) for r in csv.DictReader(fp) if '1986-01'<=r['observation_date'][:7]<='2005-10']
assert len(indexed)==80 and indexed[0][0]=='1986-01' and indexed[-1][0]=='2005-10'
assert all(seq(b[0])-seq(a[0])==3 for a,b in zip(indexed,indexed[1:]))
assert all(price>0 for _,price in indexed)
national={
 'key':'bis-all-dwellings','label':'전국 전체 주택','frequency':'quarter',
 'provider':'BIS · 한국은행·한국감정원','source':'https://fred.stlouisfed.org/series/QKRN628BIS',
 'methodSource':'https://www.bis.org/pages/statistics/pp-long-documentation.pdf#page=4',
 'note':'아파트만이 아닌 전국 전체 주택의 분기 지수입니다. 1986년 이전 원계열의 토지가격 구간은 제외했습니다. 한국어 설명은 BIS 공식 번역이 아닙니다.',
 'baseline':indexed[0][0],'dates':[d for d,_ in indexed],
 'series':[{'name':'전국 전체 주택','values':[normalize(v,indexed[0][1]) for _,v in indexed]}],
 'originalSourceSha256':hashlib.sha256(arg.bis.read_bytes()).hexdigest(),
}
arg.out.write_text(json.dumps({'version':1,'surveys':[regional,national]},ensure_ascii=False,separators=(',',':'))+'\n')
