"""Publish survey benchmarks independently from registered apartment trades."""
import argparse,csv,hashlib,html,json,re
from pathlib import Path
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--reb',type=Path,required=True,help='Source-documented extracted REB monthly rows')
ap.add_argument('--bis',type=Path,required=True,help='Original Bank for International Settlements series QKRN628BIS via FRED')
ap.add_argument('--seoul',type=Path,required=True,help='Seoul statistics table DT_201004_K020007 T002 quarterly query response')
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
 indexed=[(r['observation_date'][:7],float(r['QKRN628BIS'])) for r in csv.DictReader(fp) if '1986-01'<=r['observation_date'][:7] and r['QKRN628BIS'] not in ('','.','NaN')]
assert len(indexed)>=162 and indexed[0][0]=='1986-01' and indexed[79][0]=='2005-10'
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
# The catalogue describes more geography than this published grid provides.
# Accept only the citywide two-column grid: period and its single T002 sale price.
seoul_table=json.loads(arg.seoul.read_text())['result'][0]
assert '평당아파트가격' in seoul_table and '평당아파트임대료' not in seoul_table
def cell_text(markup):
 return ' '.join(html.unescape(re.sub(r'<[^>]*>','',markup)).split())
seoul_rows={}
for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>',seoul_table,re.S):
 cells=[cell_text(c) for c in re.findall(r'<t[dh]\b[^>]*>(.*?)</t[dh]>',row,re.S)]
 if not cells: continue
 period=re.fullmatch(r'(20\d{2})\s*([1-4])/4',cells[0])
 if not period: continue
 assert len(cells)==2 and re.fullmatch(r'[\d,]+(?:\.\d+)?',cells[1]),cells
 year,quarter=map(int,period.groups())
 date=f'{year:04d}-{quarter*3-2:02d}'
 if not '2000-01'<=date<='2005-10': continue
 assert date not in seoul_rows and float(cells[1].replace(',',''))>0,cells
 seoul_rows[date]=float(cells[1].replace(',',''))
seoul_dates=sorted(seoul_rows)
assert seoul_dates==[f'{y}-{m:02d}' for y in range(2000,2006) for m in (1,4,7,10)]
assert seoul_rows['2000-01']==668 and seoul_rows['2005-10']==1286
seoul={
 'key':'seoul-apt-survey','label':'서울 아파트 매매시세','frequency':'quarter',
 'provider':'서울특별시·알투코리아',
 'source':'https://stat.eseoul.go.kr/statHtml/statHtml.do?conn_path=I2&obj_var_id=&orgId=201&tblId=DT_201004_K020007&up_itm_id=',
 'methodSource':'https://www.data.go.kr/data/15047124/fileData.do',
 'note':'서울 전체 평당 매매시세 조사값을 지수로 환산했습니다. 출처: 서울특별시 「아파트 가격(2000~2010)」, 알투코리아. 공공누리 제1유형.',
 'baseline':seoul_dates[0],'dates':seoul_dates,
 'series':[{'name':'서울 전체','values':[normalize(seoul_rows[d],seoul_rows[seoul_dates[0]]) for d in seoul_dates]}],
 'originalSourceSha256':hashlib.sha256(seoul_table.encode()).hexdigest(),
}
arg.out.write_text(json.dumps({'version':3,'surveys':[regional,national,seoul]},ensure_ascii=False,separators=(',',':'))+'\n')
