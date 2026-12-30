"""Offline integrity check of the reviewed distance snapshot (pyproj + Shapely)."""
import json
import math
from collections import Counter
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree

BASE = Path(__file__).resolve().parents[1] / 'src/housing/central'
ACCESS = BASE / 'access'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def projected(crs):
    project = Transformer.from_crs(4326, crs, always_xy=True).transform

    def point(coord):
        return Point(project(*reversed(coord)))

    def ring(coords):
        return [project(*reversed(c)) for c in coords]

    def polygon(coords, holes=()):
        geometry = Polygon(ring(coords), [ring(hole) for hole in holes])
        if not geometry.is_valid or geometry.area <= 100:
            raise ValueError('Invalid outline')
        return geometry

    return point, polygon


def check(condition, identifier):
    if not condition:
        raise ValueError(identifier)


def main():
    sites = {**read(BASE / 'sites.odbl.json'), **read(BASE / 'coastal/sites.odbl.json'),
             **read(ACCESS / 'additional.odbl.json')}
    stock = {i: row for folder in [BASE, BASE / 'coastal'] for file in folder.glob('[0-9]*.json')
             for i, row in read(file).items()}
    rows = read(ACCESS / 'rows.json')
    schools = read(ACCESS / 'schools.json')
    campus = read(ACCESS / 'campuses.odbl.json')
    stations = read(ACCESS / 'stops.odbl.json')
    zones = read(ACCESS / 'zones.json')
    checks = read(ACCESS / 'checks.json')
    school_point, school_site = projected(5186)
    stop_point, station_site = projected(5179)
    geometries = {i: station_site(sites[i][2]) for i in checks}
    spatial = STRtree(list(geometries.values()))
    check(set(rows) == set(stock) and len(rows) == 2488, 'catalog coverage')
    for key, poly in geometries.items():
        check(poly.covers(stop_point(stock[key]['coordinates'])) and checks[key][2] == stock[key]['blocks'], key)
        for j in spatial.query(poly, predicate='intersects'):
            other = spatial.geometries[j]
            check(poly is other or poly.intersection(other).area < .01, key)
    counts = Counter()
    for key, (zone_ids, options, trip, reference) in rows.items():
        coord = stock[key]['coordinates']
        check(reference == (sites[key][0] if key in checks else None), key)
        check({o[0] for o in options} == {k for z in zone_ids for k in zones[z]}, key)
        check(len({o[2] for o in options}) == 1, key)
        for sid, distance, method, *route in options:
            _, loc, ref = schools[sid]
            origin = school_point(coord) if method.startswith('center-') else school_site(sites[key][2])
            dest = school_point(loc) if method.endswith('point') else school_site(*campus[sid][1:])
            direct = origin.distance(dest)
            check(distance > 0 and (method.endswith('point') or ref), key)
            if method == 'walk':
                check(len(route) == 3 and direct - 2 <= distance <= min(2500, max(direct + 402, direct * 2.51)), key)
            elif method == 'gate':
                check(len(route) == 2 and direct - 2 <= distance, key)
            else:
                check(math.isclose(direct, distance, abs_tol=.001), (key, sid, distance, direct))
            counts['school '+method] += 1
        stop, distance, method, *route = trip
        origin = stop_point(coord) if method == 'center' else geometries[key]
        direct = origin.distance(stop_point(stations[stop][1]))
        check(distance > 0, key)
        if method == 'walk':
            check(len(route) == 2 and direct - 1 <= distance <= min(5000, max(direct + 400, direct * 2.5)), key)
        else:
            check(math.isclose(direct, distance, abs_tol=.001), (key, stop, distance, direct))
        counts['transport '+method] += 1
    print(dict(counts))


if __name__ == '__main__':
    main()
