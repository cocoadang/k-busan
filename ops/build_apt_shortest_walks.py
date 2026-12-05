"""Generate the shortest mapped apartment-to-school and apartment-to-station walks."""
import argparse
from collections import Counter, defaultdict
import csv
from contextlib import contextmanager
from functools import lru_cache
from heapq import heappop, heappush
import io
import json
import math
from pathlib import Path
import re
import zipfile

import numpy as np
from openpyxl import load_workbook
import osmium
from scipy.spatial import cKDTree
from shapely import from_wkb, make_valid
from shapely.geometry import Point, Polygon
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

from apt_building_walks import PropertyNetwork
from apt_complex_walks import access_routes
from build_apt_terrain import LOCAL, key
from build_apt_walks import WalkNetwork, school_key, school_zones

BOUNDS = (126.30, 36.83, 127.89, 38.29)
SCHOOL_LIMIT = 4000
STATION_LIMIT = 5000
METRO_LINES = {
    '경부선', '경원선', '장항선', '경인선', '일산선', '안산과천선', '경의중앙선',
    '경춘선', '경강선', '분당선', '수인선', '서해선', '인천국제공항선',
    '신분당선', '에버라인', '의정부', '우이신설선', '김포도시철도',
}


def xy(latitude, longitude):
    return LOCAL.transform(float(longitude), float(latitude))


def complex_key(name):
    return key(name).removesuffix('아파트')


def school_alias(name):
    return re.sub(r'^(서울|인천)', '', school_key(name))


