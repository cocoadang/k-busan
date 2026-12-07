"""Match official public complexes to sale exports; emit only living-area/size aggregates.

Usage: python ops/build_apt_small_reference.py --seoul-kapt catalog.html \
  --directory apt-directory.json --xls export/*.xls --output aptSmallReference.json
Deps: xlrd, lxml. Unmatched or ambiguous identities and large-complex parcels are excluded.
"""
import argparse
import csv
from math import asin,cos,radians,sin,sqrt
from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata

from lxml import html
import xlrd

# Preserve the two single-band buckets; the third contains only intermediate areas.
SIZE_BANDS = [(59, 60), (84, 85), (60, 84)]
# Same official parcel, different titles between the Seoul sale export and K-apt.
# Each pair is scoped to the verified address and never accepted across parcels.
REVIEWED_NAMES = {
    # Seoul transaction export + K-apt: https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=11230&searchOccuDate=202610&upYn=Y
    ('동대문구','용두동','790-0'): ('롯데캐슬피렌체','용두롯데캐슬피렌체'),
    ('동대문구','전농동','155-0'): ('전농동삼성래미안','전농삼성'),
    ('동대문구','전농동','645-2'): ('동아','전농동아'),
    ('동대문구','제기동','252-0'): ('이수브라운스톤','제기이수브라운스톤'),
    ('동대문구','제기동','892-66'): ('현대','제기현대'),
    ('동대문구','청량리동','212-0'): ('홍릉동부','청량리홍릉동부'),
    ('동대문구','청량리동','234-2'): ('현대','청량리현대'),
    ('동대문구','청량리동','60-0'): ('한신','청량리한신'),
    # https://www.songpa.go.kr/www/contents.do?key=5849
    ('송파구','잠실동','331-0'): ('현대','잠실현대'),
    # https://openab.seoul.go.kr/build/detail.do?mgmBldrgstPk=102611354
    ('강동구','고덕동','486-0'): ('아남1','고덕아남'),
    # https://culture.gangdong.go.kr/web/newportal/contents/gdp_005_107_005_002
    # https://kbland.kr/se/c/369
    ('강동구','고덕동','312-0'): ('배재현대','고덕현대'),
}


def name_key(name):
    cleaned = re.sub(r'[^\w]', '', unicodedata.normalize('NFKC', str(name)).casefold()).replace('_', '')
    return re.sub(r'아파트$', '', cleaned)


def parcel_key(raw):
    m = re.fullmatch(r'(산\s*)?0*(\d+)(?:\s*-\s*0*(\d+))?', str(raw).strip())
    return f"{'산' if m[1] else ''}{int(m[2])}-{int(m[3] or 0)}" if m else ''


def official_catalog(path):
    data = defaultdict(set)
    for tr in html.parse(str(path)).xpath('//tbody/tr'):
        cols = [' '.join(td.text_content().split()) for td in tr.xpath('./td')]
        if len(cols) != 6 or not re.fullmatch(r'[\d,]+', cols[2]):
            continue
        match = re.fullmatch(r'서울특별시 (\S+구) (\S+) ((?:산\s*)?\d+(?:-\d+)?).*', cols[5])
        if not match:
            continue
        district, dong, parcel = match.groups()
        data[(district, dong, parcel_key(parcel))].add((name_key(cols[0]), int(cols[2].replace(',', ''))))
    return data


def coordinate_book(path):
    matches = defaultdict(set)
    if not path:
        return matches
    raw = path.read_bytes()
    try:
        decoded = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        decoded = raw.decode('cp949')
    for row in csv.DictReader(decoded.splitlines()):
        try:
            lat, lng = float(row['좌표Y']), float(row['좌표X'])
            homes = int(row['k-전체세대수'].replace(',', ''))
        except (ValueError,KeyError,AttributeError):
            continue
        if 37.40 <= lat <= 37.72 and 126.74 <= lng <= 127.20:
            key = (row['주소(시군구)'].strip(),row['주소(읍면동)'].strip(),name_key(row['k-아파트명']),homes)
            matches[key].add((round(lat,6),round(lng,6)))
    return matches


def within_buffer(point,centers):
    if not point:
        return False
    lat,lng = map(radians,point)
    return any(12_742_000*asin(sqrt(sin((lat-a)/2)**2+cos(lat)*cos(a)*sin((lng-b)/2)**2))<=1100
               for a,b in centers)


