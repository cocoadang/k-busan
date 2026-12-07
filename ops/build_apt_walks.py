"""Join Apt complexes to official school zones and calculate reference OSM walks."""
import argparse
from collections import Counter, defaultdict
from heapq import heappop, heappush
import io
import json
import math
from pathlib import Path
import zipfile

import numpy as np
import osmium
from pyproj import CRS, Transformer
from scipy.spatial import cKDTree
import shapefile
from shapely import from_wkb, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

from apt_building_walks import PropertyNetwork, building_results
from apt_complex_walks import access_routes, complex_polygon, public_outline, shortest_walk
from build_apt_terrain import AREA_BOX, LOCAL, MapEvidence, REGIONS, WGS84, key, matched_polygon

WALKABLE = {"footway", "living_street", "path", "pedestrian", "residential", "service", "steps", "track",
            "tertiary", "tertiary_link", "secondary", "secondary_link", "unclassified"}
DENIED = {"no", "private", "use_sidepath"}
PEDESTRIAN_ENTRANCES = {"yes", "main", "secondary", "entrance", "exit"}
PEDESTRIAN_LINKS = {"footway", "path", "pedestrian", "steps", "living_street"}
OSM_SOURCE = "https://www.openstreetmap.org/copyright"
SCHOOL_SOURCE = "https://www.data.go.kr/data/15159265/fileData.do"
# Public streets verified inside the coarse OSM outline for Mokdong Central I-Park We’ve.
BOUNDARY_STREETS = {"A10024872": {"남부순환로83길", "남부순환로85길", "신월로16길"}}


def school_key(name):
    return key(name.removesuffix("통학구역").strip()).removesuffix("등학교")