class RegionalNetwork(WalkNetwork):
    def __init__(self, names):
        super().__init__(bounds=BOUNDS)
        self.names = names
        self.apartments = defaultdict(dict)
        self.unnamed_apartments = {}
        self.exit_info = {}
        self.named_school_gates = defaultdict(dict)
        self.station_groups = {}

    def node(self, node):
        super().node(node)
        if not node.location.valid() or not self.in_bounds(node.location.lon, node.location.lat):
            return
        tags = node.tags
        name = tags.get('name:ko') or tags.get('name')
        if node.id in self.exits:
            if tags.get('disused') == 'yes' or tags.get('abandoned') == 'yes':
                self.exits.pop(node.id, None)
            else:
                self.exit_info[node.id] = (name or '', tags.get('ref', ''))
        if name and node.id not in self.denied_nodes:
            gate = re.search(r'^(.+?초(?:등학교)?)\s*[-– ]*\s*(?:정문|후문|통학문|출입구)', name)
            if gate:
                self.named_school_gates[school_alias(gate[1])][node.id] = LOCAL.transform(node.location.lon, node.location.lat)
        if tags.get('railway') == 'station' and tags.get('ref') in {
                'X101', 'X102', 'X103', 'X105', 'X106', 'X108', 'X109', 'X110', 'X111'}:
            name = tags.get('name:ko') or tags.get('name')
            if name:
                self.stations[node.id] = (LOCAL.transform(node.location.lon, node.location.lat), name)

    def relation(self, relation):
        if relation.tags.get('public_transport') != 'stop_area':
            return
        members = [member.ref for member in relation.members if member.type == 'n']
        if members:
            self.station_groups[relation.id] = members

    def area(self, area):
        if area.tags.get('amenity') == 'school':
            super().area(area)
            return
        if area.tags.get('landuse') != 'residential' and area.tags.get('residential') not in {'apartments', 'condominium'}:
            return
        names = {complex_key(name) for field in ('name', 'name:ko', 'official_name', 'alt_name')
                 for name in area.tags.get(field, '').split(';')} & self.names
        identified_as_apartments = area.tags.get('residential') in {'apartments', 'condominium'}
        if not names and not identified_as_apartments:
            return
        if not names and any(area.tags.get(field) for field in ('name', 'name:ko', 'official_name')):
            return
        try:
            geometry = from_wkb(bytes.fromhex(self.geometry.create_multipolygon(area)))
        except (RuntimeError, ValueError):
            return
        if geometry.intersects(self.extent):
            footprint = make_valid(transform(LOCAL.transform, geometry))
            if 4500 <= footprint.area <= 600000:
                for name in names:
                    self.apartments[name][area.id] = footprint
                if not names:
                    self.unnamed_apartments[area.id] = footprint

    def prepare_roads(self):
        self.road_ids = list(self.edges)
        self.road_tree = cKDTree([self.coords[node] for node in self.road_ids])
        self.gate_ids = sorted((self.entrances.keys() & self.edges.keys()) - self.denied_nodes)
        self.gate_tree = cKDTree([self.entrances[node] for node in self.gate_ids]) if self.gate_ids else None
        self.entrance_ids = sorted(self.entrances)
        self.entrance_tree = cKDTree([self.entrances[node] for node in self.entrance_ids])
        self.apartment_tree = STRtree(list(self.unnamed_apartments.values())) if self.unnamed_apartments else None

    def snap(self, point, limit, neighbors=1):
        # A path can pass the gate without a vertex at the gate. Project onto a
        # local segment and add the distance along it in either direction.
        distances, indices = self.road_tree.query(point, k=max(8, neighbors), distance_upper_bound=limit + 70)
        segments = set()
        for distance, index in zip(np.atleast_1d(distances), np.atleast_1d(indices)):
            if not math.isfinite(distance):
                continue
            node = self.road_ids[index]
            if node in self.denied_nodes:
                continue
            segments.update(tuple(sorted((node, adjacent))) for adjacent, _ in self.edges[node]
                            if adjacent not in self.denied_nodes)
        candidates = []
        for left, right in segments:
            x1, y1 = self.coords[left]
            x2, y2 = self.coords[right]
            dx, dy = x2 - x1, y2 - y1
            length = math.hypot(dx, dy)
            if not length:
                continue
            t = max(0, min(1, ((point[0] - x1) * dx + (point[1] - y1) * dy) / length**2))
            projected = (x1 + t * dx, y1 + t * dy)
            gap = math.dist(point, projected)
            if gap <= limit:
                candidates.append((gap, left, right, t * length, (1 - t) * length, projected))
        paths = {}
        seen = set()
        for gap, left, right, to_left, to_right, projected in sorted(candidates):
            # Parallel sidewalk segments or a junction may share a projection.
            rounded = tuple(map(round, projected))
            if rounded in seen:
                continue
            if len(seen) >= neighbors:
                break
            seen.add(rounded)
            for node, cost in ((left, gap + to_left), (right, gap + to_right)):
                paths[node] = min(cost, paths.get(node, math.inf))
        return [(node, distance, 2) for node, distance in paths.items()]

    def portal_routes(self, geometry):
        if geometry is None:
            return []
        x1, y1, x2, y2 = geometry.bounds
        center = ((x1 + x2) / 2, (y1 + y2) / 2)
        indices = self.entrance_tree.query_ball_point(center, math.hypot(x2-x1, y2-y1) / 2 + 8)
        paths = []
        for index in indices:
            node = self.entrance_ids[index]
            point = self.entrances[node]
            if node not in self.edges and geometry.boundary.distance(Point(point)) <= 8:
                paths.extend(self.snap(point, 16))
        return paths

    def approaches(self, polygon, maximum_gap=20):
        paths = [(node, gap, int(estimated)) for node, gap, estimated
                 in access_routes(self, polygon, PropertyNetwork)]
        if paths:
            return paths
        return self.near_boundary(polygon, maximum_gap)

    def near_boundary(self, polygon, maximum_gap, *, footways_only=True):
        xmin, ymin, xmax, ymax = polygon.bounds
        center = ((xmin + xmax) / 2, (ymin + ymax) / 2)
        radius = math.hypot(xmax - xmin, ymax - ymin) / 2 + maximum_gap
        paths = []
        for index in self.road_tree.query_ball_point(center, radius):
            node = self.road_ids[index]
            if node in self.denied_nodes or (footways_only and node not in self.pedestrian_nodes):
                continue
            point = Point(self.coords[node])
            if polygon.contains(point):
                continue
            distance = polygon.boundary.distance(point)
            if distance <= maximum_gap:
                paths.append((node, distance, 2))
        return paths

    def distances(self, sources, limit):
        heap = []
        tentative = {}
        routes = {}

        def offer(node, route):
            if route[0] <= limit and node not in self.denied_nodes and (
                    node not in tentative or route < tentative[node]):
                tentative[node] = route
                heappush(heap, (*route, node))

        for node, meters, quality, name in sources:
            offer(node, (meters, quality, name))
        while heap:
            meters, quality, name, node = heappop(heap)
            route = meters, quality, name
            if tentative.get(node) != route:
                continue
            routes[node] = route
            for other, cost in self.edges[node]:
                offer(other, (meters + cost, quality, name))
        return routes


