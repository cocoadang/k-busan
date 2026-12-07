"""Recover Apt outlines from existing OSM residential polygons and Apt directory coordinates."""
import argparse
from collections import Counter
from difflib import SequenceMatcher
import json
from pathlib import Path
import re

import osmium
from shapely import from_wkb, make_valid
from shapely.geometry import Point, Polygon, box
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

from apt_complex_walks import polygons, public_outline
from build_apt_terrain import AREA_BOX, LOCAL, key


def name_key(value):
    return re.sub(r"(공동주택|apartment(s)?|apt)$", "", key(value))


def address_key(value):
    match = re.search(r"([^\s]+(?:대로|로|길))\s+(\d+(?:-\d+)?)", value)
    return (key(match[1]), match[2]) if match else None


class OutlineEvidence(osmium.SimpleHandler):
    def __init__(self, anchors):
        super().__init__()
        self.factory = osmium.geom.WKBFactory()
        self.extent = box(*AREA_BOX)
        self.anchors = anchors
        self.candidates = []
        self.buildings = []
        self.addresses = []

    def node(self, obj):
        tags = obj.tags
        if obj.location.valid() and tags.get("addr:street") and tags.get("addr:housenumber"):
            self.addresses.append(((key(tags["addr:street"]), tags["addr:housenumber"]),
                                   Point(LOCAL.transform(obj.location.lon, obj.location.lat))))

    def area(self, obj):
        tags = obj.tags
        building = tags.get("building") == "apartments" or tags.get("building:use") == "apartments"
        explicit = tags.get("residential") in {"apartments", "condominium"}
        names = {name_key(name) for tag in ("name", "name:ko", "official_name", "alt_name")
                 for name in tags.get(tag, "").split(";") if name_key(name)}
        residential = explicit or tags.get("landuse") == "residential"
        if not (building or residential):
            return
        try:
            geom = from_wkb(bytes.fromhex(self.factory.create_multipolygon(obj)))
        except (RuntimeError, ValueError):
            return
        if not geom.intersects(self.extent):
            return
        geom = unary_union(polygons(make_valid(transform(LOCAL.transform, geom))))
        if geom.is_empty:
            return
        if building:
            self.buildings.append(geom.representative_point())
            return
        if not 1000 <= geom.area <= 480_000 or not len(self.anchors.query(geom, predicate="dwithin", distance=100)):
            return
        address = ((key(tags["addr:street"]), tags["addr:housenumber"])
                   if tags.get("addr:street") and tags.get("addr:housenumber") else None)
        self.candidates.append((geom, names, explicit, address, obj.orig_id()))


def stored_geometry(outline):
    parts = [[list(LOCAL.itransform((lon, lat) for lat, lon in ring)) for ring in part] for part in outline]
    return unary_union([make_valid(Polygon(rings[0], rings[1:])) for rings in parts])


def recover(directory, evidence):
    areas = [entry[0] for entry in evidence.candidates]
    area_tree = STRtree(areas)
    buildings = STRtree(evidence.buildings)
    addresses = {}
    for identity, point in evidence.addresses:
        addresses.setdefault(identity, []).append(point)
    anchors = evidence.anchors
    stored = [stored_geometry(row["outline"]) for row in directory if row.get("outline")]
    claimed = STRtree(stored)
    proposals = {}
    reasons = {}
    for index, row in enumerate(directory):
        if row.get("outline"):
            continue
        point = anchors.geometries[index]
        nearby = area_tree.query(point, predicate="dwithin", distance=100)
        name = name_key(row["name"])
        address = address_key(row.get("address", ""))
        choices = []
        conflicts = 0
        for ref in nearby:
            area, names, explicit, osm_address, osm_id = evidence.candidates[ref]
            if any(anchors.geometries[i].distance(point) > 25 and i != index for i in anchors.query(area, predicate="covers")):
                conflicts += 1
                continue
            if any(area.intersection(stored[i]).area > min(area.area, stored[i].area) * .20
                   for i in claimed.query(area, predicate="intersects")):
                conflicts += 1
                continue
            distance = area.distance(point)
            located = distance == 0
            building_count = len(buildings.query(area, predicate="covers"))
            same_address = address is not None and (osm_address == address or len([
                p for p in addresses.get(address, ()) if area.covers(p) and p.distance(point) <= 180]) > 0)
            if len(name) >= 4 and name in names:
                score, method = 4, "same_name_near_coordinate"
            elif same_address and distance <= 35 and (explicit or building_count >= 3):
                score, method = 3, "same_address"
            elif located and building_count >= 3 and any(
                min(len(name), len(candidate)) >= 5 and SequenceMatcher(None, name, candidate).ratio() >= .85
                for candidate in names
            ):
                score, method = 2, "similar_name_and_apartment_buildings"
            elif located and explicit and not names and building_count >= 4 and area.area <= row["homes"] * 105:
                score, method = 1, "unnamed_apartment_landuse_with_buildings"
            else:
                continue
            choices.append((score, area, distance, method, osm_id))
        if not choices:
            reason = "no_residential_polygon_within_100m" if not len(nearby) else (
                "overlaps_another_complex" if conflicts == len(nearby) else "polygon_without_matching_identity")
            reasons[row["id"]] = reason
            continue
        best_score = max(choice[0] for choice in choices)
        choices = [choice for choice in choices if choice[0] == best_score]
        best = max(choices, key=lambda x: x[1].area)
        if len(choices) > 1 and best_score < 4 and any(
            best[1].intersection(choice[1]).area < .85 * choice[1].area for choice in choices
        ):
            reasons[row["id"]] = "multiple_candidates"
            continue
        selected = choices if best_score == 4 else [best]
        proposals[row["id"]] = (unary_union([choice[1] for choice in selected]), best[3], sorted({
            choice[4] for choice in selected
        }))
    ids = list(proposals)
    geoms = [proposals[i][0] for i in ids]
    proposed = STRtree(geoms)
    result = {}
    for idx, ident in enumerate(ids):
        geom, method, sources = proposals[ident]
        if any(i != idx and geom.intersection(geoms[i]).area > .20 * min(geom.area, geoms[i].area)
               for i in proposed.query(geom, predicate="intersects")):
            reasons[ident] = "same_polygon_claimed_by_multiple_complexes"
            continue
        result[ident] = {"outline": public_outline(geom), "method": method, "osmObjects": sources}
    return result, reasons


