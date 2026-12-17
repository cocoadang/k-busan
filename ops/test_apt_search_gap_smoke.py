import unittest
from copy import deepcopy

from apt_search_gap_smoke import verify_apt_search_gap_receipts

ID = "A42374401"
SALE = ["2026-08-31", 59.9858, 121500, 9]
OLDER = ["2026-08-14", 59.9933, 114000, 2]
CITATION = {"source": "MOLIT", "reference": "https://rt.molit.go.kr/pt/xls/xls.do", "observedOn": "2026-12-07"}
FILE = {"file": "official.csv", "sha256": "a" * 64}
RECEIPT = {**CITATION, **FILE, "recordNo": 35051}
WITNESS = {**CITATION, "files": {"1": FILE},
           "complexes": {ID: {"rows": [[*SALE, "1", 35051], [*OLDER, "1", 41652]]}}}


class AptSearchGapSmoke(unittest.TestCase):
    def setUp(self):
        self.payload = {"directory": [{"id": ID}], "months": ["202609", "202610", "202611", "202612"],
                        "prices": {}, "fallbackPrices": {ID: SALE}, "fallbackPriceEvidence": {ID: RECEIPT}}

    def test_any_approved_older_row_can_pass_not_fixed_to_latest_amount(self):
        verify_apt_search_gap_receipts(self.payload, WITNESS)
        self.payload["fallbackPrices"][ID] = OLDER
        self.payload["fallbackPriceEvidence"][ID] = {**RECEIPT, "recordNo": 41652}
        verify_apt_search_gap_receipts(self.payload, WITNESS)

    def test_existing_recent_or_older_baseline_wins_without_archive_provenance(self):
        self.payload["fallbackPriceEvidence"] = {}
        self.payload["fallbackPrices"][ID] = ["2026-09-01", 59.0, 109900, 3]
        verify_apt_search_gap_receipts(self.payload, WITNESS)
        self.payload["fallbackPrices"] = {}
        self.payload["prices"][ID] = [["2026-12-21", 59.0, 115000, 4]]
        verify_apt_search_gap_receipts(self.payload, WITNESS)

    def test_empty_eligible_result_or_false_receipt_blocks_promotion(self):
        missing = deepcopy(self.payload)
        missing["fallbackPrices"] = {}
        with self.assertRaisesRegex(RuntimeError, "no eligible sale"):
            verify_apt_search_gap_receipts(missing, WITNESS)
        self.payload["fallbackPriceEvidence"][ID] = {**RECEIPT, "recordNo": 1}
        with self.assertRaisesRegex(RuntimeError, "does not match"):
            verify_apt_search_gap_receipts(self.payload, WITNESS)

    def test_receipt_cannot_mask_a_recent_sale_or_mislabel_the_month(self):
        contradiction = deepcopy(self.payload)
        contradiction["prices"][ID] = [["2026-11-21", 59, 116000, 4]]
        with self.assertRaisesRegex(RuntimeError, "incorrectly overrides"):
            verify_apt_search_gap_receipts(contradiction, WITNESS)
        self.payload["months"].append("202608")
        with self.assertRaisesRegex(RuntimeError, "mislabeled"):
            verify_apt_search_gap_receipts(self.payload, WITNESS)
