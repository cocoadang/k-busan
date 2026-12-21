"""Rebuild the catalog's supplementary terrain estimates.

Requires Python 3.10+, numpy, pyproj, rasterio, shapely >= 2.1 and osmium >= 4.
Run python ops/build_apt_catalog_terrain.py <south-korea.osm.pbf> <tile-folder>.
Use the Geofabrik Korea snapshot dated 2026-11-30T21:26:17Z and the Copernicus
GLO-30 COGs N36E126, N36E127, N37E126, N37E127 and N38E127 from
https://registry.opendata.aws/copernicus-dem/. Each output row holds the
90th minus 10th percentile in metres, sample count and building setback.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
import rasterio
import shapely

from build_apt_terrain import LOCAL, WGS84


ROOT = Path(__file__).resolve().parents[1]
HOUSING = ROOT / "src" / "housing"
OUTPUT = HOUSING / "aptCatalogSurfaceRelief.20261222.json"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def catalog_centres(ids):
    public = ROOT / "public"
    inventory = read_json(public / "apt-catalog-points" / "20261209.json")["points"]
    seen = {key: row[1:3] for key, row in inventory.items() if key in ids}
    directory = public / "apt-catalog-outlines" / "20261208"
    index = read_json(directory / "index.json")
    packs = {}
    for group in ("tiles", "extra", "precision", "renumbered", "officialCoordinates"):
        for pack, offset, size in index[group].values():
            if pack not in packs:
                packs[pack] = (directory / f"{pack}.pack").read_bytes()
            records = json.loads(gzip.decompress(packs[pack][offset:offset + size]))
            for key, _, point, *_ in records:
                canonical = index["aliases"].get(key, key)
                if canonical in ids and key not in index["withdrawn"]:
                    seen[canonical] = point
    for key in ids:
        if key in index["correctedParcels"]:
            seen[key] = index["correctedParcels"][key][1]
        elif key in index["aliasPoints"]:
            seen[key] = index["aliasPoints"][key]
    # Reviewed market and address registrations supersede the base map.
    markets = sorted((HOUSING / "apt-map-outlines").glob("market-*.json"))
    for path in markets + sorted(HOUSING.glob("aptCatalog*AddressCoverage.json")):
        for key, row in read_json(path).items():
            if key in ids and row.get("coordinates"):
                seen[key] = row["coordinates"]
    if missing := ids - seen.keys():
        raise ValueError(f"No map coordinates for {sorted(missing)}")
    return seen


def building_footprints(osm, bounds):
    factory = osmium.geom.WKBFactory()
    source = osmium.FileProcessor(str(osm)).with_locations().with_areas()
    source = source.with_filter(osmium.filter.EntityFilter(osmium.osm.AREA))
    source = source.with_filter(osmium.filter.KeyFilter("building"))
    west, south, east, north = bounds
    for area in source:
        if area.tags.get("building") == "no":
            continue
        try:
            vertex = next(iter(next(iter(area.outer_rings())))).location
            if west < vertex.lon < east and south < vertex.lat < north:
                yield bytes.fromhex(factory.create_multipolygon(area))
        except (RuntimeError, ValueError, StopIteration):
            continue


def building_index(footprints):
    buildings = shapely.from_wkb(list(footprints))
    if not len(buildings):
        raise ValueError("No OSM buildings found in coverage")
    geometries = shapely.transform(buildings, LOCAL.transform, interleaved=False)
    invalid = ~shapely.is_valid(geometries)
    geometries[invalid] = shapely.make_valid(geometries[invalid])
    return shapely.STRtree(geometries)


def sample_heights(x, y, tiles):
    lon, lat = WGS84.transform(x, y)
    heights = np.full(x.shape, np.nan)
    for filename in tiles:
        with rasterio.open(filename) as tile:
            if tile.crs.to_epsg() != 4326 or tile.count != 1:
                raise ValueError(f"Unexpected elevation raster {filename}")
            box = tile.bounds
            inside = (lon >= box.left) & (lon < box.right) & (lat > box.bottom) & (lat <= box.top)
            if not np.any(inside):
                continue
            cols, rows = ~tile.transform * (lon[inside], lat[inside])
            surface = tile.read(1, masked=True)
            heights[inside] = surface[rows.astype(int), cols.astype(int)].filled(np.nan)
    if not np.isfinite(heights).all():
        raise ValueError("Missing elevation samples. Check GLO-30 tile coverage")
    return heights


def measure(centres, buildings, tiles):
    # Match the established 30 m sampling grid and 60–210 m ring.
    offsets = np.arange(-210, 211, 30)
    dx, dy = np.meshgrid(offsets, offsets)
    radius_squared = dx**2 + dy**2
    ring = (radius_squared >= 60**2) & (radius_squared <= 210**2)
    dx, dy = dx[ring], dy[ring]
    quadrant = 2 * (dx >= 0) + (dy >= 0)
    lat, lon = np.asarray(list(centres.values())).T
    cx, cy = LOCAL.transform(lon, lat)
    x, y = cx[:, None] + dx, cy[:, None] + dy
    heights = sample_heights(x, y, tiles)
    distances = np.full(x.size, np.inf)
    matches, gaps = buildings.query_nearest(
        shapely.points(x.ravel(), y.ravel()), max_distance=12, all_matches=False, return_distance=True,
    )
    distances[matches[0]] = gaps
    result = {}
    for identifier, samples, separation in zip(centres, heights, distances.reshape(x.shape)):
        # Prefer a full 12 m setback. In dense areas retain the largest smaller
        # setback supporting the same sample minimum and all four quadrants.
        for buffer in (12, 9, 6, 3, 0):
            usable = separation > buffer
            if usable.sum() >= 30 and len(np.unique(quadrant[usable])) == 4:
                low, high = np.percentile(samples[usable], [10, 90])
                result[identifier] = [round(float(high - low), 1), int(usable.sum()), buffer]
                break
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("osm", type=Path)
    parser.add_argument("tiles", type=Path, help="Directory of Copernicus GLO-30 COG files")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--ids", type=Path, default=OUTPUT,
                        help="JSON array of unscored IDs or dictionary keyed by ID (default: replay checked-in set)")
    args = parser.parse_args()
    centres = catalog_centres(set(read_json(args.ids)))
    tiles = sorted(args.tiles.glob("Copernicus_DSM_COG_10_*_DEM.tif"))
    if not centres or not tiles:
        raise ValueError("Supply at least one site and one Copernicus GLO-30 COG")
    lat, lon = np.asarray(list(centres.values())).T
    bounds = (lon.min() - .02, lat.min() - .02, lon.max() + .02, lat.max() + .02)
    buildings = building_index(building_footprints(args.osm, bounds))
    data = measure(centres, buildings, tiles)
    if missing := centres.keys() - data.keys():
        raise ValueError(f"Insufficient open-ground samples for {sorted(missing)}")
    args.output.write_text(json.dumps(data, separators=(",", ":"), sort_keys=True) + "\n",
                           encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
