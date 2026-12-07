"""Derive reference terrain measurements from a dated OSM extract and Copernicus GLO-30."""
import argparse
import json
from collections import Counter, defaultdict
from contextlib import ExitStack
from pathlib import Path
import re
import unicodedata

import numpy as np
import osmium
from pyproj import Transformer
import rasterio
from shapely import from_wkb, make_valid
from shapely.geometry import Point
from shapely.ops import transform
from shapely.strtree import STRtree

REGIONS = {"서울", "과천", "구성남", "분당", "하남"}
AREA_BOX = (126.70, 37.29, 127.35, 37.75)
CREDIT = "https://registry.opendata.aws/copernicus-dem/"
LOCAL = Transformer.from_crs("EPSG:4326", "EPSG:5179", always_xy=True)
WGS84 = Transformer.from_crs("EPSG:5179", "EPSG:4326", always_xy=True)


def key(value):
    normalized = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"아파트$", "", "".join(c for c in normalized if c.isalnum()))


class MapEvidence(osmium.SimpleHandler):
    def __init__(self, names, district_names, *, collect_residential=False, minimum_complex_area=5_000):
        super().__init__()
        self.factory = osmium.geom.WKBFactory()
        self.names = names
        self.district_names = district_names
        self.districts = defaultdict(list)
        self.complexes = defaultdict(list)
        self.buildings = []
        self.minimum_complex_area = minimum_complex_area
        self.collect_residential = collect_residential
        self.residential_buildings = []

    def area(self, area):
        tags = area.tags
        names = {key(value) for field in ("name", "name:ko", "official_name", "alt_name")
                 for value in tags.get(field, "").split(";")}
        boundary = tags.get("boundary") == "administrative"
        places = names & (self.district_names if boundary else self.names)
        residential = tags.get("landuse") == "residential" or tags.get("residential") in {"apartments", "condominium"}
        building = tags.get("building") not in (None, "no")
        if not (building or (places and (boundary or residential))):
            return
        try:
            geom = from_wkb(bytes.fromhex(self.factory.create_multipolygon(area)))
        except (RuntimeError, ValueError):
            return
        x, y, x2, y2 = geom.bounds
        west, south, east, north = AREA_BOX
        if x > east or x2 < west or y > north or y2 < south:
            return
        geom = make_valid(transform(LOCAL.transform, geom))
        if geom.is_empty:
            return
        if building:
            self.buildings.append(geom)
            if self.collect_residential and (tags.get('building') == 'apartments' or tags.get('building:use') == 'apartments'):
                label = tags.get('name:ko') or tags.get('name') or tags.get('ref') or ''
                self.residential_buildings.append((area.id, label[:80], geom))
        if boundary:
            for name in places:
                self.districts[name].append(geom)
        elif residential and geom.area >= self.minimum_complex_area:
            for name in places:
                self.complexes[name].append(geom)


def matched_polygon(row, evidence):
    district = key(row[3].split()[-1])
    boundaries = evidence.districts[district]
    candidates = [g for g in evidence.complexes[key(row[5])]
                  if any(b.covers(g.representative_point()) for b in boundaries)]
    if not candidates:
        return None
    first = max(candidates, key=lambda g: g.area)
    if any(g.intersection(first).area < 0.8 * g.area for g in candidates if g is not first):
        return None
    return first


def terrain_observation(polygon, building_index, raster_tiles):
    centre = polygon.representative_point()
    usable = []
    # Use open pixels outside mapped buildings around the complex; require all directions.
    quadrants = set()
    for dx in range(-210, 211, 30):
        for dy in range(-210, 211, 30):
            if not 60**2 <= dx**2 + dy**2 <= 210**2:
                continue
            p = Point(centre.x + dx, centre.y + dy)
            if building_index.query(p, predicate="dwithin", distance=12).size:
                continue
            lon, lat = WGS84.transform(p.x, p.y)
            tile = next((r for r in raster_tiles if r.bounds.left <= lon < r.bounds.right
                         and r.bounds.bottom < lat <= r.bounds.top), None)
            if tile is None:
                continue
            sample = next(tile.sample([(lon, lat)], masked=True))[0]
            if np.ma.is_masked(sample) or not np.isfinite(sample):
                continue
            usable.append(float(sample))
            quadrants.add((dx >= 0, dy >= 0))
    if len(usable) < 30 or len(quadrants) < 4:
        return None
    low, high = np.percentile(usable, [10, 90])
    return {"relief": round(float(high - low), 1), "samples": len(usable), "source": CREDIT}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("osm", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("tiles", nargs="+", type=Path)
    args = parser.parse_args()
    rows = [row for row in json.loads(args.catalog.read_text(encoding="utf-8"))["complexes"]
            if row[1] in REGIONS]
    if not rows or len({row[0] for row in rows}) != len(rows):
        raise ValueError("Invalid catalog")
    geo = MapEvidence({key(row[5]) for row in rows}, {key(row[3].split()[-1]) for row in rows})
    geo.apply_file(str(args.osm), locations=True)
    if not geo.buildings:
        raise ValueError("OSM building footprints are unavailable")
    buildings = STRtree(geo.buildings)
    matched = Counter()
    results = {}
    with ExitStack() as context:
        rasters = [context.enter_context(rasterio.open(tile)) for tile in args.tiles]
        if any(r.crs.to_epsg() != 4326 for r in rasters):
            raise ValueError("DEM tiles must use EPSG:4326")
        for row in rows:
            polygon = matched_polygon(row, geo)
            if polygon is None:
                continue
            matched[row[1]] += 1
            result = terrain_observation(polygon, buildings, rasters)
            if result is not None:
                results[row[0]] = result
    result_counts = Counter(row[1] for row in rows if row[0] in results)
    args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"catalog": len(rows), "matched": dict(matched), "measured": dict(result_counts),
                      "districts": len(geo.districts), "buildings": len(geo.buildings)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
