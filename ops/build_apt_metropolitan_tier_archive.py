"""Join reviewed metro tier stock to the immutable MOLIT ordinary-sale exports."""

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import re
import zipfile
from collections import defaultdict
from pathlib import Path


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def read_shards(folder):
    shards = {}
    for path in sorted(folder.rglob("*.json")):
        shards.update(load(path))
    return shards


def normalized(value):
    return re.sub(r"[^0-9a-z가-힣]+", "", value.lower())


def alias(value):
    return normalized(re.sub(r"(아파트|APT)$", "", value.strip(), flags=re.I))


def display_district(value):
    value = value.removeprefix("경기도 ").strip()
    # Older catalogue addresses omit the 시 between a city and its ward.
    return re.sub(r"^(고양|부천|성남|수원|안산|안양|용인)(?!시)(?=.+구$)", r"\1시 ", value)


def district_key(value):
    return normalized(display_district(value))


def lot_key(value):
    if not re.fullmatch(r"\d+(?:-\d+)?", value):
        return ""
    base, _, sub = value.partition("-")
    return f"{int(base)}-{int(sub or 0)}"


def distance(a, b):
    lat = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111.195, (a[1] - b[1]) * 111.195 * math.cos(lat))


def scoped(site, zones):
    if not site["coordinates"] or "행복주택" in site["name"] or "국민임대" in site["name"] or "영구임대" in site["name"]:
        return False
    return any(
        any(district_key(site["district"]).startswith(district_key(scope)) for scope in zone["scopeAliases"])
        and (not zone.get("scopeDongs") or site["dong"] in zone["scopeDongs"])
        and distance(site["coordinates"], zone["anchor"]) <= zone["radiusKm"]
        for zone in zones
    )


def make_sites(root, directory):
    metro = load(root / "ops/apt-flow-metropolitan-zones-20261209.json")
    points = read_shards(root / "public/apt-catalog-map-details/20261208")
    facts = read_shards(root / "public/apt-catalog-facts/20261208")
    rental_points = load(root / "public/apt-catalog-points/20261209.json")["points"]
    registry = {}
    for ident, (name, addr, province, _, dong, homes, approval, *_) in facts.items():
        coords = points.get(ident, [None])[0]
        if province != "경기도" or not coords or not approval or rental_points.get("catalog-" + ident, [None, None, None, False])[3]:
            continue
        base, _, lot = addr.strip().rpartition(" ")
        district, _, addr_dong = base.strip().rpartition(" ")
        if dong != addr_dong or not lot_key(lot):
            continue
        id_key = "catalog-" + ident
        registry[id_key] = dict(id=id_key, name=name, homes=homes, district=display_district(district),
                                dong=dong, lot=lot, year=approval[:4], coordinates=coords,
                                road="", aliases={alias(name)})
    for item in metro["complexes"]:
        ident = item["id"]
        registry[ident] = dict(id=ident, name=item["name"], homes=item["homes"], district=item["district"],
                               dong=item["dong"], lot=item["legalAddress"].split()[-1],
                               year=item["approvalDate"][:4], coordinates=item["coordinates"],
                               road=item["roadAddress"], aliases={alias(name) for name in [item["name"], *item["registeredNames"]]})
    official = {}
    for item in load(directory)["directory"]:
        if item.get("region") == "서울" or not item.get("approvalDate"):
            continue
        ident = item["id"]
        official[ident] = dict(id=ident, name=item["name"], homes=item["homes"], district=item["district"],
                               dong=item["dong"], lot=item.get("parcel", ""), year=item["approvalDate"][:4],
                               coordinates=item.get("coordinates"), road=item.get("roadAddress") or item["address"],
                               rental=item.get("details", {}).get("rentalShare") == 100,
                               aliases={alias(item["name"])})
    canonical_by_name = defaultdict(list)
    for site in official.values():
        for name in site["aliases"]:
            canonical_by_name[normalized(site["dong"]), name, site["year"]].append(site)
    for ident, site in list(registry.items()):
        matches = {
            item["id"]: item
            for name in site["aliases"]
            for item in canonical_by_name[normalized(site["dong"]), name, site["year"]]
            if item["coordinates"] and distance(item["coordinates"], site["coordinates"]) < 0.12
            and item["homes"] == site["homes"] and district_key(item["district"]) == district_key(site["district"])
        }
        if len(matches) == 1:
            item = next(iter(matches.values()))
            item["aliases"].update(site["aliases"])
            if not item["lot"]:
                item["lot"] = site["lot"]
            del registry[ident]
    return metro["areas"], [*official.values(), *registry.values()]


def site_index(sites, key_for, detail_for):
    indexes = defaultdict(set)
    for site in sites:
        value = detail_for(site)
        if value:
            indexes[key_for(site) + (value,)].add(site["id"])
    return indexes


def address_value(road):
    return normalized(" ".join(road.split()[-2:]))


