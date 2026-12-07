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
from statistics import median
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
    # Same official parcel, reviewed for previously unpriced Seoul living areas.
    ('강남구', '논현동', '103-0'): ('쌍용', '논현쌍용'),
    ('강남구', '삼성동', '106-0'): ('풍림1차', '삼성풍림아파트1차'),
    ('강남구', '삼성동', '11-0'): ('롯데캐슬프레미어', '삼성롯데캐슬프레미어'),
    ('강남구', '삼성동', '17-0'): ('삼성동롯데', '삼성롯데'),
    ('강남구', '삼성동', '2-0'): ('서광', '삼성서광'),
    ('강남구', '삼성동', '48-0'): ('한일', '삼성동한일'),
    ('강남구', '삼성동', '50-0'): ('현대힐스테이트2단지', '삼성동힐스테이트2단지'),
    ('강남구', '삼성동', '7-3'): ('래미안삼성2차', '삼성래미안2차'),
    ('강남구', '삼성동', '78-4'): ('청구', '삼성청구타운'),
    ('강남구', '압구정동', '397-0'): ('미성2차', '압구정미성2차'),
    ('강남구', '역삼동', '716-3'): ('개나리sk뷰', '개나리skview'),
    ('강남구', '역삼동', '720-25'): ('대우디오빌', '대우디오빌역삼'),
    ('강남구', '역삼동', '722-0'): ('경남아너스빌', '역삼경남'),
    ('강남구', '역삼동', '754-0'): ('개나리래미안', '역삼개나리래미안'),
    ('강남구', '역삼동', '755-1'): ('개나리푸르지오', '역삼개나리푸르지오'),
    ('강남구', '역삼동', '755-4'): ('e편한세상', '역삼e편한세상'),
    ('강남구', '역삼동', '826-37'): ('쌍용플레티넘밸류', '역삼쌍용플래티넘밸류'),
    ('강남구', '역삼동', '835-67'): ('금호어울림', '역삼금호어울림'),
    ('강남구', '일원동', '614-0'): ('현대4', '개포4차현대'),
    ('강남구', '일원동', '615-0'): ('우성7', '개포7차우성'),
    ('강남구', '일원동', '735-0'): ('가람', '수서가람'),
    ('강남구', '청담동', '134-16'): ('신동아', '청담신동아'),
    ('강남구', '청담동', '23-0'): ('현대', '청담2차현대'),
    ('강남구', '청담동', '30-33'): ('청담대림이편한세상', '청담대림'),
    ('강동구', '둔촌동', '134-10'): ('신성둔촌미소지움2', '신성둔촌미소지움2차'),
    ('강동구', '둔촌동', '135-1'): ('현대3', '둔촌현대3차'),
    ('강동구', '둔촌동', '546-0'): ('신성둔촌미소지움1', '신성둔촌미소지움1차'),
    ('강동구', '둔촌동', '555-0'): ('신동아파밀리에', '둔촌신동아'),
    ('강동구', '둔촌동', '603-0'): ('프라자', '둔촌프라자'),
    ('강동구', '둔촌동', '611-0'): ('한솔솔파크', '둔촌한솔솔파크'),
    ('강동구', '둔촌동', '70-5'): ('현대2', '둔촌현대2차'),
    ('강동구', '둔촌동', '89-0'): ('현대4', '둔촌현대4차'),
    ('강동구', '명일동', '251-1'): ('현대명일', '명일현대'),
    ('강동구', '명일동', '38-0'): ('삼익그린11차', '명일삼익그린11차'),
    ('강동구', '명일동', '41-0'): ('고덕삼환', '삼환고덕'),
    ('강동구', '명일동', '42-0'): ('명일우성', '명일동우성'),
    ('강동구', '명일동', '44-0'): ('신동아', '명일신동아'),
    ('강동구', '명일동', '47-0'): ('삼환', '명일삼환'),
    ('강동구', '명일동', '54-0'): ('한양', '명일한양'),
    ('강동구', '명일동', '56-0'): ('현대고덕', '고덕현대'),
    ('동작구', '노량진동', '323-0'): ('우성', '노량진우성'),
    ('동작구', '노량진동', '330-0'): ('삼익', '노량진삼익'),
    ('동작구', '노량진동', '332-0'): ('쌍용예가', '노량진쌍용예가'),
    ('동작구', '본동', '481-0'): ('신동아', '본동신동아'),
    ('동작구', '본동', '487-0'): ('한신휴플러스', '본동한신휴플러스'),
    ('동작구', '본동', '492-0'): ('삼성래미안', '본동삼성래미안'),
    ('서대문구', '냉천동', '260-0'): ('동부센트레빌', '냉천동부센트레빌'),
    ('서대문구', '북아현동', '1009-0'): ('두산', '북아현두산'),
    ('성동구', '옥수동', '4-0'): ('현대', '옥수현대'),
    ('성동구', '옥수동', '428-0'): ('극동', '옥수극동'),
    ('성동구', '옥수동', '436-0'): ('극동그린', '옥수극동그린'),
    ('성동구', '옥수동', '60-0'): ('풍림아이원', '옥수강변풍림아이원'),
    ('송파구', '가락동', '102-0'): ('한신1', '가락한신'),
    ('송파구', '가락동', '120-4'): ('가락우성2', '가락우성2차'),
    ('송파구', '가락동', '142-0'): ('풍림1', '가락풍림'),
    ('송파구', '가락동', '165-0'): ('래미안파크팰리스', '가락래미안파크팰리스'),
    ('송파구', '가락동', '176-0'): ('삼환', '삼환가락'),
    ('송파구', '가락동', '192-0'): ('극동', '가락극동'),
    ('송파구', '가락동', '21-6'): ('가락쌍용2차', '가락2차쌍용'),
    ('송파구', '가락동', '478-0'): ('송파동부쎈트레빌', '송파동부센트레빌'),
    ('송파구', '가락동', '55-0'): ('현대6차', '가락현대6차'),
    ('송파구', '가락동', '70-19'): ('대림', '가락대림'),
    ('송파구', '방이동', '212-8'): ('코오롱', '방이코오롱'),
    ('송파구', '방이동', '217-0'): ('대림', '방이대림가락'),
    ('송파구', '방이동', '225-0'): ('한양3', '잠실한양3차'),
    ('영등포구', '대방동', '502-0'): ('대방동현대', '대방현대1차'),
    ('영등포구', '대방동', '505-0'): ('우정', '대방우정'),
    ('영등포구', '여의도동', '11-1'): ('순복음초원', '여의도초원'),
    ('영등포구', '여의도동', '30-0'): ('목화', '여의도목화'),
    ('영등포구', '여의도동', '30-2'): ('삼부', '여의도삼부'),
    ('영등포구', '여의도동', '32-0'): ('수정', '여의도수정'),
    ('영등포구', '여의도동', '54-0'): ('진주', '여의도진주'),
    ('용산구', '보광동', '151-0'): ('리버빌삼성', '보광삼성리버빌'),
    ('용산구', '한강로2가', '2-8'): ('벽산메가트리움', '한강로벽산메가트리움'),
    ('용산구', '한강로2가', '417-0'): ('용산파크e편한세상', '용산파크이편한세상'),
    ('용산구', '한남동', '522-1'): ('한남동동원베네스트', '동원베네스트'),
    ('용산구', '한남동', '802-0'): ('리버탑', '한남리버탑'),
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