def station_destinations(roads, workbook_path, limit=STATION_LIMIT):
    book = load_workbook(workbook_path, read_only=True, data_only=True)
    def station_name(name):
        return '서울역' if name in {'서울', '서울역'} else re.split(r'\(', name, maxsplit=1)[0].strip().removesuffix('역')

    stations = {(point, station_name(name)) for point, name in roads.stations.values()
                if '임시승강장' not in name}
    try:
        for row in list(book.active.values)[1:]:
            code, name, _, line, *_, latitude, longitude, operator, address, phone, date = row
            if not (name and line and latitude and longitude and roads.in_bounds(float(longitude), float(latitude))):
                continue
            if line in METRO_LINES or re.search(r'(?:[1-9]호선|경량도시철도|수도권광역급행|GTX)', line):
                if str(code) in {'X104', 'X107'} or '임시승강장' in name:
                    continue
                stations.add((xy(latitude, longitude), station_name(name)))
    finally:
        book.close()
    stations = sorted(stations)
    tree = cKDTree([point for point, _ in stations])
    sources = []
    # Separate same-name stations by location when checking whether a mapped exit exists.
    served = defaultdict(list)
    linked_stations = {}
    for members in roads.station_groups.values():
        names = {station_name(roads.stations[node][1]) for node in members if node in roads.stations}
        if len(names) == 1:
            for node in members:
                if node in roads.exits:
                    linked_stations[node] = next(iter(names))
    for node, point in roads.exits.items():
        if node in roads.denied_nodes:
            continue
        distances, indices = tree.query(point, k=min(10, len(stations)))
        candidates = [(d, stations[i][1], stations[i][0]) for d, i in
                      zip(np.atleast_1d(distances), np.atleast_1d(indices))]
        raw_name, raw_ref = roads.exit_info.get(node, ('', ''))
        named_exit = re.match(r'^(.+?)\s*(\d+(?:-\d+)?)번\s*출(?:입)?구', raw_name)
        known_name = station_name(named_exit[1]) if named_exit else linked_stations.get(node)
        nearest, name, center = candidates[0]
        different = next((d for d, candidate, _ in candidates if candidate != name), math.inf)
        if known_name:
            match = next((row for row in candidates if row[1] == known_name), None)
            if match:
                nearest, name, center = match
        if nearest > 450 or (different - nearest < 65 and name != known_name):
            continue
        paths = [(node, 0, 0)] if node in roads.edges else roads.snap(point, 27)
        if paths:
            number = named_exit[2] if named_exit else raw_ref
            label = f'{name} {number}번 출구' if re.fullmatch(r'\d+(?:-\d+)?', number) else name
            sources.extend((*path, label) for path in paths)
            served[name].append(center)
    for point, name in stations:
        if not any(math.dist(point, center) < 550 for center in served[name]):
            sources.extend((*path, name) for path in roads.snap(point, 65))
    return roads.distances(sources, limit), tree