def recover_reviewed(directory, evidence, reviewed):
    """Use explicitly reviewed OSM objects and recheck their spatial identity."""
    rows = {row["id"]: (i, row) for i, row in enumerate(directory)}
    known = [stored_geometry(row["outline"]) for row in directory if row.get("outline")]
    known_tree = STRtree(known)
    apartments = STRtree(evidence.buildings)
    by_id = {}
    for candidate in evidence.candidates:
        by_id.setdefault(candidate[4], []).append(candidate)
    result = {}
    declined = {}
    for ident, ids in sorted(reviewed.items()):
        if ident not in rows:
            declined[ident] = "missing_from_directory"
            continue
        idx, row = rows[ident]
        if row.get("outline"):
            continue
        if any(len(by_id.get(osm_id, ())) != 1 for osm_id in ids):
            declined[ident] = "missing_or_ambiguous_map_object"
            continue
        geom = unary_union([by_id[osm_id][0][0] for osm_id in ids])
        if (not geom.is_valid or geom.distance(evidence.anchors.geometries[idx]) > 85
                or len(apartments.query(geom, predicate="covers")) < 3
                or not 8 <= geom.area / row["homes"] <= 125):
            declined[ident] = "failed_location_or_size_check"
            continue
        if any(geom.intersection(known[i]).area > .2 * min(geom.area, known[i].area)
               for i in known_tree.query(geom, predicate="intersects")):
            declined[ident] = "overlaps_a_published_outline"
            continue
        # The two Namsan Town management records share one mapped physical complex.
        shared = {"A10045301", "A10045302"} if ident in {"A10045301", "A10045302"} else {ident}
        if any(directory[i]["id"] not in shared for i in evidence.anchors.query(geom, predicate="covers")):
            declined[ident] = "contains_another_complex_anchor"
            continue
        if any(other not in shared and geom.intersection(outline).area > .2 * min(geom.area, outline.area)
               for other, outline in result.items()):
            declined[ident] = "overlaps_another_reviewed_outline"
            continue
        result[ident] = geom
    return {ident: {"outline": public_outline(geom), "method": "reviewed_osm_object",
                    "osmObjects": reviewed[ident]} for ident, geom in result.items()}, declined


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("osm", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("audit", type=Path)
    parser.add_argument("--reviewed-map-objects", type=Path, help="Use reviewed K-apt to OSM object links")
    args = parser.parse_args()
    directory = json.loads(args.directory.read_text(encoding="utf8"))["directory"]
    anchors = STRtree([Point(LOCAL.transform(row["coordinates"][1], row["coordinates"][0])) for row in directory])
    evidence = OutlineEvidence(anchors)
    evidence.apply_file(str(args.osm), locations=True)
    if args.reviewed_map_objects:
        reviewed = json.loads(args.reviewed_map_objects.read_text(encoding="utf8"))
        result, reasons = recover_reviewed(directory, evidence, reviewed)
    else:
        result, reasons = recover(directory, evidence)
    args.output.write_text(json.dumps(result, ensure_ascii=False), encoding="utf8")
    args.audit.write_text(json.dumps(reasons, ensure_ascii=False), encoding="utf8")
    print(json.dumps({"recovered": Counter(row["method"] for row in result.values()),
                      "remaining": Counter(reasons.values())}, ensure_ascii=False))


if __name__ == "__main__":
    main()