def read_transactions(archives, receipt_ledger, zones, stock):
    source = "https://rt.molit.go.kr/pt/xls/xls.do"
    sources, settlements, canceled = [], defaultdict(set), defaultdict(set)
    site_by_id = {site["id"]: site for site in stock}
    selected = {site["id"] for site in stock if site["homes"] >= 400 and not site.get("rental") and scoped(site, zones)}
    locality = lambda site: (district_key(site["district"]), normalized(site["dong"]), site["year"])
    lots = site_index(stock, locality, lambda site: lot_key(site["lot"]))
    roads = site_index(stock, locality, lambda site: address_value(site["road"]))

    for province, archive, years in archives:
        with zipfile.ZipFile(archive) as zipped:
            manifest = json.loads(zipped.read("manifest.json"))
            if manifest["source"] != source:
                raise ValueError(f"Unrecognized source in {archive}")
            for year in years:
                manifest_entry = manifest["data"][str(year)]
                file = manifest_entry["file"]
                ledger = receipt_ledger[file]
                raw = zipped.read(file)
                if not (hashlib.sha256(raw).hexdigest() == ledger["sha256"] == manifest_entry["sha256"]):
                    raise ValueError(f"MOLIT receipt does not match {file}")
                if ledger["region"] != province:
                    raise ValueError(f"Unexpected region in receipt for {file}")
                contents = io.StringIO(raw.decode("cp949"), newline="")
                header = next((line for line in contents if line.startswith('"NO","시군구"')), "")
                rows = csv.DictReader(contents, fieldnames=next(csv.reader([header])))
                count = 0
                for row in rows:
                    count += 1
                    district, _, dong = row["시군구"].strip().rpartition(" ")
                    loc = district_key(district), normalized(dong), row["건축년도"]
                    unit = row["전용면적(㎡)"]
                    if not unit or float(unit) < 59 or int(row["층"]) <= 0:
                        continue
                    lot_match = lots.get(loc + (lot_key(row["번지"]),), set())
                    road_match = roads.get(loc + (address_value(row["도로명"]),), set())
                    matches = lot_match & road_match or lot_match | road_match
                    if not matches & selected:
                        continue
                    exact = {ident for ident in matches if alias(row["단지명"]) in site_by_id[ident]["aliases"]}
                    if exact:
                        matches = exact
                    # A uniquely matched legal lot and year can have a different MOLIT report name.
                    # Never resolve a shared lot, or a road-only match without a proven name.
                    if len(matches) != 1 or not (exact or matches <= lot_match):
                        continue
                    ident = next(iter(matches))
                    if ident not in selected:
                        continue
                    amount = int(row["거래금액(만원)"].replace(",", ""))
                    if amount <= 0:
                        continue
                    signature = (row["계약년월"], int(row["계약일"]), float(unit), amount, int(row["층"]))
                    if row["해제사유발생일"] not in ("", "-"):
                        canceled[ident].add(signature)
                    elif row["거래유형"] == "중개거래":
                        settlements[ident].add(signature)
                if not count or count != ledger["rows"] or count != manifest_entry["rows"]:
                    raise ValueError(f"Unexpected row count in {file}: {count}")
                sources.append({"file": file, **ledger})
    return sources, {
        ident: (site_by_id[ident], rows - canceled[ident])
        for ident, rows in settlements.items()
        if rows - canceled[ident]
    }


def archive_payload(sources, settlements):
    homes = {}
    coordinates = {}
    rows = []
    for ident, (site, deals) in sorted(settlements.items()):
        key = ("large:" if re.fullmatch(r"A\d{8}", ident) else "reference:") + ident
        if key.startswith("reference:"):
            homes[ident] = site["homes"]
            coordinates[key] = site["coordinates"]
        bands = defaultdict(list)
        latest_year = max(row[0][:4] for row in deals)
        for month, _, area, amount, _ in deals:
            # Keep two years per complex so rapid regional data updates remain small.
            if int(month[:4]) >= int(latest_year) - 1:
                bands[month, int(area)].append(59 * amount / area)
        rows.extend(
            [site["district"], site["dong"], key, site["name"], month, band, 0, len(values), round(max(values), 4)]
            for (month, band), values in sorted(bands.items())
        )
    return dict(sources=sources, homes=homes, coordinates=coordinates, rows=rows)


def archived_catalog_outlines(root, archive):
    folder = root / "public/apt-catalog-outlines/20261208"
    index = load(folder / "index.json")
    withdrawn = set(index.get("withdrawn", ()))
    corrected_parcels = index.get("correctedParcels", {})
    aliases = index.get("aliases", {})
    points = {key.removeprefix("reference:"): point for key, point in archive["coordinates"].items()
              if key.startswith("reference:catalog-")}
    boundaries = {}
    for layer in ("tiles", "extra", "precision", "renumbered", "officialCoordinates"):
        for pack, start, length in index.get(layer, {}).values():
            with (folder / f"{pack}.pack").open("rb") as file:
                file.seek(start)
                rows = json.loads(gzip.decompress(file.read(length)))
            for key, _, point, _, outline, *rest in rows:
                if key in withdrawn or aliases.get(key, key) != key or not outline or points.get(key) != point:
                    continue
                if key in corrected_parcels and corrected_parcels[key][1] is None:
                    continue
                boundaries[key] = [point, outline, rest[0] if rest else "vworld"]
    return dict(sorted(boundaries.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", required=True, type=Path, help="Snapshot of /api/apt/directory")
    parser.add_argument("--gyeonggi", required=True, type=Path)
    parser.add_argument("--incheon", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--outlines", type=Path, help="Separate exact catalog outline bundle for the verified archive IDs")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    receipt_ledger = load(root / "ops/apt-flow-metropolitan-coverage-20261209.json")
    zones, sites = make_sites(root, args.directory)
    sources, sales = read_transactions(
        [
            ("경기", args.gyeonggi, range(2022, 2025)),
            ("인천", args.incheon, range(2022, 2026)),
        ],
        receipt_ledger, zones, sites,
    )
    archive = archive_payload(sources, sales)
    args.output.write_text(json.dumps(archive, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    if args.outlines:
        outlines = archived_catalog_outlines(root, archive)
        args.outlines.write_text(json.dumps(outlines, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(archive['rows'])} monthly size records for {len(sales)} complexes")


if __name__ == "__main__":
    main()