@contextmanager
def zipped_csv(path):
    with zipfile.ZipFile(path) as bundle:
        filename, = [member for member in bundle.namelist() if member.endswith('.csv')]
        with io.TextIOWrapper(bundle.open(filename), encoding='utf-8-sig') as content:
            yield csv.DictReader(content)


def primary_schools(path):
    schools = []
    with zipped_csv(path) as rows:
        west, south, east, north = BOUNDS
        for row in rows:
            if row['학교급구분'] != '초등학교' or row['운영상태'] != '운영' or row['설립형태'] == '사립':
                continue
            try:
                latitude, longitude = float(row['위도']), float(row['경도'])
            except ValueError:
                continue
            if west <= longitude <= east and south <= latitude <= north:
                schools.append((row['학교명'], xy(latitude, longitude), row['학교ID']))
    return schools, cKDTree([point for _, point, _ in schools])


def school_zone_links(path, schools):
    indices = {code: index for index, (_, _, code) in enumerate(schools)}
    links = defaultdict(set)
    with zipped_csv(path) as rows:
        for row in rows:
            if row['학교급구분'] == '초등학교' and row['학교ID'] in indices:
                links[row['학구ID']].add(indices[row['학교ID']])
    return links


def complex_outline(complex_, roads, point):
    if complex_.get('outline'):
        def ring(points):
            return [xy(lat, lon) for lat, lon in points]

        return unary_union([make_valid(Polygon(ring(rings[0]), [ring(part) for part in rings[1:]]))
                            for rings in complex_['outline'] if rings])
    candidates = [p for p in roads.apartments[complex_key(complex_['name'])].values() if p.distance(point) <= 55]
    if candidates:
        largest = max(candidates, key=lambda p: p.area)
        if all(largest.intersection(other).area >= 0.8 * other.area for other in candidates):
            return largest
    if roads.apartment_tree is not None:
        matches = roads.apartment_tree.query(point, predicate='covered_by')
        if len(matches) == 1:
            return roads.apartment_tree.geometries[matches[0]]
    return None


def best_walk(origins, destinations):
    walks = [(meters + gap, max(quality, origin_kind), name)
             for node, gap, origin_kind in origins if node in destinations
             for meters, quality, name in (destinations[node],) if meters + gap >= 1]
    if walks:
        meters, quality, name = min(walks)
        return [round(meters), name, quality]
    return None


def assigned_schools(point, footprint, zones, labels, links, school_tree):
    area = footprint if footprint is not None and footprint.area > 0 else point
    found = set()
    for index in zones.query(area, predicate='intersects'):
        zone = zones.geometries[index]
        if footprint is not None and not zone.covers(point) and zone.intersection(area).area < area.area * 0.03:
            continue
        label, code = labels[index]
        if "일방" not in label:
            found.update(links[code])
    if found:
        return sorted(found), True
    # Local school proximity is evidence of access only when official assignment remains unresolved.
    _, nearest = school_tree.query((point.x, point.y), k=4)
    return list(nearest), False


