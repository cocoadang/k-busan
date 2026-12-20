"""Reproduce the published Apgujeong benchmark for the reviewed historical windows."""

import argparse
import json
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlencode

from publish_apt_flow_history import ROOT, read_json, read_seoul_sales


# The three Shin Hyundai phases form one verified management identity, A13511004.
APGUJEONG_ALIASES = {
    "A13511004": (("426", "신현대9차", 1982), ("433", "신현대11차", 1983), ("434", "신현대12차", 1982)),
    "catalog-41841e89aed422deb3836011": (("397", "미성2차", 1987),),
    "reb-11680100050362": (("490", "한양1차(영동한양)", 1977),),
}
THROUGH = "2013-06"


def extract_anchor_windows(base, sales):
    anchor = base["areas"]["압구정"]
    result = {}
    for i, period in enumerate(base["periods"]):
        label, start, end = (period[key] for key in ("label", "start", "end"))
        if label > THROUGH or period.get("anchorMissing"):
            continue
        price, published_count = anchor["points"][i]
        if price != 100 or not anchor["sampleIndices"][i]:
            raise ValueError(f"Missing published Apgujeong reference: {label}")
        peaks, count = [], 0
        for j in anchor["sampleIndices"][i]:
            identity, _, homes = base["representatives"][j]
            rows = [row for row in sales[identity] if start <= row[0] <= end]
            if not rows:
                raise ValueError(f"No matching Apgujeong trades for {label}: {identity}")
            peak = max(Decimal(row[2]) / Decimal(str(row[1])) for row in rows)
            peaks.append((peak, homes))
            count += len(rows)
        if count != published_count:
            raise ValueError(f"Apgujeong transaction count changed in {label}: {count} versus {published_count}")
        weighted = sum(peak * homes for peak, homes in peaks) / sum(homes for _, homes in peaks)
        value = float(weighted) if i in anchor.get("fallbackPeriods", ()) else round(weighted)
        result[label] = {"start": start, "end": end, "price": value, "count": count}
    if not result:
        raise ValueError("No verified historical Apgujeong windows")
    return result


def source_link(year):
    params = urlencode({"sggCd": "11680", "bjdong10Cd": "11000", "selectGubun": 1, "rnCd": "",
                        "bldgGbn": "AP", "rightGbnGrp": "RTMS", "startDate": f"{year}0101", "endDate": f"{year}1231"})
    return f"https://land.seoul.go.kr/land/rtms/getRtmsTransactionList.do?{params}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=ROOT / "public/apt-tier-flow-observed-v5.json")
    parser.add_argument("--seoul-exports", required=True, type=Path, help="Original gangnam-11000-YYYY.xls files")
    parser.add_argument("--out", required=True, type=Path, help="Private benchmark audit for publish_apt_flow_history.py")
    args = parser.parse_args()
    review = {"through": THROUGH, "legalArea": "강남구 압구정동", "complexes": [
        {"id": identity, "legalLot": lot, "tradeName": name, "built": year}
        for identity, aliases in APGUJEONG_ALIASES.items() for lot, name, year in aliases
    ]}
    sales, receipts = read_seoul_sales(args.seoul_exports, review, filename_prefix="gangnam-11000")
    sources = {year: {"url": source_link(year), **receipt} for year, receipt in receipts.items()}
    periods = extract_anchor_windows(read_json(args.base), sales)
    args.out.write_text(json.dumps({"sources": sources, "periods": periods}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Verified {len(periods)} Apgujeong benchmark windows")


if __name__ == "__main__":
    main()
