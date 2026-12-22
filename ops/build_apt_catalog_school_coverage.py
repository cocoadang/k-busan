"""Measure missing catalog school distances using KOIES, map outlines and OSM.

Needs Python 3.10+, osmium, pyshp, pyproj and Shapely >= 2.1. Use the URLs recorded
in the output for KOIES school coordinates, school-to-zone table and elementary
zoning ZIPs plus the Geofabrik South Korea PBF. Pass --ids for a new audit (JSON
array of unscored complex IDs), or omit it to recompute the checked-in set.
Output records carry all candidate distances so joint assignments remain auditable.
"""

import argparse
import csv
import gzip
import io
import json
import re
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import osmium
import shapefile
from pyproj import CRS, Transformer
from shapely import Point, Polygon, STRtree, from_wkb, make_valid, transform, union_all
from shapely.geometry import shape


if __package__:
    from .apt_catalog_pin_sites import reviewed_pin_sites
else:
    from apt_catalog_pin_sites import reviewed_pin_sites


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
HOUSING = ROOT / 'src' / 'housing'
PROJECT = Transformer.from_crs(4326, 5186, always_xy=True).transform
PARCELS = ROOT / 'ops' / 'apt_catalog_school_parcels.20261222.json'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def load_csv(path):
    with zipfile.ZipFile(path) as archive:
        filename = next(n for n in archive.namelist() if n.endswith('.csv'))
        with io.TextIOWrapper(archive.open(filename), encoding='utf-8-sig') as source:
            yield from csv.DictReader(source)


def school_key(name):
    normalized = re.sub(r'[^가-힣0-9]', '', name).removesuffix('병설유치원')
    return re.sub(r'초(?:등학교|교)$', '초', normalized)


class MapSchools(osmium.SimpleHandler):
    """Extract named campus boundaries, without assuming that a school building is the campus."""

    def __init__(self):
        super().__init__()
        self.factory = osmium.geom.WKBFactory()
        self.areas = []
        self.gates = []

    def area(self, area):
        if area.tags.get('amenity') != 'school':
            return
        names = {area.tags.get(field) for field in ('name', 'name:ko', 'official_name', 'alt_name')}
        names = sorted(name for name in names if name and '초' in name)
        if not names or area.tags.get('building') not in (None, 'no'):
            return
        try:
            geometry = self.factory.create_multipolygon(area)
        except (RuntimeError, ValueError):
            return
        kind = 'way' if area.from_way() else 'relation'
        self.areas.append([names, f'{kind}/{area.orig_id()}', geometry])

    def node(self, node):
        if node.tags.get('barrier') != 'gate' or node.tags.get('access') in ('no', 'private'):
            return
        if node.tags.get('foot') == 'no' or node.tags.get('motor_vehicle') == 'designated':
            return
        if node.location.valid() and 36.7 <= node.location.lat <= 38.35 and 125.8 <= node.location.lon <= 128:
            self.gates.append([node.id, node.location.lon, node.location.lat])


def load_osm(pbf, cache):
    if cache and cache.exists():
        data = read_json(cache)
        if data['file'] == pbf.name and data['bytes'] == pbf.stat().st_size:
            return data
    handler = MapSchools()
    handler.apply_file(str(pbf), locations=True, idx='flex_mem',
                       filters=[osmium.filter.KeyFilter('amenity', 'barrier', 'name', 'name:ko')])
    data = {'file': pbf.name, 'bytes': pbf.stat().st_size, 'areas': handler.areas, 'gates': handler.gates}
    if cache:
        cache.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    return data


def catchment_index(path):
    districts = []
    polygons = []
    with zipfile.ZipFile(path) as archive:
        def part(suffix):
            return archive.read(next(n for n in archive.namelist() if n.endswith(suffix)))

        reader = shapefile.Reader(shp=io.BytesIO(part('.shp')), shx=io.BytesIO(part('.shx')),
                                  dbf=io.BytesIO(part('.dbf')), encoding='euc-kr')
        projection = CRS.from_wkt(part('.prj').decode())
        reproject = Transformer.from_crs(projection, 5186, always_xy=True).transform
        for entry in reader.iterShapeRecords():
            detail = entry.record.as_dict()
            if detail['SD_CD'] not in ('11', '41', '28') or not entry.shape.points:
                continue
            geometry = shape(entry.shape.__geo_interface__)
            if projection.to_epsg() != 5186:
                geometry = transform(geometry, reproject, interleaved=False)
            polygons.append(geometry if geometry.is_valid else make_valid(geometry))
            districts.append(detail['HAKGUDO_ID'])
    return districts, STRtree(polygons)


def campus_index(data):
    by_name = defaultdict(list)
    for names, ref, encoded in data['areas']:
        geometry = make_valid(transform(from_wkb(bytes.fromhex(encoded)), PROJECT, interleaved=False))
        if 1800 <= geometry.area <= 200000:
            for name in names:
                by_name[school_key(name)].append((ref, geometry))
    return by_name


