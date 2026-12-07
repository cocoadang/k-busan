#!/usr/bin/env python3
"""Build the Apt metro graph from a current Seoul metropolitan OSM PBF."""
import argparse
import itertools
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import osmium


def km(a, b):
    lat = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(lat))


def station_key(name):
    text = re.sub(r'\([^)]*\)|[\s·ㆍ]', '', name).removesuffix('역')
    return '이수' if text == '총신대입구' else text


class Metro(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes = {}
        self.station_areas = {}
        self.routes = []

    def node(self, node):
        tags = node.tags
        if tags.get('public_transport') != 'stop_position' and tags.get('railway') not in {'station', 'halt', 'stop'}:
            return
        self.nodes[node.id] = (tags.get('name:ko') or tags.get('name'), (node.location.lat, node.location.lon))

    def relation(self, relation):
        tags = relation.tags
        name = tags.get('name:ko') or tags.get('name') or ''
        if tags.get('public_transport') == 'stop_area' and name:
            for member in relation.members:
                if member.type == 'n' and member.role == 'stop':
                    self.station_areas[member.ref] = name
        mode = tags.get('route')
        ref = tags.get('ref') or ''
        net = tags.get('network') or ''
        if tags.get('type') != 'route' or mode not in {'subway', 'light_rail', 'train'}:
            return
        # The currently operating GTX-A topology is a separately verified overlay.
        # Do not inherit planned through-service from OSM relations.
        if 'GTX' in (ref + name).upper():
            return
        if '수도권' not in net and '인천도시철도' not in net:
            return
        if re.search(r'급행|직통|특급|express', name + ' ' + (tags.get('service') or ''), re.I):
            return
        line = ref or name.partition(':')[0].strip()
        if not line:
            return
        if '성수지선' in name or '신정지선' in name:
            line += '-지선'
            if '성수' in name:
                line += '-성수'
        stops = [m.ref for m in relation.members if m.type == 'n' and m.role.split('_')[0] == 'stop']
        if len(stops) >= 2:
            self.routes.append((line, stops))


def create_network(osm, updated_on):
    groups = {}
    mapped_routes = []
    for line, stops in osm.routes:
        ordered = []
        for node in stops:
            name, point = osm.nodes.get(node, (None, None))
            name = name or osm.station_areas.get(node)
            key = (line, station_key(name)) if name and point and re.search('[가-힣]', name) else None
            if key:
                groups.setdefault(key, {})[node] = point
            ordered.append(key)
        mapped_routes.append(ordered)

    keys = sorted(groups)
    index = {key: i for i, key in enumerate(keys)}
    points = [tuple(sum(p[i] for p in groups[key].values()) / len(groups[key]) for i in range(2)) for key in keys]
    edges = set()

    for stops in mapped_routes:
        for a, b in itertools.pairwise(stops):
            if a and b and a != b and km(points[index[a]], points[index[b]]) < 20:
                edges.add((index[a], index[b], 0))
    by_station = defaultdict(list)
    for i, (_, name) in enumerate(keys):
        by_station[name].append(i)
    for candidates in by_station.values():
        for a, b in itertools.combinations(candidates, 2):
            if km(points[a], points[b]) <= 0.8:
                edges.update([(a, b, 1), (b, a, 1)])

    used = {i for a, b, kind in edges if kind == 0 for i in (a, b)}
    if len(used) < 600 or len({keys[i][0] for i in used}) < 15:
        raise ValueError('Insufficient verified stops or lines in the metro snapshot')
    remap = {i: new for new, i in enumerate(sorted(used))}
    return {
        'updatedOn': updated_on,
        'stations': [[round(p[0], 6), round(p[1], 6)] for i, p in enumerate(points) if i in used],
        'edges': [[remap[a], remap[b], kind] for a, b, kind in sorted(edges) if a in used and b in used],
        'lines': sorted({keys[i][0] for i in used}),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--date', required=True, help='OSM snapshot date in YYYY-MM-DD')
    args = parser.parse_args()
    osm = Metro()
    osm.apply_file(str(args.pbf))
    network = create_network(osm, args.date)
    args.output.write_text(json.dumps(network, separators=(',', ':'), ensure_ascii=False), encoding='utf8')
    print(len(network['stations']), 'line stops,', len(network['edges']), 'connections,', network['lines'])


if __name__ == '__main__':
    main()
