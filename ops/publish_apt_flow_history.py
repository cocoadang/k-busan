"""Publish reviewed ordinary-sale samples for blank periods of the observed Flow asset."""

import argparse
import hashlib
import json
import math
import re
from collections import defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from apt_flow_historical_stock import HistoricalRepresentative, historical_observation, historical_sample


ROOT = Path(__file__).resolve().parents[1]
SEOUL_DATA = Path(__file__).with_name("apt-flow-historical-bangbae.json")
GWACHEON_DATA = Path(__file__).with_name("apt-flow-historical-gwacheon-200602.json")
FIRST_YEAR = 2006
RIGHTS_DATA = ROOT / "public/apt-flow-poreon-rights-20261210.json"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_seoul_sales(folder, review, *, filename_prefix="bangbae"):
    import xlrd

    keys = {(c["legalLot"], c["tradeName"], str(c["built"])): c["id"] for c in review["complexes"]}
    sales, canceled, receipts = defaultdict(set), defaultdict(set), {}
    first_year = int(review["from"][:4]) if review.get("from") else FIRST_YEAR
    for year in range(first_year, int(review["through"][:4]) + 1):
        path = folder / f"{filename_prefix}-{year}.xls"
        sheet = xlrd.open_workbook(path).sheet_by_index(0)
        fields = dict(zip(sheet.row_values(0), range(sheet.ncols)))
        for values in (sheet.row_values(i) for i in range(1, sheet.nrows)):
            row = {key: str(values[index]).strip() for key, index in fields.items()}
            if row["시군구"] != review["legalArea"]:
                raise ValueError(f"{path} is outside the verified legal dong")
            contract = row["계약일"]
            day = date.fromisoformat(contract).isoformat()
            if day[:4] != str(year):
                raise ValueError(f"{path} contains a contract outside its source year")
            complex_id = keys.get((row["번지"], row["건물명"], row["건축년도"]))
            method = row["거래유형"]
            if not complex_id or method == "직거래" or (day >= "2021-11-01" and method not in ("중개거래", "중개")):
                continue
            area = float(row["건물전용면적(㎡)"])
            price = int(row["거래금액(만원)"].replace(",", ""))
            if area >= 59 and price > 0:
                entries = canceled if row["계약해제일"] not in ("", "-") else sales
                entries[complex_id].add((day, area, price, row["층"]))
        receipts[str(year)] = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "rows": sheet.nrows - 1}
    for complex_id, events in canceled.items():
        sales[complex_id].difference_update(events)
    if any(not sales[c["id"]] for c in review["complexes"]):
        raise ValueError("At least one reviewed complex has no independently matching Seoul sale")
    return sales, receipts


def older_sale_rows(sales, start, end, available):
    """Use the six calendar months ending in the latest eligible earlier sale month."""
    eligible = {key: [row for row in rows if row[0] < start and available(row[0], end)]
                for key, rows in sales.items()}
    newest = max((row[0] for rows in eligible.values() for row in rows), default=None)
    if newest is None:
        return {}
    day = date.fromisoformat(newest)
    year, month = divmod(day.year * 12 + day.month - 6, 12)
    first = date(year, month + 1, 1).isoformat()
    return {key: [row for row in rows if row[0] >= first] for key, rows in eligible.items()}