def load_schools(path, campuses):
    schools = {}
    registers = read_json(PARCELS)['parcels']
    convert = Transformer.from_crs(5174, 5186, always_xy=True).transform
    for item in load_csv(path):
        if item['학교급구분'] != '초등학교' or item['운영상태'] != '운영' or not item['경도'] or not item['위도']:
            continue
        school_id = item['학교ID']
        point = Point(*PROJECT(float(item['경도']), float(item['위도'])))
        key = school_key(item['학교명'])
        choices = campuses.get(key, [])
        # Names in OSM may omit the municipal prefix in the official directory.
        address = (item['소재지도로명주소'] or item['소재지지번주소']).split()
        if len(address) >= 2 and address[0] in ('서울특별시', '인천광역시', '경기도'):
            city = address[1][:-1] if address[0] == '경기도' else address[0][:2]
            if address[0] == '경기도':
                choices = choices + campuses.get('경기' + key, [])
            if city and key.startswith(city) and len(key) > len(city) + 1:
                choices = choices + campuses.get(key.removeprefix(city), [])
            elif city:
                choices = choices + campuses.get(city + key, [])
        nearby = {ref: area for ref, area in choices if point.distance(area) <= 100}
        # If a nearby school shares the same name, only accept a unique site.
        footprint = next(iter(nearby.items())) if len(nearby) == 1 else None
        parcel = registers.get(school_id)
        if not footprint and parcel and parcel['name'] == item['학교명'] and (
                item['소재지지번주소'].startswith(parcel['address']) and parcel['epsg'] in (5174, 5186)):
            geometry = Polygon(parcel['points'])
            if parcel['epsg'] == 5174:
                geometry = transform(geometry, convert, interleaved=False)
            if geometry.is_valid and geometry.contains(point) and 1800 <= geometry.area <= 200000:
                footprint = ('kras/' + parcel['pnu'], geometry)
        schools[school_id] = {
            'name': item['학교명'], 'point': point, 'campus': footprint,
            'public': item['설립형태'] in ('국립', '공립'),
        }
    return schools


def load_catalog(ids):
    inventory = read_json(PUBLIC / 'apt-catalog-points' / '20261209.json')['points']
    sites = {
        key: (item[1:3], item[6] if len(item) > 6 else None)
        for key, item in inventory.items() if key in ids
    }
    directory = PUBLIC / 'apt-catalog-outlines' / '20261208'
    index = read_json(directory / 'index.json')
    packs = {}
    for group in ('tiles', 'extra', 'precision', 'renumbered', 'officialCoordinates'):
        for pack, offset, size in index.get(group, {}).values():
            if pack not in packs:
                packs[pack] = (directory / f'{pack}.pack').read_bytes()
            records = json.loads(gzip.decompress(packs[pack][offset:offset + size]))
            for key, name, point, bounds, outline, *_ in records:
                canonical = index.get('aliases', {}).get(key, key)
                if canonical in ids and key not in index['withdrawn']:
                    sites[canonical] = (point, outline)
    for key in list(sites):
        point, outline = sites[key]
        corrected = index.get('correctedParcels', {}).get(key)
        point = corrected[1] if corrected else index.get('aliasPoints', {}).get(key, point)
        sites[key] = (point, outline)
    for filename in ('aptCatalogTierAddressCoverage.json', 'aptCatalogAddressCoverage.json',
                     'aptCatalogSeoulAddressCoverage.json', 'aptCatalogRecheckedAddressCoverage.json',
                     'aptCatalogParcelAddressCoverage.json'):
        path = HOUSING / filename
        if not path.exists():
            continue
        for key, record in read_json(path).items():
            if record.get('coordinates'):
                sites[key] = (record['coordinates'], record.get('outline'))
    missing = ids - sites.keys()
    if missing:
        raise ValueError(f'No catalog location for {sorted(missing)}')
    return reviewed_pin_sites(HOUSING, sites)


def compound_polygon(outline, point):
    def ring(points):
        return [PROJECT(lon, lat) for lat, lon in points]

    if not outline:
        return None
    parts = [make_valid(Polygon(ring(exterior), [ring(hole) for hole in holes]))
             for exterior, *holes in outline if len(exterior) >= 3]
    geometry = union_all(parts)
    # A stale parcel outline must not displace a corrected map point.
    return geometry if geometry.area > 100 and geometry.distance(point) < 30 else None


def nearby_gates(geometry, gate_ids, gate_index):
    indices = gate_index.query(geometry.boundary, predicate='dwithin', distance=1)
    return [(gate_ids[i], gate_index.geometries[i]) for i in indices]


def measure(school_id, school, point, boundary, gates, gate_ids, gate_index):
    footprint = school['campus']
    reference, end = footprint or (None, school['point'])
    origin = boundary if boundary is not None else point
    metres = origin.distance(end)
    if boundary is not None and footprint:
        method = 'boundary'
        if metres >= 10 and gates:
            # Prefer a gate pair if both are mapped to the exact perimeters.
            pairs = [(a.distance(b), left, right) for left, a in gates
                     for right, b in nearby_gates(end, gate_ids, gate_index)]
            if pairs:
                metres, left, right = min(pairs)
                return [school_id, school['name'], round(metres, 3), 'gate', reference, left, right]
    elif boundary is not None:
        method = 'school-point'
    else:
        method = 'center-boundary' if footprint else 'center-point'
    return [school_id, school['name'], round(metres, 3), method, reference]


