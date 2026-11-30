"""Group mapped apartment boundaries and select one walking route per destination."""
from shapely.ops import unary_union

from build_apt_terrain import WGS84, key


def polygons(geometry):
    if geometry.geom_type == "Polygon":
        return [geometry]
    return [part for child in getattr(geometry, "geoms", ()) for part in polygons(child)]


def complex_polygon(row, evidence, *, unique_name, address):
    district = evidence.districts[key(row[3].split()[-1])]
    candidates = [part for geom in evidence.complexes[key(row[5])] for part in polygons(geom)
                  if any(boundary.covers(part.representative_point()) for boundary in district)]
    if not candidates:
        return None
    parts = polygons(unary_union(candidates))
    if len(parts) == 1 and unique_name:
        return parts[0]
    # Name collisions need an address anchor. Separate nearby pieces only join
    # when the catalog itself identifies a single complex by that district/name.
    if address is None and not unique_name:
        return None
    anchor = min(parts, key=lambda part: part.distance(address)) if address is not None else max(parts, key=lambda part: part.area)
    if address is not None and anchor.distance(address) > 75:
        return None
    if not unique_name:
        nearby = [part for part in parts if part.distance(address) <= 75]
        return anchor if len(nearby) == 1 else None
    close = [part for part in parts if part.distance(anchor) <= 250]
    if len(close) != len(parts):
        return None
    return unary_union(close)


def public_outline(geometry):
    def ring(coords):
        return [[round(lat, 7), round(lng, 7)] for lng, lat in (WGS84.transform(x, y) for x, y in coords)]

    simplified = geometry.simplify(1, preserve_topology=True)
    return [[ring(part.exterior.coords), *(ring(inner.coords) for inner in part.interiors)]
            for part in polygons(simplified)]


def access_routes(roads, polygon, network_type):
    connections = {}
    for part in polygons(polygon):
        for access in network_type(roads, part).accesses:
            option = (access.outside, access.external, not access.registered)
            key = (access.outside, round(access.external, 2))
            if key not in connections or option[1:] < connections[key][1:]:
                connections[key] = option
        for node in roads.gates(part):
            if node not in roads.denied_nodes:
                connections[(node, 0)] = (node, 0, False)
    return tuple(connections.values())


def shortest_walk(accesses, destinations, limit):
    candidates = []
    for node, connector, estimated_start in accesses:
        if node not in destinations:
            continue
        distance, name, estimated_end = destinations[node]
        if 0 < round(distance + connector) <= limit:
            candidates.append((distance + connector, estimated_start or estimated_end, name, node))
    if not candidates:
        return None
    meters, estimated, name, _ = min(candidates)
    return {"name": name, "meters": round(meters),
            "method": "osm_boundary_walk" if estimated else "osm_entrances"}