# One scope per certified complex. Some Mokdong Shinshigaji addresses are in Sinjeong-dong.
MOKDONG_PARCELS = {
    '901-0':1, '902-0':2, '903-0':3, '904-0':4, '912-0':5, '911-0':6, '925-0':7,
    '314-0':8, '312-0':9, '311-0':10, '325-0':11, '326-0':12, '327-0':13, '329-0':14,
}


def clean_small_sales(records):
    by_complex = defaultdict(list)
    for row in records:
        date = datetime.strptime(row[4], '%Y%m%d').toordinal()
        by_complex[row[:3]].append((row,date,row[6]/row[5]))
    for rows in by_complex.values():
        for row,date,unit in rows:
            peers = [p for other,when,p in rows if other != row and abs(other[5]-row[5]) <= Decimal('0.5')
                     and abs(when-date)<=90 and min(other[7],2)==min(row[7],2)]
            if len(peers)<3 or unit > median(peers)*Decimal('0.8'):
                yield row


def build_large_reference(args, directory):
    by_parcel = defaultdict(list)
    for r in directory:
        if r.get('homes',0)<1000 or r.get('details',{}).get('rentalShare')==100:
            continue
        by_parcel[(r['district'],r['dong'],parcel_key(r.get('parcel','')))].append(r)
    matched = defaultdict(lambda: [set(),set()])
    types = defaultdict(lambda: [set(),set()])
    for path in sorted(args.xls):
        sheet = xlrd.open_workbook(path).sheet_by_index(0)
        header = sheet.row_values(0)
        cols = [header.index(x) for x in ['시군구','번지','건물명','계약일','거래금액(만원)','건물전용면적(㎡)','층','계약해제일','거래유형']]
        for i in range(1,sheet.nrows):
            dd,raw_parcel,name,date,amount,area,floor,cancel,dealing = [str(sheet.cell_value(i,col)).strip() for col in cols]
            if len(dd.split())!=2 or not args.start<=date<=args.end:
                continue
            district,dong=dd.split()
            try:
                sale=(datetime.strptime(date,'%Y%m%d').strftime('%Y-%m-%d'),float(area),int(amount.replace(',','')),int(floor))
                if not 0<sale[1]<1000 or sale[2]<=0 or sale[3]<=0:
                    continue
            except (ValueError,OverflowError):
                continue
            # Exclude source-confirmed direct sales even if the transaction name
            # uses a different label. Do not suppress a distinct brokerage sale
            # with the same tuple in that dong.
            if cancel in ('','-') and dealing in ('직거래','중개거래'):
                types[(district,dong)][dealing=='중개거래'].add(sale)
            parcel, normalized = parcel_key(raw_parcel), name_key(name)
            if not parcel:
                continue
            candidates=by_parcel.get((district,dong,parcel),[])
            # Both labels use the same official apartment address: 고산자로32길 78.
            if (district,dong,parcel,normalized)==('동대문구','용두동','798-0','청량리역한양수자인그라시엘'):
                candidates=[r for r in by_parcel.get((district,dong,'39-1'),[])
                            if r['id']=='A10023188' and '고산자로32길 78' in r['address']]
            if (district,dong,parcel,normalized)==('용산구','한강로3가','98-0','센트럴파크'):
                candidates=[r for r in by_parcel.get((district,dong,'63-70'),[]) if r['id']=='A10024691']
                normalized='용산센트럴파크'
            ids=[]
            for r in candidates:
                expected=name_key(r['name'])
                mok = MOKDONG_PARCELS.get(parcel) if district=='양천구' and dong in ('목동','신정동') else None
                mok_match = bool(mok and normalized==f'목동신시가지{mok}' and expected in (f'목동{mok}단지',f'목동신시가지{mok}단지'))
                if expected==normalized or mok_match:
                    ids.append(r['id'])
            if len(ids)!=1:
                continue
            if cancel not in ('','-') or dealing=='직거래':
                matched[ids[0]][1].add(sale)
            elif dealing=='중개거래':
                matched[ids[0]][0].add(sale)
    sales = {key: sorted(a-b) for key,(a,b) in sorted(matched.items()) if a-b}
    excluded = {key:sorted(b) for key,(_,b) in sorted(matched.items()) if b}
    known_direct = {district+'/'+dong:sorted(d-b) for (district,dong),(d,b) in sorted(types.items()) if d-b}
    body = dict(asOf=args.as_of,start=args.start,end=args.end,sales=sales,excluded=excluded,direct=known_direct)
    args.large_output.write_text(json.dumps(body,ensure_ascii=False,separators=(',',':'))+'\n')
    print(json.dumps(dict(large_reference_complexes=len(sales),large_reference_sales=sum(map(len,sales.values())),
                          direct_rows=sum(map(len,known_direct.values())),matched_exclusions=sum(map(len,excluded.values())))))