class WalkNetwork(osmium.SimpleHandler):
    def __init__(self, boundary_streets=(), bounds=AREA_BOX):
        super().__init__()
        self.boundary_streets = boundary_streets
        self.bounds = bounds
        self.extent = box(*bounds)
        self.street_lines = defaultdict(list)
        self.coords = {}
        self.edges = defaultdict(list)
        self.exits = {}
        self.stations = {}
        self.addresses = defaultdict(list)
        self.entrances = {}
        self.denied_nodes = set()
        self.pedestrian_nodes = set()
        self.pedestrian_edges = set()
        self.school_destination_cache = {}
        self.school_areas = defaultdict(list)
        self.school_routes = {}
        self.geometry = osmium.geom.WKBFactory()

    def in_bounds(self, lon, lat):
        west, south, east, north = self.bounds
        return west <= lon <= east and south <= lat <= north

    def node(self, node):
        if not node.location.valid():
            return
        lon, lat = node.location.lon, node.location.lat
        if not self.in_bounds(lon, lat):
            return
        tags = node.tags
        if tags.get("locked") == "yes" or tags.get("foot") in DENIED or (
                tags.get("access") in DENIED and tags.get("foot") not in {"yes", "designated"}):
            self.denied_nodes.add(node.id)
        if (tags.get("entrance") in PEDESTRIAN_ENTRANCES or tags.get("barrier") in {"gate", "swing_gate", "entrance"}) and (
                node.id not in self.denied_nodes and tags.get("access") not in DENIED
                and tags.get("motor_vehicle") != "yes"):
            self.entrances[node.id] = LOCAL.transform(lon, lat)
        street, number = tags.get("addr:street"), tags.get("addr:housenumber")
        if street and number:
            self.addresses[(key(street), number)].append(LOCAL.transform(lon, lat))
        if tags.get("railway") == "subway_entrance" and tags.get("access") not in DENIED:
            self.exits[node.id] = LOCAL.transform(lon, lat)
        if (tags.get("railway") in {"station", "halt"} or tags.get("public_transport") == "station") and (
                tags.get("station") in {"subway", "light_rail"} or tags.get("subway") == "yes"):
            name = tags.get("name:ko") or tags.get("name")
            if name:
                self.stations[node.id] = (LOCAL.transform(lon, lat), name)

    def area(self, area):
        if area.tags.get("amenity") != "school":
            return
        name = area.tags.get("name:ko") or area.tags.get("name")
        if name:
            try:
                geometry = from_wkb(bytes.fromhex(self.geometry.create_multipolygon(area)))
            except (RuntimeError, ValueError):
                return
            if geometry.intersects(self.extent):
                self.school_areas[school_key(name)].append(make_valid(transform(LOCAL.transform, geometry)))

    def way(self, way):
        tags = way.tags
        if tags.get("highway") not in WALKABLE or tags.get("foot") in DENIED:
            return
        if tags.get("access") in DENIED and tags.get("foot") not in {"yes", "designated", "permissive"}:
            return
        street = tags.get("name")
        if street in self.boundary_streets and tags.get("highway") == "residential":
            points = [LOCAL.transform(node.location.lon, node.location.lat) for node in way.nodes if node.location.valid()]
            if len(points) > 1:
                self.street_lines[street].append(LineString(points))
        previous = None
        pedestrian = tags.get("highway") in PEDESTRIAN_LINKS or tags.get("foot") in {"yes", "designated"}
        for node in way.nodes:
            if not node.location.valid():
                previous = None
                continue
            lon, lat = node.location.lon, node.location.lat
            if not self.in_bounds(lon, lat):
                previous = None
                continue
            ident = node.ref
            if pedestrian:
                self.pedestrian_nodes.add(ident)
            coords = self.coords.get(ident)
            if coords is None:
                coords = self.coords[ident] = LOCAL.transform(lon, lat)
            if previous is not None and previous != ident:
                distance = math.dist(coords, self.coords[previous])
                if distance:
                    self.edges[previous].append((ident, distance))
                    self.edges[ident].append((previous, distance))
                    if pedestrian:
                        self.pedestrian_edges.add(frozenset((previous, ident)))
            previous = ident

    def prepare(self):
        self.road_ids = list(self.edges)
        self.road_tree = cKDTree([self.coords[ref] for ref in self.road_ids])
        self.gate_ids = sorted((self.entrances.keys() & self.edges.keys()) - self.denied_nodes)
        self.gate_tree = (cKDTree([self.entrances[ref] for ref in self.gate_ids])
                          if self.gate_ids else None)
        stations = list(self.stations.values())
        station_tree = cKDTree([coord for coord, _ in stations])
        queue = []
        self.routes = {}
        for exit_node, coords in self.exits.items():
            distances, nearby = station_tree.query(coords, k=min(len(stations), 5))
            candidates = [(d, stations[i][1]) for d, i in zip(np.atleast_1d(distances), np.atleast_1d(nearby))]
            nearest, name = candidates[0]
            different = next((d for d, n in candidates if n != name), math.inf)
            if nearest > 380 or different - nearest < 100:
                continue
            if exit_node in self.denied_nodes:
                continue
            if exit_node in self.edges:
                heappush(queue, (0, exit_node, name, False))
            else:
                snap, index = self.road_tree.query(coords)
                if snap <= 25 and self.road_ids[index] not in self.denied_nodes:
                    heappush(queue, (snap, self.road_ids[index], name, True))
        self.station_destinations = {}
        while queue:
            distance, node, station, estimated = heappop(queue)
            if node in self.routes or node in self.denied_nodes or distance > 2600:
                continue
            self.routes[node] = distance, station
            self.station_destinations[node] = (distance, station, estimated)
            for neighbor, length in self.edges[node]:
                if neighbor not in self.routes and distance + length <= 2600:
                    heappush(queue, (distance + length, neighbor, station, estimated))


    def gates(self, polygon):
        if polygon is None or self.gate_tree is None:
            return []
        min_x, min_y, max_x, max_y = polygon.bounds
        center = ((min_x + max_x) / 2, (min_y + max_y) / 2)
        radius = math.hypot(max_x - min_x, max_y - min_y) / 2 + 12
        candidates = [self.gate_ids[index] for index in self.gate_tree.query_ball_point(center, radius)]
        return sorted(ref for ref in candidates if polygon.boundary.distance(Point(self.entrances[ref])) <= 12)

    def gate_points(self, gates):
        points = []
        for gate in gates:
            longitude, latitude = WGS84.transform(*self.entrances[gate])
            points.append([round(latitude, 7), round(longitude, 7)])
        return points

    def school_route(self, name, origins):
        if not origins:
            return None
        normalized = school_key(name)
        if normalized not in self.school_routes:
            campuses = self.school_areas.get(normalized, [])
            gates = set(self.gates(campuses[0])) if len(campuses) == 1 else set()
            distances = {}
            queue = [(0, gate) for gate in sorted(gates)]
            while queue:
                meters, node = heappop(queue)
                if node in distances or meters > 3000:
                    continue
                distances[node] = meters
                for neighbor, length in self.edges[node]:
                    if neighbor not in distances and meters + length <= 3000:
                        heappush(queue, (meters + length, neighbor))
            self.school_routes[normalized] = distances
        distances = self.school_routes[normalized]
        result = min((distances[gate] for gate in origins if gate in distances), default=None)
        return round(result) if result is not None and result > 0 else None

    def school_destinations(self, name):
        normalized = school_key(name)
        if normalized not in self.school_destination_cache:
            campuses = self.school_areas.get(normalized, [])
            campus = max(campuses, key=lambda geometry: geometry.area, default=None)
            access = (access_routes(self, campus, PropertyNetwork) if campus is not None
                      and all(other.intersection(campus).area >= 0.8 * other.area for other in campuses) else [])
            queue = [(connector, node, estimated) for node, connector, estimated in access]
            queue.sort()
            result = {}
            while queue:
                meters, node, uncertain = heappop(queue)
                if node in result or node in self.denied_nodes or meters > 3000:
                    continue
                result[node] = (meters, name, uncertain)
                for neighbor, length in self.edges[node]:
                    if neighbor not in result and meters + length <= 3000:
                        heappush(queue, (meters + length, neighbor, uncertain))
            self.school_destination_cache[normalized] = result
        return self.school_destination_cache[normalized]

    def route(self, point, gates):
        gate_routes = [self.routes[gate] for gate in gates if gate in self.routes]
        if gate_routes:
            meters, name = min(gate_routes)
            return {"name": name, "meters": round(meters), "from": "등록된 단지 보행 출입구",
                    "source": OSM_SOURCE, "method": "osm_entrances"}
        snap, index = self.road_tree.query((point.x, point.y))
        if snap > 45:
            return None
        route = self.routes.get(self.road_ids[index])
        if route is None:
            return None
        meters, name = route
        return {"name": name, "meters": round(meters + snap), "from": "공개 지도 단지 기준점",
                "source": OSM_SOURCE, "method": "osm_network"}


