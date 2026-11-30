"""Calculate walks from mapped residential buildings through a property's pedestrian accesses."""
from dataclasses import dataclass
from heapq import heappop, heappush
from itertools import count
import math

from shapely.geometry import LineString, Point

from build_apt_terrain import WGS84


def public_point(xy):
    lng, lat = WGS84.transform(*xy)
    return {"lat": round(lat, 7), "lng": round(lng, 7)}


@dataclass(frozen=True)
class Access:
    inside: int
    outside: int
    point: Point
    internal: float
    external: float
    registered: bool

    def public(self):
        return {
            "point": public_point((self.point.x, self.point.y)),
            "registered": self.registered,
        }


class PropertyNetwork:
    def __init__(self, roads, polygon):
        self.roads = roads
        self.polygon = polygon
        min_x, min_y, max_x, max_y = polygon.bounds
        center = ((min_x + max_x) / 2, (min_y + max_y) / 2)
        radius = math.hypot(max_x - min_x, max_y - min_y) / 2
        nearby = roads.road_tree.query_ball_point(center, radius + 1)
        self.inside = {
            roads.road_ids[index] for index in nearby
            if polygon.covers(Point(roads.coords[roads.road_ids[index]]))
            and roads.road_ids[index] not in roads.denied_nodes
        }
        self.accesses = self.find_accesses()

    def find_accesses(self):
        candidates = []
        for start in self.inside:
            point = Point(self.roads.coords[start])
            for end, _ in self.roads.edges[start]:
                if (end in self.inside or end in self.roads.denied_nodes
                        or frozenset((start, end)) not in self.roads.pedestrian_edges):
                    continue
                end_point = Point(self.roads.coords[end])
                crossing = LineString([point, end_point]).intersection(self.polygon.boundary)
                if crossing.geom_type != "Point" or crossing.is_empty:
                    continue
                registered = any(
                    ref in self.roads.entrances and crossing.distance(Point(self.roads.entrances[ref])) <= 8
                    for ref in (start, end)
                )
                candidates.append(Access(start, end, crossing, point.distance(crossing),
                                         end_point.distance(crossing), registered))
        result = []
        for access in sorted(candidates, key=lambda v: (not v.registered, v.internal + v.external, v.inside, v.outside)):
            if all(access.point.distance(existing.point) > 5 for existing in result):
                result.append(access)
        return result

    def inward_routes(self, outward):
        """Propagate route costs from boundary crossings through the mapped interior network."""
        routes = {}
        pending = []
        sequence = count()
        for access in self.accesses:
            destination = outward.get(access.outside)
            if destination is not None:
                distance, name, uncertain_destination = destination
                total = distance + access.external + access.internal
                heappush(pending, (total, next(sequence), access.inside, name, access, uncertain_destination))
        while pending:
            meters, _, node, name, access, uncertain = heappop(pending)
            if node in routes:
                continue
            routes[node] = (meters, name, access, uncertain)
            for neighbor, length in self.roads.edges[node]:
                if neighbor not in self.inside or neighbor in routes:
                    continue
                edge = LineString([self.roads.coords[node], self.roads.coords[neighbor]])
                if self.polygon.covers(edge):
                    heappush(pending, (meters + length, next(sequence), neighbor, name, access, uncertain))
        return routes

    def building_starts(self, footprint):
        centre = footprint.representative_point()
        a, b, c, d = footprint.bounds
        radius = max(centre.distance(Point(x, y)) for x in (a, c) for y in (b, d)) + 18
        possible = []
        for index in self.roads.road_tree.query_ball_point((centre.x, centre.y), radius):
            node = self.roads.road_ids[index]
            if node not in self.inside or node not in self.roads.pedestrian_nodes:
                continue
            point = Point(self.roads.coords[node])
            distance = footprint.boundary.distance(point)
            tagged = node in self.roads.entrances and distance <= 4
            if tagged or (distance <= 18 and not footprint.contains(point)):
                possible.append((node, distance, tagged))
        mapped = [start for start in possible if start[2]]
        return mapped or sorted(possible, key=lambda start: (start[1], start[0]))[:1]


def pick_route(starts, routes):
    candidates = []
    for node, connector, tagged in starts:
        if node in routes:
            distance, name, access, uncertain = routes[node]
            candidates.append((distance + connector, node, tagged, name, access, uncertain))
    if not candidates:
        return None
    meters, _, tagged, name, access, uncertain = min(candidates, key=lambda entry: (entry[0], entry[1]))
    if not 0 < round(meters) <= 6000:
        return None
    return {
        "name": name,
        "meters": round(meters),
        "gate": access.public(),
        "estimated": not tagged or not access.registered or uncertain,
    }


def building_results(roads, polygon, residential, school):
    if not residential or polygon is None:
        return []
    network = PropertyNetwork(roads, polygon)
    if not network.accesses:
        return []
    station = network.inward_routes(roads.station_destinations)
    school_walk = network.inward_routes(roads.school_destinations(school)) if school else {}
    results = []
    for identifier, label, shape in residential:
        starts = network.building_starts(shape)
        if not starts:
            continue
        rail = pick_route(starts, station)
        primary = pick_route(starts, school_walk)
        if not rail and not primary:
            continue
        center = shape.representative_point()
        block = {"id": str(identifier), "label": label, "point": public_point((center.x, center.y))}
        if rail:
            block["station"] = rail
        if primary:
            block["school"] = primary
        results.append(block)
    return results
