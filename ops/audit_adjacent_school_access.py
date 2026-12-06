"""Audit attached elementary schools using mapped pedestrian-only routes."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
from heapq import heappop, heappush
import json
import math
from pathlib import Path

import osmium
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

from build_apt_shortest_walks import RegionalNetwork, complex_key, complex_outline, school_alias, school_key, xy
from build_apt_terrain import LOCAL, WGS84

ADJACENCY_METERS = 25
ROUTE_LIMIT = 350
FOOTWAYS = {'footway', 'pedestrian', 'path', 'steps', 'corridor'}
VEHICLE_WAYS = {
    'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential',
    'living_street', 'service', 'road', 'track', 'busway', 'bus_guideway',
    'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
}
WATCH = {'A10024479', 'A10027920'}


def coordinates(point):
    lon, lat = WGS84.transform(*point)
    return [round(lat, 7), round(lon, 7)]


def level(tags):
    if tags.get('layer'):
        return tags['layer']
    if tags.get('bridge') not in (None, 'no'):
        return '1'
    if tags.get('tunnel') not in (None, 'no'):
        return '-1'
    return '0'


class SchoolNetwork(RegionalNetwork):
    def __init__(self, names):
        super().__init__(names)
        self.foot_segments = defaultdict(set)
        self.vehicle_lines = defaultdict(list)
        self.crossing_nodes = set()

    def node(self, node):
        super().node(node)
        if node.tags.get('highway') == 'crossing':
            self.crossing_nodes.add(node.id)

    def way(self, way):
        super().way(way)
        tags = way.tags
        highway = tags.get('highway')
        if highway not in FOOTWAYS | VEHICLE_WAYS:
            return
        if highway in FOOTWAYS and (
            tags.get('foot') in {'no', 'private', 'use_sidepath'}
            or tags.get('access') in {'no', 'private'} and tags.get('foot') not in {'yes', 'designated'}
            or tags.get('footway') == 'crossing' or tags.get('path') == 'crossing'
            or tags.get('motor_vehicle') in {'yes', 'designated', 'permissive', 'destination'}
            or tags.get('motorcar') in {'yes', 'designated', 'permissive', 'destination'}
            or tags.get('vehicle') in {'yes', 'designated', 'permissive', 'destination'}
        ):
            return
        previous = None
        height = level(tags)
        for node in way.nodes:
            if not node.location.valid() or not self.in_bounds(node.location.lon, node.location.lat):
                previous = None
                continue
            point = self.coords.get(node.ref) or LOCAL.transform(node.location.lon, node.location.lat)
            if previous is not None and previous[1] != point:
                if highway in VEHICLE_WAYS:
                    self.vehicle_lines[height].append(LineString([previous[1], point]))
                else:
                    self.foot_segments[tuple(sorted((previous[0], node.ref)))].add((height, way.id))
            previous = node.ref, point

    def prepare_audit(self):
        self.prepare_roads()
        self.vehicle_trees = {height: STRtree(lines) for height, lines in self.vehicle_lines.items()}
        del self.vehicle_lines

    @lru_cache(maxsize=250_000)
    def safe_way(self, left, right):
        if any(node in self.denied_nodes or node in self.crossing_nodes for node in (left, right)):
            return None
        a, b = self.coords[left], self.coords[right]
        segment = LineString([a, b])
        for height, way_id in sorted(self.foot_segments.get(tuple(sorted((left, right))), ())):
            tree = self.vehicle_trees.get(height)
            if tree is None or tree.query(segment, predicate='intersects').size == 0:
                return way_id
        return None

    def portals(self, footprint):
        points = {}
        for gate in self.gates(footprint):
            if footprint.boundary.distance(Point(self.coords[gate])) <= 3:
                points[gate] = [(0, self.coords[gate], gate)]
        xmin, ymin, xmax, ymax = footprint.bounds
        center = ((xmin + xmax) / 2, (ymin + ymax) / 2)
        radius = math.hypot(xmax - xmin, ymax - ymin) / 2 + 1
        for i in self.road_tree.query_ball_point(center, radius):
            inside = self.road_ids[i]
            a = self.coords[inside]
            if not footprint.covers(Point(a)):
                continue
            for outside, _ in self.edges[inside]:
                b = self.coords[outside]
                if footprint.covers(Point(b)) or self.safe_way(inside, outside) is None:
                    continue
                contact = LineString([a, b]).intersection(footprint.boundary)
                if contact.geom_type == 'Point' and not contact.is_empty:
                    point = (contact.x, contact.y)
                    record = (math.dist(point, b), point, inside)
                    visited = points.setdefault(outside, [])
                    if record not in visited:
                        visited.append(record)
        return points

    def direct_connections(self, apartment, campus, origins, destinations):
        for right, choices in origins.items():
            for _, start, left in choices:
                if left == right:
                    continue
                for _, end, campus_inside in destinations.get(left, ()):
                    if campus_inside != right:
                        continue
                    if (campus.covers(Point(self.coords[left]))
                            or apartment.covers(Point(self.coords[right]))):
                        continue
                    way = self.safe_way(left, right)
                    if way is not None:
                        yield math.dist(start, end), start, end, (left, right), (way,)
        for gate in (origins.keys() & destinations.keys() & self.entrances.keys()):
            point = self.coords[gate]
            if (apartment.boundary.distance(Point(point)) > 3
                    or campus.boundary.distance(Point(point)) > 3):
                continue
            inside_apartment, inside_school = [], []
            for node, _ in self.edges[gate]:
                neighbor = Point(self.coords[node])
                way = self.safe_way(gate, node)
                if way is None:
                    continue
                if apartment.contains(neighbor) and not campus.covers(neighbor):
                    inside_apartment.append(way)
                if campus.contains(neighbor) and not apartment.covers(neighbor):
                    inside_school.append(way)
            if inside_apartment and inside_school:
                yield 0, point, point, (gate,), (inside_apartment[0], inside_school[0])

    def connection(self, apartment, campus, name):
        origins = self.portals(apartment)
        destinations = self.portals(campus)
        for gate, point in self.named_school_gates[school_alias(name)].items():
            if gate in self.edges and campus.boundary.distance(Point(point)) <= 3:
                destinations.setdefault(gate, []).append((0, point, gate))
        best = min(self.direct_connections(apartment, campus, origins, destinations), default=None)
        queue, seen = [], set()
        for node, options in origins.items():
            for distance, point, inside in options:
                approach = self.safe_way(node, inside) if inside != node else None
                heappush(queue, (distance, node, point, (node,), (approach,) if approach else ()))
        while queue:
            distance, node, origin, nodes, ways = heappop(queue)
            if distance > ROUTE_LIMIT or (best and distance > best[0]):
                break
            state = node, origin
            if state in seen or node in self.denied_nodes or node in self.crossing_nodes:
                continue
            seen.add(state)
            for partial, end, inside in destinations.get(node, ()):
                total = distance + partial
                if math.dist(origin, end) < 1 or total > ROUTE_LIMIT or (best and total >= best[0]):
                    continue
                approach = self.safe_way(node, inside) if inside != node else None
                best = total, origin, end, nodes, ways + ((approach,) if approach else ())
            for next_node, length in self.edges[node]:
                way = self.safe_way(node, next_node)
                if way is not None and (next_node, origin) not in seen and distance + length <= ROUTE_LIMIT:
                    heappush(queue, (distance + length, next_node, origin, nodes + (next_node,), ways + (way,)))
        if best is None or not best[4]:
            return None
        meters, start, end, nodes, ways = best
        return {
            **({'meters': round(meters)} if meters >= 1 else {}),
            'crossings': 0, 'adjacent': True,
            'nodes': list(nodes), 'ways': list(dict.fromkeys(ways)),
            'origin': coordinates(start), 'destination': coordinates(end),
        }


def audit(directory, saved, roads):
    campus_labels = defaultdict(list)
    for name, polygons in roads.school_areas.items():
        campus_labels[school_alias(name)].extend(polygons)
    results = {}
    for row in directory:
        ident = row['id']
        school = saved.get(ident, {}).get('school', {})
        name = school.get('name')
        result = {'complex': row['name'], 'school': name}
        results[ident] = result
        point = Point(xy(*row['coordinates']))
        if not school.get('assigned'):
            result['status'] = 'assignment-unverified'
            continue
        result['savedMeters'] = school['meters']
        polygon = complex_outline(row, roads, point)
        campuses = roads.school_areas.get(school_key(name)) or campus_labels[school_alias(name)]
        if polygon is None or polygon.is_empty or not campuses:
            result['status'] = 'boundary-missing'
            continue
        campus = min(campuses, key=polygon.distance)
        gap = polygon.distance(campus)
        result['gap'] = round(gap, 1)
        if gap > ADJACENCY_METERS:
            result['status'] = 'not-adjacent-in-map'
            continue
        route = roads.connection(polygon, campus, name)
        if route:
            result.update(status='confirmed', route=route)
        else:
            result['status'] = 'route-unverified'
        if ident in WATCH:
            result['apartmentPortals'] = [coordinates(p) for options in roads.portals(polygon).values()
                                           for _, p, _ in options]
            result['schoolPortals'] = [coordinates(p) for options in roads.portals(campus).values()
                                        for _, p, _ in options]
            result['schoolGates'] = {n: coordinates(p) for n, p in
                                     roads.named_school_gates[school_alias(name)].items()}
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('directory', 'walks', 'output', 'pbf'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    directory = json.loads(args.directory.read_text())['directory']
    saved = json.loads(args.walks.read_text())['complexes']
    roads = SchoolNetwork({complex_key(row['name']) for row in directory})
    tags = osmium.filter.KeyFilter(
        'highway', 'entrance', 'barrier', 'locked', 'foot', 'access', 'name', 'name:ko',
        'amenity', 'landuse', 'residential', 'alt_name', 'official_name',
    )
    print(f'Loading mapped network for {len(directory)} operating complexes', flush=True)
    roads.apply_file(str(args.pbf), locations=True, idx='flex_mem', filters=[tags])
    roads.prepare_audit()
    results = audit(directory, saved, roads)
    counts = dict(Counter(row['status'] for row in results.values()))
    args.output.write_text(json.dumps({'counts': counts, 'complexes': results},
                                     ensure_ascii=False, indent=2) + '\n')
    print('AUDIT_COUNTS', json.dumps(counts), flush=True)
    for ident, row in results.items():
        if row['status'] in {'confirmed', 'route-unverified'} or ident in WATCH:
            print('AUDIT_ROW', json.dumps([ident, row], ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