def build(args):
    catalog = official_catalog(args.seoul_kapt)
    reviewed = json.loads((Path(__file__).resolve().parents[1] / 'src/housing/aptYongsanReviewedTargets.json').read_text())
    reviewed_by_sale_identity = {
        (t['district'], t['dong'], parcel, sale_name): (t['parcel'], t['catalogName'], t['homes'])
        for t in reviewed if not t['aptId'] for parcel, sale_name in t['saleNames']
    }
    located = coordinate_book(args.points)
    centers = [tuple(map(radians,p)) for p in json.loads(args.centers.read_text())] if args.centers else []
    positions = {}
    trade_labels = defaultdict(set)
    places = {(entry["district"], dong) for entry in json.loads(args.places.read_text()) for dong in entry["dongs"]}
    directory = json.loads(args.directory.read_text())['directory']
    if args.large_output:
        build_large_reference(args,directory)
    large = {(row['district'], row['dong'], parcel_key(row.get('parcel', ''))) for row in directory if row.get('homes',0) >= 1000}
    sales = set()
    cancelled = set()
    files = []
    for path in sorted(args.xls):
        sheet = xlrd.open_workbook(path).sheet_by_index(0)
        fields = ['시군구', '번지', '건물명', '계약일', '거래금액(만원)', '건물전용면적(㎡)', '층', '계약해제일', '거래유형']
        header = sheet.row_values(0)
        cols = [header.index(field) for field in fields]
        files.append(Path(path).stem)
        for i in range(1, sheet.nrows):
            cells = [str(sheet.cell_value(i,col)).strip() for col in cols]
            district_dong, parcel, name, date, amount, area, floor, cancelled_on, dealing = cells
            parts = district_dong.split()
            if len(parts) != 2:
                continue
            district, dong = parts
            identity = (district,dong,parcel_key(parcel))
            if not identity[2] or identity in large:
                continue
            trade_name = name_key(name)
            reviewed_target = reviewed_by_sale_identity.get((*identity, trade_name))
            if reviewed_target:
                canonical_parcel, catalog_name, homes = reviewed_target
                canonical = district, dong, canonical_parcel
                # Do not combine a verified lot with another registered complex at a conflicting lot.
                if catalog.get(canonical, set()) != {(catalog_name,homes)} or (
                    identity!=canonical and catalog.get(identity, set()) not in (set(), {(catalog_name,homes)})
                ) or canonical in large:
                    continue
                identity = canonical
            claims = catalog.get(identity, set())
            if any(homes >= 1000 for _, homes in claims):
                continue
            alias = REVIEWED_NAMES.get(identity)
            catalog_name = reviewed_target[1] if reviewed_target else (alias[1] if alias and alias[0] == trade_name else trade_name)
            candidates = {(listed, homes) for listed, homes in claims if listed == catalog_name}
            if len(claims) != 1 or len(candidates) != 1 or not 0 < next(iter(candidates))[1] < 1000:
                continue
            homes = next(iter(candidates))[1]
            known_points = located.get((district,dong,catalog_name,homes),set())
            point = next(iter(known_points)) if len(known_points)==1 else None
            if not reviewed_target and (district,dong) not in places and not within_buffer(point,centers):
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
            if cancelled_on not in ('','-') or dealing=='직거래':
                cancelled.add(key)
            elif dealing=='중개거래':
                sales.add(key)
                trade_labels[identity].add(str(name).strip())
    groups = defaultdict(lambda: [[0, Decimal(0)] for _ in SIZE_BANDS])
    other_areas_by_row = defaultdict(lambda: defaultdict(lambda: [0, Decimal(0)]))
    point_by_id = {}
    label_by_id = {}
    retained = 0
    for district,dong,parcel,name,date,area,price,floor in clean_small_sales(sales - cancelled):
        band = next((i for i,(low,high) in enumerate(SIZE_BANDS) if low <= area < high),None)
        if not 0 < area < 1000:
            continue
        identity = sha256(f"{district}/{dong}/{parcel}".encode()).hexdigest()[:24]
        point_by_id[identity]=positions.get((district,dong,parcel))
        label_by_id[identity]=sorted(trade_labels[(district,dong,parcel)],key=lambda n:(len(n),n))[0]
        row_key = district,dong,date[:6],identity
        group = groups[row_key]
        equivalent = price * Decimal(59) / area
        if band is not None:
            group[band][0]+=1
            group[band][1]+=equivalent
        if band not in (0,1):
            other = other_areas_by_row[row_key][int(area)]
            other[0] += 1
            other[1] += equivalent
        retained += 1
    rows = [[district,dong,month,identity,[[count,round(float(total),5)] for count,total in buckets],point_by_id[identity],label_by_id[identity],
             [[area,count,round(float(total),5)] for area,(count,total) in sorted(other_areas_by_row[(district,dong,month,identity)].items())]]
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
    p.add_argument('--large-output',type=Path)
    p.add_argument('--start',required=True)
    p.add_argument('--end',required=True)
    p.add_argument('--as-of',required=True)
    build(p.parse_args())