def school_zones(path, bounds=AREA_BOX, include_shared=False, include_codes=False):
    with zipfile.ZipFile(path) as bundle:
        filename, = [name for name in bundle.namelist() if name.endswith(".shp")]
        basename = filename[:-4]
        member = lambda extension: bundle.read(basename + extension)
        coord = Transformer.from_crs(CRS.from_wkt(member(".prj").decode()), "EPSG:5179", always_xy=True)
        reader = shapefile.Reader(shp=io.BytesIO(member(".shp")), shx=io.BytesIO(member(".shx")),
                                  dbf=io.BytesIO(member(".dbf")), encoding=member(".cpg").decode().strip())
        labels = []
        polys = []
        extent = transform(LOCAL.transform, box(*bounds))
        for row in reader.iterShapeRecords():
            data = row.record.as_dict()
            if data["SD_CD"] not in ({"11", "28", "41"} if include_shared else {"11", "41"}):
                continue
            kind = data["HAKGUDO_GB"]
            if kind != "0" and not (include_shared and (include_codes or data["HAKGUDO_NM"].endswith("공동통학구역"))):
                continue
            polygon = make_valid(transform(coord.transform, shape(row.shape.__geo_interface__)))
            if polygon.intersects(extent):
                label = data["HAKGUDO_NM"].removesuffix("통학구역").strip()
                labels.append((label, data["HAKGUDO_ID"]) if include_codes else ((label, kind == "1") if include_shared else label))
                polys.append(polygon)
    return STRtree(polys), labels


def school_for(point, footprint, zones, labels):
    area = footprint if footprint is not None else point.buffer(20)
    ids = zones.query(area, predicate="intersects")
    coverage = defaultdict(float)
    for i in ids:
        coverage[labels[i]] += zones.geometries[i].intersection(area).area / area.area
    if len(coverage) != 1 or max(coverage.values(), default=0) < 0.98:
        return None
    return {"name": next(iter(coverage)), "source": SCHOOL_SOURCE}


