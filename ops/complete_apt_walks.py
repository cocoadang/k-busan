"""Fill missing Apt walking distances and review short, marked school crossings."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
from heapq import heapify, heappop, heappush
import json
import math
import re
from pathlib import Path

import numpy as np
import osmium
from scipy.spatial import cKDTree
from shapely.geometry import Point
from shapely.ops import nearest_points

from build_apt_shortest_walks import (
    BOUNDS, RegionalNetwork, assigned_schools, best_walk, complex_key, complex_outline,
    primary_schools, school_alias, school_zone_links, school_zones, station_destinations, xy,
)
from build_apt_terrain import WGS84, LOCAL

STATION_LIMIT = 45_000
SCHOOL_LIMIT = 6500
ADJACENT_SCHOOL_LIMIT = 200


def coordinates(point):
    lon, lat = WGS84.transform(*point)
    return [round(lat, 7), round(lon, 7)]


class CompletionNetwork(RegionalNetwork):
    def __init__(self, names):
        super().__init__(names)
        self.crossing_nodes = set()
        self.crossing_edges = set()
        self.road_crossings = defaultdict(set)

    def node(self, node):
        super().node(node)
        if node.tags.get('highway') == 'crossing' and node.location.valid() and self.in_bounds(
                node.location.lon, node.location.lat):
            if node.tags.get('crossing') not in {'no', 'informal'}:
                self.crossing_nodes.add(node.id)

    def way(self, way):
        super().way(way)
        tags = way.tags
        highway = tags.get('highway')
        if highway in {'primary', 'primary_link', 'trunk', 'trunk_link'} and (
            tags.get('foot') in {'yes', 'designated', 'permissive'}
            or tags.get('sidewalk') in {'yes', 'left', 'right', 'both'}
        ) and tags.get('motorroad') != 'yes' and tags.get('foot') not in {'no', 'private', 'use_sidepath'}:
            if tags.get('access') not in {'no', 'private'} or tags.get('foot') in {'yes', 'designated', 'permissive'}:
                previous = None
                for node in way.nodes:
                    if not node.location.valid() or not self.in_bounds(node.location.lon, node.location.lat):
                        previous = None
                        continue
                    ident = node.ref
                    if ident not in self.coords:
                        self.coords[ident] = LOCAL.transform(node.location.lon, node.location.lat)
                    if previous is not None and previous != ident:
                        length = math.dist(self.coords[ident], self.coords[previous])
                        if length:
                            self.edges[previous].append((ident, length))
                            self.edges[ident].append((previous, length))
                    previous = ident
        if tags.get('footway') == 'crossing' or tags.get('path') == 'crossing':
            nodes = list(way.nodes)
            for left, right in zip(nodes, nodes[1:]):
                if left.ref in self.coords and right.ref in self.coords:
                    self.crossing_edges.add(frozenset((left.ref, right.ref)))
        if highway in {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'trunk'}:
            name = tags.get('name') or tags.get('ref') or str(way.id)
            for node in way.nodes:
                if node.ref in self.crossing_nodes and tags.get('bridge') != 'yes' and tags.get('tunnel') != 'yes':
                    self.road_crossings[node.ref].add(name)

    def prepare_roads(self):
        super().prepare_roads()
        # Prefer a usable street or sidewalk to short, disconnected mapped footpaths.
        self.street_ids = [n for n in self.road_ids if n not in self.denied_nodes and any(
            frozenset((n, other)) not in self.pedestrian_edges for other, _ in self.edges[n])]
        self.street_tree = cKDTree([self.coords[n] for n in self.street_ids])

    def broader_snap(self, point, limit, reached=None):
        result = []
        # The distance of each added connector is retained in the route total.
        for ids, tree in ((self.road_ids, self.road_tree), (self.street_ids, self.street_tree)):
            distances, indices = tree.query(point, k=30, distance_upper_bound=limit)
            for distance, index in zip(distances, indices):
                if math.isfinite(distance):
                    node = ids[index]
                    if node not in self.denied_nodes and (reached is None or node in reached):
                        result.append((node, float(distance), 3))
        return result

    def route_with_one_road(self, origins, goals):
        """Require an explicit pedestrian path and exactly one marked road axis."""
        goals = set(goals)
        pending = [(0.0, node, 0, False) for node in origins if node not in self.crossing_nodes]
        heapify(pending)
        visited = set()
        while pending:
            meters, node, crossing, marked = heappop(pending)
            state = (node, crossing, marked)
            if state in visited or meters > ADJACENT_SCHOOL_LIMIT:
                continue
            visited.add(state)
            if node in goals and crossing and marked:
                return round(meters)
            for next_node, length in self.edges[node]:
                edge = frozenset((node, next_node))
                if next_node in self.denied_nodes or edge not in self.pedestrian_edges:
                    continue
                next_crossing = crossing
                if next_node in self.crossing_nodes:
                    if crossing or len(self.road_crossings.get(next_node, ())) != 1:
                        continue
                    next_crossing = next_node
                # A mapped crossing segment must connect directly to the marked road node.
                next_marked = marked or (
                    edge in self.crossing_edges and next_crossing in (node, next_node)
                )
                heappush(pending, (meters + length, next_node, next_crossing, next_marked))
        return None


def school_campus(name, coords, campuses_by_name):
    point = Point(coords)
    campuses = [campus for campus in campuses_by_name[school_alias(name)] if campus.distance(point) <= 180]
    return min(campuses, key=lambda c: (c.distance(point), -c.area), default=None)


def station_distance(roads, point, polygon, routes):
    if polygon is not None:
        paths = roads.approaches(polygon) + roads.portal_routes(polygon)
        paths += roads.near_boundary(polygon, 40, footways_only=False)
        candidate = best_walk(paths, routes)
        if candidate:
            return candidate
        xmin, ymin, xmax, ymax = polygon.bounds
        radius = math.hypot(xmax-xmin, ymax-ymin) / 2 + 85
        for index in roads.street_tree.query_ball_point(((xmin+xmax)/2, (ymin+ymax)/2), radius):
            node = roads.street_ids[index]
            if node in routes:
                gap = polygon.distance(Point(roads.coords[node]))
                if gap <= 65:
                    paths.append((node, gap, 3))
        candidate = best_walk(paths, routes)
        if candidate:
            return candidate
    return best_walk(roads.broader_snap((point.x, point.y), 125, routes), routes)


def public_origin(point, polygon, destination):
    if polygon is None:
        return (point.x, point.y)
    close, _ = nearest_points(polygon.boundary, Point(destination))
    return (close.x, close.y)


def eligible_nodes(roads, polygon):
    if polygon is None:
        return []
    return [node for node in roads.gates(polygon) if node not in roads.denied_nodes]


def walk_record(walk, **extra):
    meters, name, quality = walk
    return {'meters': meters, 'name': name, 'quality': quality, **extra}


def previous_distance(row, index):
    value = re.search(r'(?:보행망|도보)\s+([\d,]+)m', row['grades'][index]['label'])
    return int(value[1].replace(',', '')) if value else math.inf


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('directory', 'schools', 'zones', 'links', 'rail', 'output', 'candidates'):
        parser.add_argument('--' + name, required=True)
    parser.add_argument('pbf')
    args = parser.parse_args()
    directory = json.loads(Path(args.directory).read_text())['directory']
    shortlisted = [row for row in directory if '직선거리' in row['grades'][1]['label']
                   or '직선거리' in row['grades'][5]['label']
                   or previous_distance(row, 5) <= ADJACENT_SCHOOL_LIMIT]
    roads = CompletionNetwork({complex_key(row['name']) for row in shortlisted})
    filter_keys = osmium.filter.KeyFilter('highway', 'entrance', 'barrier', 'locked', 'foot', 'access',
        'railway', 'public_transport', 'addr:street', 'name', 'name:ko', 'amenity', 'landuse', 'residential')
    print('Loading public pedestrian links', flush=True)
    roads.apply_file(args.pbf, locations=True, idx='flex_mem', filters=[filter_keys])
    roads.prepare_roads()
    station_routes, station_tree = station_destinations(roads, args.rail, limit=STATION_LIMIT)
    print(f'Access to operating stations: {len(station_routes)} pedestrian network nodes', flush=True)
    schools, school_tree = primary_schools(args.schools)
    zones, zone_names = school_zones(args.zones, bounds=BOUNDS, include_shared=True, include_codes=True)
    links = school_zone_links(args.links, schools)
    campus_names = defaultdict(list)
    for name, polygons in roads.school_areas.items():
        campus_names[school_alias(name)].extend(polygons)

    @lru_cache(maxsize=35)
    def school_evidence(index, need_walk):
        name, coords, _ = schools[index]
        campus = school_campus(name, coords, campus_names)
        gates = eligible_nodes(roads, campus)
        for node, gate in roads.named_school_gates[school_alias(name)].items():
            if math.dist(gate, coords) <= 200 and node in roads.edges and node not in roads.denied_nodes:
                if campus is None or campus.distance(Point(gate)) <= 20:
                    gates.append(node)
        if not need_walk:
            return campus, gates, None
        sources = []
        if campus is not None:
            sources.extend(roads.approaches(campus))
            sources.extend(roads.portal_routes(campus))
        sources.extend((gate, 0, 0) for gate in gates)
        if not sources:
            sources.extend(roads.broader_snap(coords, 85))
        return campus, gates, roads.distances([(*path, name) for path in sources], SCHOOL_LIMIT)

    updates, pending = {}, {}
    stats = Counter()
    for row in shortlisted:
        uid = row['id']
        point = Point(xy(*row['coordinates']))
        polygon = complex_outline(row, roads, point)
        item, review = {}, {}
        if '직선거리' in row['grades'][1]['label']:
            station = station_distance(roads, point, polygon, station_routes)
            if station:
                item['station'] = walk_record(station)
            else:
                _, index = station_tree.query((point.x, point.y))
                target = station_tree.data[index]
                if math.dist(public_origin(point, polygon, target), target) < 2950:
                    review['station'] = {'origin': coordinates(public_origin(point, polygon, target)),
                                         'destination': coordinates(target), 'label': row['grades'][1]['label']}
        school_missing = '직선거리' in row['grades'][5]['label']
        assigned, verified = assigned_schools(point, polygon, zones, zone_names, links, school_tree)
        school_walks, single_crossings, candidates = [], [], []
        for index in assigned:
            name, coords, _ = schools[index]
            _, gates, destinations = school_evidence(index, school_missing)
            if polygon is not None and gates and verified and polygon.distance(Point(coords)) <= 270:
                crossing = roads.route_with_one_road(eligible_nodes(roads, polygon), gates)
                if crossing:
                    single_crossings.append((crossing, name))
            if not school_missing:
                continue
            walk = station_distance(roads, point, polygon, destinations)
            if walk:
                school_walks.append(walk)
            for target in ([roads.coords[gate] for gate in gates] or [coords]):
                origin = public_origin(point, polygon, target)
                distance = math.dist(origin, target)
                if distance < 2950:
                    candidates.append((distance, name, origin, target))
        if school_walks:
            item['school'] = walk_record(min(school_walks), assigned=verified)
        elif candidates:
            _, name, origin, target = min(candidates)
            review['school'] = {'origin': coordinates(origin), 'destination': coordinates(target),
                                'name': name, 'assigned': verified}
        if single_crossings:
            length, name = min(single_crossings)
            item['school'] = walk_record((length, name, 0), assigned=True, crossings=1)
            stats['oneRoad'] += 1
        if item:
            updates[uid] = item
            stats.update(item.keys())
        if review:
            pending[uid] = review
    print(dict(stats), f'remaining API candidates: {len(pending)}', flush=True)
    Path(args.output).write_text(json.dumps(updates, ensure_ascii=False))
    Path(args.candidates).write_text(json.dumps(pending, ensure_ascii=False))


if __name__ == '__main__':
    main()