def build(args):
    catalog = official_catalog(args.seoul_kapt)
    located = coordinate_book(args.points)
    centers = [tuple(map(radians,p)) for p in json.loads(args.centers.read_text())] if args.centers else []
    positions = {}
    places = {(entry["district"], dong) for entry in json.loads(args.places.read_text()) for dong in entry["dongs"]}
    directory = json.loads(args.directory.read_text())['directory']
    large = {(row['district'], row['dong'], parcel_key(row.get('parcel', ''))) for row in directory if row.get('homes',0) >= 1000}
    sales = set()
    cancelled = set()
    files = []
    for path in sorted(args.xls):
        sheet = xlrd.open_workbook(path).sheet_by_index(0)
        fields = ['시군구', '번지', '건물명', '계약일', '거래금액(만원)', '건물전용면적(㎡)', '층', '계약해제일']
        header = sheet.row_values(0)
        cols = [header.index(field) for field in fields]
        files.append(Path(path).stem)
        for i in range(1, sheet.nrows):
            cells = [str(sheet.cell_value(i,col)).strip() for col in cols]
            district_dong, parcel, name, date, amount, area, floor, cancelled_on = cells
            parts = district_dong.split()
            if len(parts) != 2:
                continue
            district, dong = parts
            identity = (district,dong,parcel_key(parcel))
            if not identity[2] or identity in large:
                continue
            claims = catalog.get(identity, set())
            if any(homes >= 1000 for _, homes in claims):
                continue
            trade_name = name_key(name)
            alias = REVIEWED_NAMES.get(identity)
            catalog_name = alias[1] if alias and alias[0] == trade_name else trade_name
            candidates = {(listed, homes) for listed, homes in claims if listed == catalog_name}
            if len(claims) != 1 or len(candidates) != 1 or not 0 < next(iter(candidates))[1] < 1000:
                continue
            homes = next(iter(candidates))[1]
            known_points = located.get((district,dong,catalog_name,homes),set())
            point = next(iter(known_points)) if len(known_points)==1 else None
            if (district,dong) not in places and not within_buffer(point,centers):
                continue
            positions[identity] = point
            try:
                if not args.start <= datetime.strptime(date,'%Y%m%d').strftime('%Y%m%d') <= args.end:
                    continue
                a, price = Decimal(area), int(amount.replace(',',''))
                if not a.is_finite() or a<=0 or price<=0 or int(floor)<=0:
                    continue
            except (ArithmeticError,ValueError):
                continue
            key = (*identity,catalog_name,date,a,price,int(floor))
            (cancelled if cancelled_on not in ('','-') else sales).add(key)
    groups = defaultdict(lambda: [[0, Decimal(0)] for _ in SIZE_BANDS])
    point_by_id = {}
    retained = 0
    for district,dong,parcel,name,date,area,price,floor in sales - cancelled:
        band = next((i for i,(low,high) in enumerate(SIZE_BANDS) if low <= area < high),None)
        if band is None:
            continue
        identity = sha256(f"{district}/{dong}/{parcel}".encode()).hexdigest()[:24]
        point_by_id[identity]=positions.get((district,dong,parcel))
        group = groups[(district,dong,date[:6],identity)]
        group[band][0]+=1
        group[band][1]+=price * Decimal(59) / area
        retained += 1
    rows = [[district,dong,month,identity,[[count,round(float(total),5)] for count,total in buckets],point_by_id[identity]]
            for (district,dong,month,identity),buckets in sorted(groups.items())]
    result = dict(asOf=args.as_of,start=args.start,end=args.end,districtFiles=files,rows=rows)
    args.output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    print(json.dumps(dict(files=len(files),catalog_parcels=len(catalog),retained=retained,excluded_cancellations=len(sales&cancelled),rows=len(rows)),ensure_ascii=False))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seoul-kapt',type=Path,required=True)
    p.add_argument('--directory',type=Path,required=True)
    p.add_argument("--places",type=Path,required=True)
    p.add_argument('--points',type=Path)
    p.add_argument('--centers',type=Path)
    p.add_argument('--xls',nargs='+',required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--start',required=True)
    p.add_argument('--end',required=True)
    p.add_argument('--as-of',required=True)
    build(p.parse_args())
