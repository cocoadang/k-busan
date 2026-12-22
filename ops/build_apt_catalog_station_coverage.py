"""Measure gaps in the map catalogue, without changing existing station evidence.

Install osmium, openpyxl, shapely >= 2 and pyproj. Supply the dated KRIC national
station workbook and Geofabrik South Korea PBF recorded in the output metadata.
--missing accepts a JSON list of ids, or a dictionary keyed by id, exported from
the map audit before this supplement. Omit it to replay the checked-in selection.
Additional reviewed address registrations are picked up from the sidecars.
"""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path
import re

import openpyxl
import osmium
from pyproj import Transformer
from shapely import MultiPolygon, Point, Polygon, STRtree


if __package__:
    from .apt_catalog_pin_sites import reviewed_pin_sites
else:
    from apt_catalog_pin_sites import reviewed_pin_sites


ROOT = Path(__file__).resolve().parents[1]
HOUSING = ROOT / 'src' / 'housing'
OUTPUT = HOUSING / 'aptCatalogStationCoverage.20261222.odbl.json'
project = Transformer.from_crs(4326, 5179, always_xy=True).transform


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def in_region(lat, lng):
    return 36.5 <= lat <= 38.6 and 125.5 <= lng <= 128.5


def point(coords):
    lat, lng = coords
    if not in_region(lat, lng):
        raise ValueError(f'Unexpected map coordinates {coords}')
    return Point(*project(lng, lat))


def sites(ids):
    directory = ROOT / 'public' / 'apt-catalog-outlines' / '20261208'
    index = load(directory / 'index.json')
    points = load(ROOT / 'public' / 'apt-catalog-points' / '20261209.json')['points']
    seen = {}
    for key, row in points.items():
        if key in ids:
            seen[key] = (row[1:3], row[6] if len(row) > 6 else None)
    packs = {}
    for layer in ['tiles', 'extra', 'precision', 'renumbered', 'officialCoordinates']:
        for pack, offset, length in index[layer].values():
            if pack not in packs:
                packs[pack] = (directory / f'{pack}.pack').read_bytes()
            raw = gzip.decompress(packs[pack][offset:offset + length])
            for key, _, coords, _, outline, *_ in json.loads(raw):
                canonical = index['aliases'].get(key, key)
                if key not in index['withdrawn'] and canonical in ids:
                    seen[canonical] = (coords, outline)
    for key, (coords, outline) in seen.items():
        coords = index['aliasPoints'].get(key, coords)
        if key in index['correctedParcels']:
            coords = index['correctedParcels'][key][1]
        seen[key] = (coords, outline)
    for filename in ['aptCatalogTierAddressCoverage.json', 'aptCatalogAddressCoverage.json',
                     'aptCatalogSeoulAddressCoverage.json', 'aptCatalogRecheckedAddressCoverage.json',
                     'aptCatalogParcelAddressCoverage.json']:
        for key, row in load(HOUSING / filename).items():
            seen[key] = (row['coordinates'], row.get('outline'))
    if ids - seen.keys():
        raise ValueError(f'Missing locations {ids - seen.keys()}')
    return reviewed_pin_sites(HOUSING, seen)


def simple_name(name):
    name = re.sub(r'\([^)]*\)', '', name)
    name = re.sub(r'^(?:인천\s*)?\d+호선\s*|^\S+선\s+|\s+\d+호선$', '', name.strip())
    return re.sub(r'[\s·∙.]', '', name.removesuffix('역'))