def replacement_windows(base, anchors, review, sales, available, existing=None, occupied=None, *, older=False):
    area_name = review["area"]
    area = base["areas"][area_name]
    anchor = base["areas"][base["anchor"]]
    existing = existing or set()
    occupied = occupied or {}
    for index, period in enumerate(base["periods"]):
        label, start, end = (period[key] for key in ("label", "start", "end"))
        if (label > review["through"] or not available(start, end) or
                (area["points"] and area["points"][index]) or (area_name, label) in existing):
            continue
        if not anchor["points"][index] or label not in anchors:
            continue
        proof = anchors[label]
        anchor_sales = anchor["points"][index][1]
        if ((start, end, anchor_sales) != (proof["start"], proof["end"], proof["count"]) or
                not math.isfinite(proof["price"]) or proof["price"] <= 0):
            raise ValueError(f"Benchmark receipt disagrees with the published window: {label}")
        already_profiled = {
            base["representatives"][key][0]
            for item in base["areas"].values()
            if item["sampleIndices"]
            for key in item["sampleIndices"][index] or ()
        }
        eligible = {key: rows for key, rows in sales.items() if key not in already_profiled and
                    key not in occupied.get(label, ())}
        observed = {key: [row for row in rows if start <= row[0] <= end] for key, rows in eligible.items()}
        if older and any(observed.values()):
            continue
        selected_rows = older_sale_rows(eligible, start, end, available) if older else observed
        candidates = []
        for complex_row in review["complexes"]:
            key = complex_row["id"]
            rows = selected_rows.get(key)
            if not rows:
                continue
            candidates.append(HistoricalRepresentative(
                key, complex_row["name"], complex_row["homes"], tuple(complex_row["coordinates"]),
                max(row[2] / row[1] for row in rows), len(rows),
            ))
        selected = historical_sample(candidates)
        if selected:
            (price, sales_count), sample = historical_observation(selected)
            result = {
                "area": area_name, "label": label, "start": start, "end": end, "anchorSales": anchor_sales,
                "point": [round(100 * price / proof["price"], 4), sales_count], "sample": sample,
            }
            if older:
                observed_dates = [row[0] for site in selected for row in selected_rows[site.id]]
                result.update(olderSalesSince=min(observed_dates), olderSaleDate=max(observed_dates))
            yield result


def coverage_intervals(receipts):
    """The raw extracts must cover the entire price window, even across years."""
    intervals = []
    for receipt in receipts:
        start, end = (date.fromisoformat(receipt[key]) for key in ("start", "end"))
        source = urlsplit(receipt["source"])
        if (start > end or source.scheme != "https" or not source.netloc or
                not re.fullmatch(r"[0-9a-f]{64}", receipt["sha256"]) or
                type(receipt["rows"]) is not int or receipt["rows"] < 0):
            raise ValueError("Invalid reviewed ordinary-sale receipt")
        intervals.append((start, end))
    merged = []
    for start, end in sorted(intervals):
        if merged and (start - merged[-1][1]).days <= 1:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    if not merged:
        raise ValueError("Missing reviewed ordinary-sale receipt")
    return merged


def read_followup_sales(review):
    receipts = review["receipts"]
    covered = coverage_intervals(receipts)

    def available(start, end):
        return any(first <= date.fromisoformat(start) <= date.fromisoformat(end) <= last
                   for first, last in covered)

    sales = {}
    for site in review["complexes"]:
        identifier = site["id"]
        lat, lon = site["coordinates"]
        if (not identifier or identifier in sales or not site["name"] or
                type(site["homes"]) is not int or site["homes"] < 400 or
                not 33 < lat < 39 or not 124 < lon < 132 or
                not all(urlsplit(site[key]).scheme == "https" and urlsplit(site[key]).netloc
                        for key in ("registrationSource", "locationSource"))):
            raise ValueError(f"Invalid reviewed candidate identity: {identifier}")
        valid = set()
        for day, area, price, floor in site["rows"]:
            if (day != date.fromisoformat(day).isoformat() or not available(day, day) or
                    isinstance(area, bool) or not math.isfinite(area) or area < 59 or
                    type(price) is not int or price <= 0 or not str(floor).lstrip("-").isdigit()):
                raise ValueError(f"Invalid reviewed sale: {identifier} {day}")
            valid.add((day, area, price, str(floor)))
        sales[identifier] = valid
    return covered[-1][1].isoformat()[:7], sales, available


def published_right_windows(base, rights):
    if rights.get("baseRevision") != base.get("revision") or rights.get("area") not in base["areas"]:
        return set()
    typed = rights.get("typedPeriods")
    legacy = rights.get("periods", {})
    result = set()
    for period in base["periods"]:
        label = period["label"]
        row = (legacy if typed is None else typed).get(label, {})
        if period.get("anchorMissing") or (row.get("start"), row.get("end")) != (period["start"], period["end"]):
            continue
        points = row.get("byKind", {}) if typed is not None else {row.get("kind"): row.get("point")}
        if any(kind in ("입주권", "분양권") and point and point[0] > 0 and point[1] >= 1
               for kind, point in points.items()):
            result.add((rights["area"], label))
    return result


