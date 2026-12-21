"""Replay sourced station-exit distances (read-only, output JSON to stdout).

Install Shapely and pyproj; provide the market catalogue exported by
aptCatalogMarketDirectory BEFORE applying this supplement, and its official station
evidence manifest. The manifest already excludes closer unresolved OSM candidates.
"""
import argparse
import json
import math
import sys
from collections import Counter
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.ops import transform


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("catalog", type=Path)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    candidates = json.loads(args.manifest.read_text(encoding="utf-8"))["records"]
    directory = {row["id"]: row for row in json.loads(args.catalog.read_text(encoding="utf-8"))}
    project = Transformer.from_crs(4326, 5179, always_xy=True).transform
    rejected, result = Counter(), {}

    def ring(coords):
        return [(lon, lat) for lat, lon in coords]

    for complex_id, exit_data in candidates.items():
        row = directory.get(complex_id)
        if exit_data["outlineSource"] not in ("osm", "vworld") or exit_data["basis"] != "boundary":
            rejected["not reviewed physical exterior"] += 1
            continue
        if not row or any(row.get(key) != exit_data.get(key) for key in ("outlineSource", "address", "coordinates")):
            rejected["catalogue identity mismatch"] += 1
            continue
        # Permit a repeat against the same already supplemented catalogue.
        grade = row["grades"][1]
        if "stationDistanceMetres" not in grade and (grade.get("score") is not None or grade.get("source")):
            rejected["pre-existing station evidence"] += 1
            continue
        try:
            shape = MultiPolygon([Polygon(ring(part[0]), [ring(hole) for hole in part[1:]]) for part in row["outline"]])
            point = Point(*exit_data["exitCoordinates"][::-1])
        except (TypeError, ValueError, IndexError):
            rejected["malformed coordinates"] += 1
            continue
        if not shape.is_valid or not shape.covers(Point(*row["coordinates"][::-1])) or shape.covers(point):
            rejected["unverified location or exit on/inside shape"] += 1
            continue
        point = transform(project, point)
        metres = min(transform(project, part.exterior).distance(point) for part in shape.geoms)
        if not math.isfinite(metres) or abs(metres - exit_data["metres"]) > 0.051:
            rejected["does not match reviewed comparison"] += 1
            continue
        result[complex_id] = round(metres, 6)

    print(f"{len(result)} accepted; {dict(rejected)}", file=sys.stderr)
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