def station_rows(workbook):
    book = openpyxl.load_workbook(workbook, read_only=True, data_only=True)
    for row in book.active.iter_rows(min_row=2, values_only=True):
        coords = [float(row[9]), float(row[10])]
        if row[2] == 'I4108' and str(row[0]) == '1204' and '중랑구' in row[12]:
            # KRIC associates Seoul Yangwon's name and address with the distant
            # Gyeongbuk namesake's coordinates. Use the station node belonging
            # to stop_area 8064357 for the entrance proximity check only.
            coords = [37.6065818, 127.1079346]  # OSM node 355173626, v27
        if in_region(*coords) and row[3] != '자기부상철도':
            name = row[1].split('(')[0].strip().removesuffix('역')
            yield name, coords, str(row[2]), str(row[0])
    book.close()
    # GTX-A stations without an existing urban railway interchange. Same KRIC
    # coordinates as aptGtxA.ts, from the separate metropolitan railway sheet.
    yield '운정중앙', [37.716044, 126.728133], 'GTX-A', 'X101'
    yield '킨텍스', [37.66528, 126.748166], 'GTX-A', 'X102'
    yield '동탄', [37.200066805866, 127.09573727988], 'GTX-A', 'X111'
    # The operator lists this passenger stop beyond Tapseok, absent from the
    # KRIC station sheet. Use the OSM halt and stop_area identity, not a
    # fabricated national station code. https://www.ulrt.co.kr/doc/contents/information/time.php
    yield '차량기지임시승강장', [37.7286287, 127.094886], 'L41U1', 'osm-relation-13389684'


