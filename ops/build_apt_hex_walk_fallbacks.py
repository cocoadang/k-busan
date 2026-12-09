"""Rebuild Apt walking paths and geometric fallbacks from published outlines and OSM."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import gzip
import json
import math
from pathlib import Path
import re

import osmium
from pyproj import Transformer
from shapely import from_wkb, make_valid
from shapely.geometry import Point, Polygon
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from apt_building_walks import PropertyNetwork
from apt_complex_walks import access_routes
from build_apt_shortest_walks import RegionalNetwork, best_walk, school_alias, xy

EPSG5186 = Transformer.from_crs(5179, 5186, always_xy=True).transform
KEEP_AXES = ('tiles', 'extra', 'precision', 'renumbered', 'officialCoordinates')


def read_outlines(root, directory):
    rows = {row['id']: [row['id'], row['name'], row['coordinates'], None, row.get('outline')] for row in directory}
    index = json.loads((root / 'index.json').read_text())
    packs = {}
    for layer in KEEP_AXES:
        for pack, start, length in index.get(layer, {}).values():
            if pack not in packs:
                packs[pack] = (root / f'{pack}.pack').read_bytes()
            for item in json.loads(gzip.decompress(packs[pack][start:start + length])):
                source_id = item[0]
                if source_id in index.get('withdrawn', []):
                    continue
                canonical = index.get('aliases', {}).get(source_id, source_id)
                if canonical != source_id and rows.get(canonical, [None] * 5)[4] and canonical not in index.get('aliasPoints', {}):
                    continue
                rows[canonical] = [canonical, *item[1:]]
    for identifier, parcel in index.get('correctedParcels', {}).items():
        if parcel[1] is None:
            rows.pop(identifier, None)
    return rows


class Network(RegionalNetwork):
    def __init__(self, campus_refs):
        super().__init__(set())
        self.campus_refs = campus_refs
        self.campuses = {}

    def area(self, area):
        ref = ('way' if area.from_way() else 'relation', area.orig_id())
        if ref in self.campus_refs and area.tags.get('amenity') == 'school':
            try:
                from build_apt_terrain import LOCAL
                self.campuses[ref] = make_valid(transform(LOCAL.transform,
                    from_wkb(bytes.fromhex(self.geometry.create_multipolygon(area)))))
            except (RuntimeError, ValueError):
                return


def shape(outline):
    return unary_union([make_valid(Polygon([xy(*p) for p in outer],
                     [[xy(*p) for p in ring] for ring in holes])) for outer, *holes in outline])


def meters(value):
    return math.ceil(value * 10 - 1e-7) / 10


def path_origins(network, polygon):
    return [(node, gap, int(estimated)) for node, gap, estimated in access_routes(network, polygon, PropertyNetwork)]


def station_inputs(network):
    station_names = {}
    for members in network.station_groups.values():
        names = {network.stations[node][1] for node in members if node in network.stations}
        if len(names) == 1:
            for node in members:
                if node in network.exits:
                    station_names[node] = next(iter(names))
    edges, keys, points, labels = [], [], [], []
    for node, coord in sorted(network.exits.items()):
        if node in network.denied_nodes:
            continue
        raw, ref = network.exit_info[node]
        match = re.fullmatch(r'(.+?)\s*(\d+(?:-\d+)?)번\s*출(?:입)?구', raw.strip())
        name = station_names.get(node)
        if node == 3408217106:  # individually confirmed public OSM Wolgot exit node
            name, ref = '월곶역', '1'
        label = raw if match else f'{name} {ref}번 출구' if name and re.fullmatch(r'[0-9]+(?:-[0-9]+)?', ref) else name or '가장 가까운 철도역 출구'
        keys.append(node)
        points.append(Point(coord))
        labels.append(label)
        if node in network.edges:  # no snap to the station center or across a gap
            edges.append((node, 0, 0, str(node)))
    return network.distances(edges, 5000), STRtree(points), dict(zip(keys, labels)), keys


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    for key in ('outlines', 'directory', 'schools', 'output', 'pbf'):
        ap.add_argument(f'--{key}', required=True, type=Path)
    args = ap.parse_args()
    directory = json.loads(args.directory.read_text())['directory']
    known_schools = json.loads(args.schools.read_text())
    index = json.loads((args.outlines / 'index.json').read_text())
    # Catalog/main aliases are exact verified identity links, not a proximity join.
    for alias, canonical in index.get('aliases', {}).items():
        if alias in known_schools:
            known_schools.setdefault(canonical, known_schools[alias])
    for identifier, (name, _, _, ref, _, _) in json.loads(
            (Path(__file__).resolve().parent.parent / 'src/housing/aptSchoolBoundaryDistances.json').read_text()).items():
        known_schools.setdefault(identifier, {'schoolName': name, 'reference': ref})
    # Catalog supplemental boundaries already require official assignment and exact campus identity.
    school_info = {row_id: (v['schoolName'], tuple(v['reference'].split('/')[-2:]))
                   for row_id, v in known_schools.items()}
    school_info = {k:(name,(kind,int(oid))) for k,(name,(kind,oid)) in school_info.items()
                  if kind in ('way','relation') and oid.isdecimal()}
    network = Network({ref for _,ref in school_info.values()})
    network.apply_file(str(args.pbf), locations=True, idx='flex_mem',
        filters=[osmium.filter.KeyFilter('highway','entrance','barrier','locked','foot','access',
                 'railway','public_transport','name','name:ko','amenity','school')])
    network.prepare_roads()
    railway, exit_tree, labels, keys = station_inputs(network)
    refs = read_outlines(args.outlines, directory)
    print(f'{len(refs)} complexes, {len(keys)} exits, {len(network.campuses)} school outlines', flush=True)

    @lru_cache(maxsize=100)
    def school_route(name, ref):
        campus = network.campuses[ref]
        paths = path_origins(network, campus)
        for node, gate in network.named_school_gates[school_alias(name)].items():
            if node in network.edges and campus.boundary.distance(Point(gate)) <= 20:
                paths.append((node,0,0))
        return network.distances([(*path, name) for path in paths], 2500)

    all_rows, counts = {}, Counter()
    for identifier, _, anchor, _, outline, *_ in refs.values():
        counts['total'] += 1
        if not anchor or not outline:
            counts['no_outline'] += 1
            continue
        polygon = shape(outline)
        if polygon.is_empty or polygon.area <= 0 or polygon.distance(Point(xy(*anchor))) > 150:
            counts['invalid_outline'] += 1
            continue
        origins = path_origins(network, polygon)
        result = {}
        walk = best_walk(origins, railway)
        # Compare the closest mapped exit even when the available graph leads to a much
        # farther exit. Such a detour doesn't validate access to the closest station.
        indices, distances = exit_tree.query_nearest(polygon.boundary, max_distance=5000, return_distance=True)
        near = (keys[min(indices, key=lambda i: keys[i])], meters(float(distances[0]))) if len(indices) else None
        if walk and (not near or int(walk[1]) == near[0] or walk[0] <= max(near[1] * 2.5, near[1] + 400)):
            distance, node, quality = walk
            node = int(node)
            result['station'] = [labels[node], distance, str(node), 'walk', quality]
            counts['station_walk'] += 1
        elif near:
            node, distance = near
            result['station'] = [labels[node], distance, str(node), 'boundary', None]
            counts['station_boundary'] += 1
        if identifier in school_info:
            name, ref = school_info[identifier]
            campus = network.campuses.get(ref)
            if campus is not None and not campus.is_empty:
                route = best_walk(origins, school_route(name, ref))
                # Equal coordinates, overlapping polygons and point-only contact are
                # not sufficient. A real shared boundary segment is required for 10.
                if polygon.touches(campus) and polygon.boundary.intersection(campus.boundary).length > 0:
                    result['school'] = [name, 0, f'{ref[0]}/{ref[1]}', 'boundary-touch', None]
                    counts['school_boundary_touch'] += 1
                elif route:
                    result['school'] = [name, route[0], f'{ref[0]}/{ref[1]}', 'walk', route[2]]
                    counts['school_walk'] += 1
                else:
                    distance = transform(EPSG5186, polygon).distance(transform(EPSG5186, campus))
                    result['school'] = [name, meters(distance), f'{ref[0]}/{ref[1]}', 'boundary', None]
                    counts['school_boundary'] += 1
        if result:
            all_rows[identifier] = result
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({'counts':counts,'rows':all_rows}, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(dict(counts), flush=True)

if __name__ == '__main__':
    main()