def build(directory, graph, school_list, zones_path, links_path, rail):
    station_routes, station_tree = station_destinations(graph, rail)
    print(f'Rail network: {len(station_tree.data)} station records and {len(station_routes)} reached nodes', flush=True)
    schools, school_tree = primary_schools(school_list)
    zones, zone_names = school_zones(zones_path, bounds=BOUNDS, include_shared=True, include_codes=True)
    links = school_zone_links(links_path, schools)
    campus_aliases = defaultdict(list)
    for name, areas in graph.school_areas.items():
        campus_aliases[school_alias(name)].extend(areas)

    @lru_cache(maxsize=30)
    def school_route(index):
        name, coords, _ = schools[index]
        point = Point(coords)
        campuses = [p for p in campus_aliases[school_alias(name)] if p.distance(point) <= 180]
        campus = min(campuses, key=lambda p: (p.distance(point), -p.area), default=None)
        paths = graph.approaches(campus) if campus is not None else []
        paths.extend(graph.portal_routes(campus))
        for node, gate in graph.named_school_gates[school_alias(name)].items():
            if math.dist(gate, coords) > 220 or (campus is not None and campus.distance(Point(gate)) > 25):
                continue
            paths.extend([(node, 0, 0)] if node in graph.edges else graph.snap(gate, 22))
        if not paths and campus is not None:
            paths = graph.near_boundary(campus, 30, footways_only=False)
        return graph.distances([(*path, name) for path in (paths or graph.snap(coords, 90, neighbors=4))], SCHOOL_LIMIT)

    results = {}
    summary = Counter(total=len(directory))
    for complex_ in directory:
        coords = xy(*complex_['coordinates'])
        point = Point(coords)
        polygon = complex_outline(complex_, graph, point)
        summary['boundaries'] += polygon is not None
        routes = graph.approaches(polygon) if polygon is not None else []
        routes.extend(graph.portal_routes(polygon))
        for entrance in complex_.get('routeEntrances', []):
            routes.extend(graph.snap(xy(*entrance), 20))
        fallback = (graph.near_boundary(polygon, 35, footways_only=False) if polygon is not None else [])
        origins = routes or fallback or graph.snap(coords, 85, neighbors=4)
        station = best_walk(origins, station_routes) or best_walk(fallback, station_routes)
        eligible, assigned = assigned_schools(point, polygon, zones, zone_names, links, school_tree)
        school_walks = []
        for index in eligible:
            destinations = school_route(index)
            walk = best_walk(origins, destinations) or best_walk(fallback, destinations)
            if walk is not None:
                school_walks.append(walk)
        school = min(school_walks, default=None)
        item = {}
        if station is not None:
            item['station'] = dict(zip(('meters', 'name', 'quality'), station))
        if school is not None:
            item['school'] = dict(zip(('meters', 'name', 'quality', 'assigned'), (*school, assigned)))
        if item:
            results[complex_['id']] = item
        summary['station'] += station is not None
        summary['numberedStationExits'] += station is not None and '번 출구' in station[1]
        summary['school'] += school is not None
        summary['schoolAssigned'] += school is not None and assigned
        if len(eligible) > 1 and assigned:
            summary['multipleSchools'] += 1
        if station is None:
            nearest, _ = station_tree.query(coords)
            if polygon is not None:
                a, b, c, d = polygon.bounds
                nearest -= max(point.distance(Point(x, y)) for x in (a, c) for y in (b, d))
            if polygon is not None and nearest > 1700:
                results.setdefault(complex_['id'], {})['stationMin'] = int(nearest - 450)
                summary['stationBound'] += 1
    return results, summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('directory', 'schools', 'zones', 'links', 'rail', 'output', 'as-of'):
        parser.add_argument('--' + name, required=True)
    parser.add_argument('pbf', nargs='+')
    args = parser.parse_args()
    directory = json.loads(Path(args.directory).read_text())['directory']
    graph = RegionalNetwork({complex_key(row['name']) for row in directory})
    filter_keys = osmium.filter.KeyFilter(
        'highway', 'entrance', 'barrier', 'locked', 'foot', 'access', 'railway',
        'public_transport', 'addr:street', 'name', 'name:ko', 'amenity', 'landuse', 'residential',
    )
    for pbf in args.pbf:
        print('Reading', pbf, flush=True)
        graph.apply_file(pbf, locations=True, idx='flex_mem', filters=[filter_keys])
    graph.prepare_roads()
    results, summary = build(directory, graph, args.schools, args.zones, args.links, args.rail)
    print(dict(summary), flush=True)
    metadata = json.dumps({'updatedOn': args.as_of, 'audit': dict(summary)}, ensure_ascii=False)
    rows = [f'    "{identifier}": {json.dumps(row, ensure_ascii=False, separators=(",", ":"))}'
            for identifier, row in sorted(results.items())]
    Path(args.output).write_text(metadata[:-1] + ', "complexes": {\n' + ',\n'.join(rows) + '\n}}\n')


if __name__ == '__main__':
    main()