class Entrances(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.exits = []
        self.groups = defaultdict(set)
        self.main_doors = {}

    def node(self, n):
        if not in_region(n.location.lat, n.location.lon):
            return
        if n.tags.get('access') in ('private', 'no') or n.tags.get('foot') == 'no':
            return
        if any(n.tags.get(tag) == 'yes' for tag in ('disused', 'abandoned', 'construction')):
            return
        record = (n.id, n.version, [n.location.lat, n.location.lon], dict(n.tags))
        if n.tags.get('railway') in ('subway_entrance', 'train_station_entrance'):
            self.exits.append(record)
        elif n.tags.get('entrance') == 'main':
            self.main_doors[n.id] = record

    def way(self, w):
        # Yeoncheon has no separate railway entrance nodes. Both surveyed
        # public main doors are members of the station's building perimeter.
        if w.id == 1183399343 and w.tags.get('building') == 'train_station':
            for node in w.nodes:
                if node.ref in self.main_doors:
                    self.groups[node.ref].add('연천')
                    self.exits.append(self.main_doors[node.ref])

    def relation(self, r):
        if r.tags.get('public_transport') != 'stop_area':
            return
        for member in r.members:
            if member.type == 'n':
                for key in ('name:ko', 'name'):
                    if r.tags.get(key):
                        self.groups[member.ref].add(simple_name(r.tags[key]))


def destinations(stations, pbf):
    entrances = Entrances()
    entrances.apply_file(str(pbf), filters=[
        osmium.filter.TagFilter(('railway', 'subway_entrance'), ('railway', 'train_station_entrance'),
                                ('public_transport', 'stop_area'), ('building', 'train_station'),
                                ('entrance', 'main'))])
    keys = defaultdict(list)
    for index, station in enumerate(stations):
        keys[simple_name(station[0])].append(index)
    centers = [point(row[1]) for row in stations]
    matched, unmatched = [], []
    for node, version, coords, tags in entrances.exits:
        ref = tags.get('ref', '')
        names = entrances.groups[node]
        for key in ('description:ko', 'description', 'name:ko', 'name'):
            match = re.search(r'(.+?역)\s*(\d+(?:-\d+)?)번\s*출(?:입)?구', tags.get(key, ''))
            if match:
                names.add(simple_name(match[1]))
                ref = ref or match[2]
        # Two exits retain the old name after the 2021 rename to Neunggil
        # (KRIC 1760). https://council-record.ansan.go.kr/minutes/svc/web/cms/mnts/SvcMntsViewer.php?schSn=5850
        if node in (3403277118, 3403277119) and '신길온천' in names:
            names.add('능길')
        # The interchange is split into two stop areas (17413359/17413360).
        # Both qualify only near Seongnam station 1512 in the KRIC workbook.
        if 11778014340 <= node <= 11778014344 and names & {'성남GTX', '성남경강선'}:
            names.add('성남')
        pt = point(coords)
        # Require both a station name join and a local match, never assign an
        # exit to a station by nearest-neighbour distance alone.
        choices = [(pt.distance(centers[i]), i) for name in names for i in keys[name]]
        if not choices or min(choices)[0] > 650:
            # Scope each exclusion to this snapshot. A changed node must go
            # back through the usual unmatched-entrance review.
            if (node, version) in {
                (7892365604, 3),  # Anyang underground shopping mall entrance
                (12145635840, 4),  # unsigned 5-2, no station membership or station name
                (3404901183, 6),  # labelled Sangwangsimni but >800 m east of station 0207
            }:
                continue
            if node == 13065763306 and not names and math.dist(coords, [37.662777, 126.8399102]) < .00001:
                continue  # Wolleung, Gyooe Line intercity train only
            # Intercity-only services outside the metropolitan subway network:
            # Gyooe Line Mugunghwa and Jungbu Naeryuk Line KTX.
            if names and names <= {'일영', '장흥', '송추', '가남', '감곡장호원'}:
                continue
            unmatched.append((pt, node, sorted(names)))
            continue
        _, i = min(choices)
        ref = ref or tags.get('name', '')
        ref = ref if re.fullmatch(r'\d+(?:-\d+)?', ref) else ''
        matched.append((pt, i, coords, [node, version, ref]))
    # Require review if a station with no mapped exits is closer. An interchange
    # with entrances labelled for just one of its lines is still served.
    served = {i for _, i, _, _ in matched}
    for i, (name, coords, *_) in enumerate(stations):
        if not any(j in served and centers[i].distance(centers[j]) < 500
                   for j in keys[simple_name(name)]):
            unmatched.append((centers[i], f'KRIC {stations[i][3]}', [name]))
    print(f'{len(stations)} station rows, {len(matched)} matched exits')
    return matched, unmatched


def physical_shape(coords, outline):
    if not outline:
        return None
    def ring(points):
        return [project(lng, lat) for lat, lng in points]
    area = MultiPolygon([Polygon(ring(part[0]), [ring(hole) for hole in part[1:]])
                         for part in outline])
    return area if area.is_valid and area.covers(point(coords)) else None


def measure(locations, stations, destinations, unmatched):
    tree = STRtree([row[0] for row in destinations])
    results = {}
    counts = Counter()
    for key, (coords, outline) in sorted(locations.items()):
        shape = physical_shape(coords, outline)
        origin = shape if shape is not None else point(coords)
        dest, index, target, exit_data = destinations[tree.nearest(origin)]
        if shape is not None and origin.covers(dest):
            shape = None
            origin = point(coords)
            dest, index, target, exit_data = destinations[tree.nearest(origin)]
        distance = origin.distance(dest)
        if not math.isfinite(distance) or distance < 0:
            raise ValueError(key)
        for pt, node, names in unmatched:
            if origin.distance(pt) < distance:
                raise ValueError(f'Review nearer unmatched node {node} {names} for {key}')
        name, _, line, code = stations[index]
        basis = 'boundary' if shape is not None else 'center'
        counts[basis] += 1
        results[key] = [name, round(distance, 6), basis, line, code, coords, target, *exit_data]
    print(len(results), dict(counts))
    return results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('workbook', type=Path)
    parser.add_argument('pbf', type=Path)
    parser.add_argument('--missing', type=Path)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    args = parser.parse_args()
    ids = set(load(args.missing) if args.missing else load(OUTPUT)['records'])
    locations = sites(ids)
    stations = list(station_rows(args.workbook))
    rows, unmatched = destinations(stations, args.pbf)
    result = {
        'stationSource': 'https://data.kric.go.kr/rips/M_01_01/detail.do?id=32',
        'gtxSource': 'https://data.kric.go.kr/rips/M_01_01/detail.do?id=1294',
        'stationSha256': digest(args.workbook),
        'entranceSource': 'https://download.geofabrik.de/asia/south-korea.html',
        'entranceSha256': digest(args.pbf),
        'attribution': '© OpenStreetMap contributors · https://www.openstreetmap.org/copyright',
        'license': 'ODbL-1.0',
        'records': measure(locations, stations, rows, unmatched),
    }
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n',
                           encoding='utf-8')


if __name__ == '__main__':
    main()