def generate(args):
    data = load_osm(args.pbf, args.cache)
    school_data = load_schools(args.locations, campus_index(data))
    gate_ids = [item[0] for item in data['gates']]
    gate_index = STRtree([Point(*PROJECT(lon, lat)) for _, lon, lat in data['gates']])
    eligible = defaultdict(set)
    for link in load_csv(args.links):
        if link['학교ID'] in school_data:
            eligible[link['학구ID']].add(link['학교ID'])
        elif (link['학구ID'], link['학교ID']) == ('Z000102112', 'B000004742'):
            # KOIES still links the retired Cheonbo ID. The Yangju office's
            # published list confirms the active campus for both complexes.
            if school_data['B000027079']['name'] != '천보초등학교':
                raise ValueError('Review the Yangju school crosswalk')
            eligible['Z000102112'].add('B000027079')
    zones, zone_index = catchment_index(args.zones)
    ids = set(read_json(args.ids) if args.ids else read_json(args.output)['rows'])
    sites = load_catalog(ids)
    public_ids = [key for key, school in school_data.items() if school['public']]
    public_index = STRtree([school_data[key]['point'] for key in public_ids])
    rows = {}
    for key, (coords, outline) in sorted(sites.items()):
        if not coords:
            raise ValueError(f'Unverified parcel point: {key}')
        point = Point(*PROJECT(coords[1], coords[0]))
        boundary = compound_polygon(outline, point)
        gates = nearby_gates(boundary, gate_ids, gate_index) if boundary is not None else []
        zone_ids = sorted({zones[i] for i in zone_index.query(point, predicate='covered_by')})
        # Deogyu 1 spans the Buheung and Jungwon zones. Both have
        # residential buildings (201–202 and 203–204) inside the same parcel.
        if key == 'catalog-cda64658ea53afacfe4cc049' and boundary is not None:
            verified = {'Z000102010', 'Z000102023'}
            intersecting = {zones[i] for i in zone_index.query(boundary, predicate='intersects')}
            if not verified <= intersecting:
                raise ValueError('Recheck Deogyu 1 residential catchments')
            zone_ids = sorted(verified)
        candidates = set().union(*(eligible[z] for z in zone_ids))
        if not candidates:
            # User-approved approximation only. Do not label this as assignment.
            nearest = public_index.nearest(point)
            radius = point.distance(public_index.geometries[nearest]) + 750
            nearby = public_index.query(point, predicate='dwithin', distance=radius)
            candidates = {public_ids[i] for i in nearby}
            zone_ids = []
        options = [measure(code, school_data[code], point, boundary, gates, gate_ids, gate_index)
                   for code in candidates]
        options.sort(key=lambda record: (record[2], record[0]))
        rows[key] = [zone_ids, options if zone_ids else options[:1]]
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('zones', 'locations', 'links', 'pbf'):
        parser.add_argument('--' + option, type=Path, required=True)
    parser.add_argument('--ids', type=Path)
    parser.add_argument('--cache', type=Path)
    parser.add_argument('--output', type=Path, default=HOUSING / 'aptCatalogSchoolCoverage.20261222.odbl.json')
    args = parser.parse_args()
    rows = generate(args)
    payload = {
        'sources': {
            'zoneEdition': '2026-09-20',
            'schoolEdition': '2026-10-01',
            'zones': 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2966&atchFileId=FILE_000000100002996&fileSn=0',
            'links': 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2961&atchFileId=FILE_000000100002991&fileSn=0',
            'schools': 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2967&atchFileId=FILE_000000100002997&fileSn=0',
            'osm': 'https://download.geofabrik.de/asia/south-korea/south-korea-261220.osm.pbf',
            'kras': read_json(PARCELS)['source'],
            'Z000102112': {
                'school': 'B000027079', 'retired': 'B000004742',
                'district': 'https://goedy.kr/goedy/cm/cntnts/cntntsView.do?cntntsId=2316&mi=10230',
                'notice2027': 'https://www.goedy.kr/goedy/na/ntt/selectNttInfo.do?bbsId=10209&mi=10288&nttSn=1691041',
                'table': 'https://www.goedy.kr/upload/goedy/na/bbs_10209/2026/11/748129a3-d2c0-4a29-aacc-a29f6d9f8121.xlsx',
                'sheet': 1, 'rows': [348, 349, 353, 354],
            },
            'attribution': '© OpenStreetMap contributors · ODbL-1.0',
            'projection': 'EPSG:5186',
        },
        'rows': rows,
    }
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(rows), Counter(options[0][3] for zones, options in rows.values()))
    print('multiple candidates', sum(len(options) > 1 for zones, options in rows.values()))
    print('assumed nearest school', sum(not zones for zones, options in rows.values()))


if __name__ == '__main__':
    main()
