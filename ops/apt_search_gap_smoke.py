"""Check audited Apt search receipts on an existing deployment candidate."""

import json
import math
from datetime import date
from pathlib import Path

FIXTURE = Path(__file__).resolve().parents[1] / "src/housing/aptVerifiedSearchGapSales.20261207.json"


def valid_search_sale(row):
    if not isinstance(row, list) or len(row) != 4:
        return False
    contract, area, amount, floor = row
    try:
        exact_day = isinstance(contract, str) and date.fromisoformat(contract).isoformat() == contract
    except ValueError:
        return False
    return (exact_day and type(area) in (float, int) and math.isfinite(area) and 40 <= area <= 60
            and type(amount) is int and amount > 0 and type(floor) is int)


def verify_apt_search_gap_receipts(payload, evidence=None):
    """Dynamic check: any eligible stored baseline wins, otherwise check the selected receipt.

    If every archived row is superseded or withdrawn, deployment stops for review instead
    of requiring the cancelled transaction to reappear or calling the gap filled.
    """
    if evidence is None:
        evidence = json.loads(FIXTURE.read_text(encoding="utf-8"))
    ids = {complex_.get("id") for complex_ in payload.get("directory", [])}
    covered = evidence["complexes"]
    fallbacks = payload.get("fallbackPrices", {})
    receipts = payload.get("fallbackPriceEvidence", {})
    search_months = set(payload.get("months", []))
    for id_ in covered:
        if id_ not in ids:
            raise RuntimeError(f"Audited Apt search complex is missing: {id_}")
        recent = any(valid_search_sale(row) for row in payload.get("prices", {}).get(id_, []))
        receipt = receipts.get(id_)
        if recent:
            if receipt is not None:
                raise RuntimeError(f"Archive incorrectly overrides a recent Apt sale: {id_}")
            continue
        sale = fallbacks.get(id_)
        if not valid_search_sale(sale):
            raise RuntimeError(f"Audited Apt search gap still has no eligible sale: {id_}")
        if receipt is None:
            continue  # The normal saved older result can supersede the entire supplement.
        if sale[0][:7].replace("-", "") in search_months:
            raise RuntimeError(f"Current search month was mislabeled as an older archive sale: {id_}")
        for row in covered[id_]["rows"]:
            contract, area, amount, floor, file_id, record = row
            source = evidence["files"][file_id]
            expected = {
                "source": evidence["source"], "reference": evidence["reference"], "observedOn": evidence["observedOn"],
                "file": source["file"], "sha256": source["sha256"], "recordNo": record,
            }
            if sale == [contract, area, amount, floor] and receipt == expected:
                break
        else:
            raise RuntimeError(f"Apt archive price/receipt does not match the checked official row: {id_}")
