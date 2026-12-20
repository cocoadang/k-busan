"""Publish reviewed ordinary-sale samples for blank periods of the observed Flow asset."""

import argparse
import hashlib
import json
from collections import defaultdict
from datetime import date
from pathlib import Path

from apt_flow_historical_stock import HistoricalRepresentative, historical_observation, historical_sample


ROOT = Path(__file__).resolve().parents[1]
SEOUL_DATA = Path(__file__).with_name("apt-flow-historical-bangbae.json")
GWACHEON_DATA = Path(__file__).with_name("apt-flow-historical-gwacheon-200602.json")
FIRST_YEAR = 2006


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_seoul_sales(folder, review, *, filename_prefix="bangbae"):
    import xlrd

    keys = {(c["legalLot"], c["tradeName"], str(c["built"])): c["id"] for c in review["complexes"]}
    sales, receipts = defaultdict(set), {}
    for year in range(FIRST_YEAR, int(review["through"][:4]) + 1):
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
            if not complex_id or row["계약해제일"] not in ("", "-") or row["거래유형"] == "직거래":
                continue
            area = float(row["건물전용면적(㎡)"])
            price = int(row["거래금액(만원)"].replace(",", ""))
            if area >= 59 and price > 0:
                sales[complex_id].add((day, area, price, row["층"]))
        receipts[str(year)] = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "rows": sheet.nrows - 1}
    if any(not sales[c["id"]] for c in review["complexes"]):
        raise ValueError("At least one reviewed complex has no independently matching Seoul sale")
    return sales, receipts


def replacement_windows(base, anchors, review, sales, available):
    area_name = review["area"]
    area = base["areas"][area_name]
    anchor = base["areas"][base["anchor"]]
    for index, period in enumerate(base["periods"]):
        label, start, end = (period[key] for key in ("label", "start", "end"))
        if label > review["through"] or not available(start, end) or area["points"][index]:
            continue
        if not anchor["points"][index]:
            continue
        proof = anchors[label]
        anchor_sales = anchor["points"][index][1]
        if (start, end, anchor_sales) != (proof["start"], proof["end"], proof["count"]):
            raise ValueError(f"Benchmark receipt disagrees with the published window: {label}")
        already_profiled = {
            base["representatives"][key][0]
            for item in base["areas"].values()
            if item["sampleIndices"]
            for key in item["sampleIndices"][index] or ()
        }
        candidates = []
        for complex_row in review["complexes"]:
            key = complex_row["id"]
            if key in already_profiled:
                continue
            rows = [row for row in sales[key] if start <= row[0] <= end]
            if not rows:
                continue
            candidates.append(HistoricalRepresentative(
                key, complex_row["name"], complex_row["homes"], tuple(complex_row["coordinates"]),
                max(row[2] / row[1] for row in rows), len(rows),
            ))
        selected = historical_sample(candidates)
        if selected:
            (price, sales_count), sample = historical_observation(selected)
            yield {
                "area": area_name, "label": label, "start": start, "end": end, "anchorSales": anchor_sales,
                "point": [round(100 * price / proof["price"], 4), sales_count], "sample": sample,
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=ROOT / "public/apt-tier-flow-observed-v5.json")
    parser.add_argument("--seoul-exports", required=True, type=Path, help="Official annual bangbae-YYYY.xls files")
    parser.add_argument("--anchors", required=True, type=Path, help="Verified per-window benchmark calculation and archives")
    parser.add_argument("--out", type=Path, default=ROOT / "public/apt-tier-flow-reviewed-history-20261220.json")
    args = parser.parse_args()
    base_bytes = args.base.read_bytes()
    base = json.loads(base_bytes)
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