def unique_receipts(receipts):
    return list({(r["source"], r["start"], r["end"], r["sha256"]): r for r in receipts}.values())


def combine_followup_reviews(transfers):
    grouped = {}
    for review in transfers:
        area = review["area"]
        read_followup_sales(review)
        group = grouped.setdefault(area, {"area": area, "receipts": [], "complexes": {}})
        group["receipts"].extend(review["receipts"])
        for new in review["complexes"]:
            existing = group["complexes"].get(new["id"])
            if not existing:
                group["complexes"][new["id"]] = {**new, "rows": list(new["rows"])}
            elif any(existing[key] != new[key] for key in ("name", "homes", "coordinates")):
                raise ValueError(f"Conflicting verified data for {new['id']} in {area}")
            else:
                existing["rows"].extend(new["rows"])
    return [{**entry, "receipts": unique_receipts(entry["receipts"]),
             "complexes": list(entry["complexes"].values())} for entry in grouped.values()]


def extend_companion(base_bytes, existing, transfers, anchors, rights, *, include_older=False):
    base = json.loads(base_bytes)
    digest = hashlib.sha256(base_bytes).hexdigest()
    if existing.get("version") != 1 or existing.get("baseSha256") != digest:
        raise ValueError("Existing historical observations refer to a different base asset")
    previously_older = {(row["area"], row["label"]): row for row in existing["windows"] if "olderSaleDate" in row}
    windows = [row for row in existing["windows"] if "olderSaleDate" not in row]
    published = {(row["area"], row["label"]) for row in windows}
    occupied = defaultdict(set)
    for row in windows:
        occupied[row["label"]].update(sample[0] for sample in row["sample"])
    reviewed_areas = {entry["area"] for entry in transfers}
    if not reviewed_areas <= base["areas"].keys() - {base["anchor"]}:
        raise ValueError("Reviewed sales must correspond to an existing living area other than the benchmark")
    rights_windows = published_right_windows(base, rights)
    followup = dict(existing["sources"].get("additionalOrdinary", {}))
    benchmark = dict(existing["sources"].get("additionalBenchmark", {}))
    def publish(row):
        windows.append(row)
        published.add((row["area"], row["label"]))
        occupied[row["label"]].update(sample[0] for sample in row["sample"])

    def can_retain(row):
        return ((row["area"], row["label"]) not in published | rights_windows and
                not any(site[0] in occupied[row["label"]] for site in row["sample"]))

    reviews = [(review, *read_followup_sales(review))
               for review in sorted(combine_followup_reviews(transfers), key=lambda entry: entry["area"])]
    for older in ((False, True) if include_older else (False,)):
        for review, through, sales, available in reviews:
            for row in replacement_windows(base, anchors["periods"], {**review, "through": through},
                                           sales, available, published | rights_windows, occupied, older=older):
                previous = previously_older.get((row["area"], row["label"]))
                if older and previous and previous["olderSaleDate"] > row["olderSaleDate"] and can_retain(previous):
                    publish(previous)
                    continue
                publish(row)
                for year in range(int(row["start"][:4]), int(row["end"][:4]) + 1):
                    benchmark[str(year)] = anchors["sources"][str(year)]
                name = review["area"]
                followup[name] = unique_receipts([*followup.get(name, ()), *review["receipts"]])
    for row in previously_older.values():
        if can_retain(row):
            publish(row)
    return {**existing, "windows": windows, "sources": {**existing["sources"],
            "additionalOrdinary": followup, "additionalBenchmark": benchmark}}