def address_point(row, geo, network):
    last = row[8].split()
    if len(last) < 2 or not last[-1].replace("-", "").isdigit():
        return None
    candidates = network.addresses[(key(last[-2]), last[-1])]
    boundaries = geo.districts[key(row[3].split()[-1])]
    points = [Point(xy) for xy in candidates if any(b.covers(Point(xy)) for b in boundaries)]
    if points and all(points[0].distance(point) <= 20 for point in points):
        return points[0]
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("osm", type=Path)
    parser.add_argument("schools", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--complex-routes", action="store_true", help="Calculate one route per destination from grouped complex boundaries")
    parser.add_argument("--outlines-only", action="store_true", help="Write grouped boundaries for review without routing")
    parser.add_argument("--use-outlines", type=Path, help="Use the previously reviewed grouped boundaries")
    args = parser.parse_args()
    if args.use_outlines and (not args.complex_routes or args.outlines_only):
        parser.error('--use-outlines requires --complex-routes without --outlines-only')
    if args.outlines_only and not args.complex_routes:
        parser.error('--outlines-only requires --complex-routes')
    rows = [row for row in json.loads(args.catalog.read_text(encoding="utf-8"))["complexes"] if row[1] in REGIONS]
    reviewed = None
    if args.use_outlines:
        reviewed = json.loads(args.use_outlines.read_text(encoding="utf-8"))
        if not reviewed or set(reviewed) - {row[0] for row in rows}:
            parser.error('reviewed boundaries must refer to the selected directory')
    geo = MapEvidence({key(r[5]) for r in rows}, {key(r[3].split()[-1]) for r in rows}, collect_residential=not args.complex_routes,
                      minimum_complex_area=1000 if args.complex_routes else 5000)
    if reviewed is None:
        geo.apply_file(str(args.osm), locations=True)
    boundary_streets = set().union(*BOUNDARY_STREETS.values()) if args.complex_routes and reviewed is None else ()
    roads = WalkNetwork(boundary_streets)
    roads.apply_file(str(args.osm), locations=True)
    if not args.outlines_only:
        roads.prepare()
        zones, labels = school_zones(args.schools)
    names = Counter((key(row[3].split()[-1]), key(row[5])) for row in rows)
    residential = STRtree([entry[2] for entry in geo.residential_buildings])
    result = {}
    counts = Counter()
    for row in rows:
        if args.complex_routes:
            if reviewed is None:
                district_name = (key(row[3].split()[-1]), key(row[5]))
                polygon = complex_polygon(row, geo, unique_name=names[district_name] == 1,
                                          address=address_point(row, geo, roads))
                streets = BOUNDARY_STREETS.get(row[0], ())
                if polygon is not None and streets and all(roads.street_lines[name] for name in streets):
                    road_area = unary_union([line for name in sorted(streets) for line in roads.street_lines[name]]).buffer(4)
                    polygon = polygon.difference(road_area)
                outline = public_outline(polygon) if polygon is not None else []
            else:
                outline = reviewed.get(row[0], {}).get("outline", [])
                parts = [[list(LOCAL.itransform((lng, lat) for lat, lng in ring)) for ring in part] for part in outline]
                polygon = unary_union([make_valid(Polygon(rings[0], rings[1:])) for rings in parts]) if parts else None
            if not outline:
                counts["boundary_unmatched"] += 1
                continue
            item = {"outline": outline}
            counts["boundary"] += 1
            if len(outline) > 1:
                counts["multi_polygon"] += 1
            if args.outlines_only:
                result[row[0]] = item
                continue
            accesses = access_routes(roads, polygon, PropertyNetwork)
            station = shortest_walk(accesses, roads.station_destinations, 2650)
            if station:
                item["station"] = {**station, "from": "단지 경계 보행 출입구", "source": OSM_SOURCE}
                counts["station"] += 1
            school = school_for(polygon.representative_point(), polygon, zones, labels)
            if school:
                item["school"] = school
                school_walk = shortest_walk(accesses, roads.school_destinations(school["name"]), 3000)
                if school_walk:
                    item["school"] = {**school, **school_walk}
                    counts["school"] += 1
            result[row[0]] = item
            continue
        polygon = matched_polygon(row, geo)
        point = polygon.representative_point() if polygon is not None else address_point(row, geo, roads)
        if point is None:
            continue
        counts["matched:" + row[1]] += 1
        gates = roads.gates(polygon)
        station = roads.route(point, gates)
        school = school_for(point, polygon, zones, labels)
        item = {}
        if gates:
            item["routeEntrances"] = roads.gate_points(gates)
            counts["complexes_with_gates:" + row[1]] += 1
            if len(gates) > 1:
                counts["complexes_with_multiple_gates:" + row[1]] += 1
        if school and (meters := roads.school_route(school["name"], gates)) is not None:
            school = {**school, "meters": meters, "method": "osm_entrances"}
            counts["school_gate_routes:" + row[1]] += 1
        if polygon is not None:
            buildings = [geo.residential_buildings[index] for index in residential.query(polygon, predicate="covers")]
            buildings.sort(key=lambda block: (block[1], block[0]))
            blocks = building_results(roads, polygon, buildings[:150], school["name"] if school else None)
            if blocks:
                item["buildingWalks"] = blocks
                counts["building_route_complexes"] += 1
                counts["building_routes"] += len(blocks)
        if station:
            item["station"] = station
        if school:
            item["school"] = school
        counts.update(item.keys())
        if item:
            result[row[0]] = item
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(dict(counts), ensure_ascii=False))


if __name__ == "__main__":
    main()