def gap_report(base, companion, rights):
    rights_windows = published_right_windows(base, rights)
    compound = {(row["area"], row["label"]) for row in companion["windows"]}
    periods = [period["label"] for period in base["periods"]]
    comparable = {i for i, point in enumerate(base["areas"][base["anchor"]]["points"]) if point}
    remaining = {}
    for name, area in base["areas"].items():
        visible = [i for i, label in enumerate(periods) if (area["points"] and area["points"][i]) or
                   (name, label) in compound or (name, label) in rights_windows]
        expected = set(visible)
        holes = sorted(comparable - expected)
        if holes:
            remaining[name] = {
                "leading": [periods[i] for i in holes if not visible or i < visible[0]],
                "internal": [periods[i] for i in holes if visible and visible[0] < i < visible[-1]],
                "trailing": [periods[i] for i in holes if visible and i > visible[-1]],
            }
    return {"areas": len(base["areas"]), "selectablePeriods": len(comparable),
            "counts": {kind: sum(len(row[kind]) for row in remaining.values())
                       for kind in ("leading", "internal", "trailing")}, "remaining": remaining}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=ROOT / "public/apt-tier-flow-observed-v5.json")
    parser.add_argument("--seoul-exports", type=Path, help="Official annual bangbae-YYYY.xls files for initial build")
    parser.add_argument("--anchors", type=Path, help="Verified per-window benchmark calculation and archives")
    parser.add_argument("--existing", type=Path, help="Preserve observations in a published historical companion")
    parser.add_argument("--verified-sales", type=Path, nargs="+", help="Reviewed additional ordinary sales with source receipts")
    parser.add_argument("--older-sales", action="store_true", help="Include verified older sales for windows with no ordinary sales")
    parser.add_argument("--audit", type=Path, help="Write all remaining unobserved cells by living area and period")
    parser.add_argument("--out", type=Path, default=ROOT / "public/apt-tier-flow-reviewed-history-20261220.json")
    args = parser.parse_args()
    base_bytes = args.base.read_bytes()
    base = json.loads(base_bytes)
    if args.existing:
        existing = read_json(args.existing)
        rights = read_json(RIGHTS_DATA)
        transfers = []
        if args.verified_sales and not args.anchors:
            parser.error("--verified-sales requires --anchors")
        if args.older_sales and not args.verified_sales:
            parser.error("--older-sales requires --verified-sales")
        for path in args.verified_sales or ():
            reviewed = read_json(path)
            transfers.extend(reviewed if isinstance(reviewed, list) else [reviewed])
        output = extend_companion(base_bytes, existing, transfers, read_json(args.anchors) if args.anchors else {},
                                  rights, include_older=args.older_sales)
        if transfers:
            args.out.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
            print(f"Added {len(output['windows']) - len(existing['windows'])} verified historical windows")
        if args.audit:
            args.audit.write_text(json.dumps(gap_report(base, output, rights), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return
    if not args.seoul_exports or not args.anchors or args.verified_sales or args.older_sales:
        parser.error("initial build requires --seoul-exports and --anchors, or pass --existing for a follow-up")
    anchors = read_json(args.anchors)
    seoul = read_json(SEOUL_DATA)
    gwacheon = read_json(GWACHEON_DATA)
    seoul_sales, seoul_receipts = read_seoul_sales(args.seoul_exports, seoul)
    gwacheon_sales = {c["id"]: c["rows"] for c in gwacheon["complexes"]}
    gwacheon_receipt = gwacheon["receipt"]
    windows = [
        *replacement_windows(base, anchors["periods"], seoul, seoul_sales, lambda start, end: True),
        *replacement_windows(
            base, anchors["periods"], {**gwacheon, "area": "과천", "through": "2006-02"}, gwacheon_sales,
            lambda start, end: gwacheon_receipt["start"] <= start and end <= gwacheon_receipt["end"],
        ),
    ]
    if not windows or {window["area"] for window in windows} != {"방배", "과천"}:
        raise ValueError("Missing an explicitly reviewed historical living area")
    output = {
        "version": 1,
        "baseSha256": hashlib.sha256(base_bytes).hexdigest(),
        "windows": windows,
        "sources": {
            "bangbae": {"source": seoul["source"], "archives": seoul_receipts},
            "gwacheon": gwacheon_receipt,
            "benchmark": anchors["sources"],
        },
    }
    args.out.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"Published {len(windows)} historical windows")


if __name__ == "__main__":
    main()
