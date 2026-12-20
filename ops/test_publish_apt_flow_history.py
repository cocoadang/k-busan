import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from publish_apt_flow_history import extend_companion, gap_report, read_followup_sales, read_seoul_sales


def receipt(start, end):
    return {"start": start, "end": end, "source": "https://rt.molit.go.kr/",
            "sha256": hashlib.sha256(start.encode()).hexdigest(), "rows": 2}


def proof(identifier, day):
    return {"id": identifier, "name": identifier, "homes": 400, "coordinates": [37.5, 127],
            "registrationSource": "https://www.k-apt.go.kr/", "locationSource": "https://www.juso.go.kr/",
            "rows": [[day, 80.0, 80000, 4]]}


class PublishFollowupTest(unittest.TestCase):
    def setUp(self):
        self.period = {"label": "2023-03", "start": "2022-10-01", "end": "2023-03-31"}
        self.base = {"periods": [self.period], "anchor": "benchmark",
                     "representatives": [["benchmark-id", "Benchmark", 400]],
                     "areas": {"benchmark": {"points": [[100, 2]], "sampleIndices": [[0]]},
                               "a": {"points": [None], "sampleIndices": [None]},
                               "b": {"points": [], "sampleIndices": []}}}
        self.base_bytes = json.dumps(self.base).encode()
        self.companion = {"version": 1, "baseSha256": hashlib.sha256(self.base_bytes).hexdigest(),
                          "sources": {}, "windows": []}
        self.anchors = {"periods": {"2023-03": {**self.period, "count": 2, "price": 2000}},
                        "sources": {"2022": receipt("2022-01-01", "2022-12-31"),
                                    "2023": receipt("2023-01-01", "2023-12-31")}}

    def reviewed(self, area, identifier):
        return {"area": area, "receipts": [receipt("2022-01-01", "2022-12-31"),
                                          receipt("2023-01-01", "2023-12-31")],
                "complexes": [proof(identifier, "2023-01-15")]}

    def test_matches_entire_window_and_keeps_one_area_for_the_same_complex(self):
        one = self.reviewed("a", "same-apartment")
        two = self.reviewed("b", "same-apartment")
        result = extend_companion(self.base_bytes, self.companion, [two, one], self.anchors, {})
        self.assertEqual([(row["area"], row["point"]) for row in result["windows"]], [("a", [50, 1])])
        self.assertEqual(result["sources"]["additionalBenchmark"], self.anchors["sources"])
        self.assertEqual(gap_report(self.base, result, {})["counts"]["leading"], 1)

    def test_keeps_later_rights_and_current_historical_rows(self):
        old = extend_companion(self.base_bytes, self.companion, [self.reviewed("a", "already-reviewed")], self.anchors, {})
        rights = {"area": "b", "periods": {"2023-03": {**self.period, "kind": "입주권", "point": [75, 1]}}}
        result = extend_companion(self.base_bytes, old, [self.reviewed("a", "new-a"), self.reviewed("b", "new-b")], self.anchors, rights)
        self.assertEqual(result["windows"], old["windows"])
        self.assertEqual(gap_report(self.base, result, rights)["remaining"], {})

    def test_refuses_gapped_coverage_and_unverified_window_price(self):
        review = self.reviewed("a", "new-a")
        review["receipts"][0]["end"] = "2022-12-30"
        proof = self.anchors["periods"]["2023-03"]
        _, _, available = read_followup_sales(review)
        self.assertFalse(available(proof["start"], proof["end"]))
        good = self.reviewed("a", "new-a")
        result = extend_companion(self.base_bytes, self.companion, [good], {"periods": {}}, {})
        self.assertFalse(result["windows"])

    def test_combines_exactly_matching_area_review_sources_without_counting_a_row_twice(self):
        first = self.reviewed("a", "shared")
        second = self.reviewed("a", "shared")
        second["complexes"][0]["rows"].append(["2023-01-16", 80, 84000, "5"])
        result = extend_companion(self.base_bytes, self.companion, [first, second], self.anchors, {})
        self.assertEqual([r["point"] for r in result["windows"]], [[52.5, 2]])
        self.assertEqual(len(result["sources"]["additionalOrdinary"]["a"]), 2)

    def test_reindexes_only_earlier_sales_from_the_latest_populated_six_month_span(self):
        review = self.reviewed("a", "old-a")
        review["complexes"][0]["rows"] = [
            ["2022-02-28", 80, 140000, "4"],
            ["2022-03-01", 80, 88000, "4"],
            ["2022-08-08", 80, 80000, "4"],
            ["2023-04-01", 80, 200000, "4"],
        ]
        result = extend_companion(self.base_bytes, self.companion, [review], self.anchors, {}, include_older=True)
        [row] = result["windows"]
        self.assertEqual(row["point"], [55, 2])
        self.assertEqual((row["olderSalesSince"], row["olderSaleDate"]), ("2022-03-01", "2022-08-08"))
        self.assertEqual((row["start"], row["end"], row["anchorSales"]), ("2022-10-01", "2023-03-31", 2))

    def test_accepts_any_earlier_date_with_continuous_coverage_through_the_target_window(self):
        review = self.reviewed("a", "old-a")
        review["complexes"][0]["rows"] = [["2018-09-10", 80, 80000, 4]]
        old = receipt("2018-01-01", "2021-12-31")
        review["receipts"].insert(0, old)
        result = extend_companion(self.base_bytes, self.companion, [review], self.anchors, {}, include_older=True)
        self.assertEqual([row["olderSaleDate"] for row in result["windows"]], ["2018-09-10"])
        old["end"] = "2021-12-30"
        result = extend_companion(self.base_bytes, self.companion, [review], self.anchors, {}, include_older=True)
        self.assertEqual(result["windows"], [])

    def test_same_window_sales_and_rights_take_priority_over_previously_published_older_sales(self):
        review = self.reviewed("a", "old-a")
        review["complexes"][0]["rows"] = [["2022-09-30", 80, 80000, 4]]
        old = extend_companion(self.base_bytes, self.companion, [review], self.anchors, {}, include_older=True)
        result = extend_companion(self.base_bytes, old, [self.reviewed("a", "current-a")],
                                  self.anchors, {}, include_older=True)
        [row] = result["windows"]
        self.assertNotIn("olderSaleDate", row)
        self.assertEqual(row["sample"][0][0], "current-a")
        rights = {"area": "a", "periods": {"2023-03": {**self.period, "kind": "입주권", "point": [75, 1]}}}
        result = extend_companion(self.base_bytes, old, [review], self.anchors, rights, include_older=True)
        self.assertEqual(result["windows"], [])

    def test_partial_review_preserves_an_already_verified_more_recent_fallback(self):
        licensed = self.reviewed("a", "same-complex")
        licensed["complexes"][0]["rows"] = [["2022-09-30", 80, 80000, 4]]
        recent = extend_companion(self.base_bytes, self.companion, [licensed], self.anchors, {}, include_older=True)
        licensed["complexes"][0]["rows"] = [["2022-08-12", 80, 90000, 4]]
        replayed = extend_companion(self.base_bytes, recent, [licensed], self.anchors, {}, include_older=True)
        self.assertEqual(replayed["windows"], recent["windows"])

    def test_seoul_reader_removes_canceled_duplicate_and_requires_brokerage(self):
        rows = [
            ["시군구", "계약일", "번지", "건물명", "건축년도", "계약해제일", "거래유형", "건물전용면적(㎡)", "거래금액(만원)", "층"],
            ["서초구 신원동", "20220201", "1", "단지", "2014", "", "중개거래", "80", "100000", "4"],
            ["서초구 신원동", "20220201", "1", "단지", "2014", "20220210", "중개거래", "80", "100000", "4"],
            ["서초구 신원동", "20220202", "1", "단지", "2014", "", "", "80", "110000", "4"],
            ["서초구 신원동", "20220203", "1", "단지", "2014", "", "직거래", "80", "120000", "4"],
            ["서초구 신원동", "20220204", "1", "단지", "2014", "-", "중개거래", "80", "130000", "4"],
        ]
        sheet = SimpleNamespace(ncols=len(rows[0]), nrows=len(rows), row_values=rows.__getitem__)
        book = SimpleNamespace(sheet_by_index=lambda _: sheet)
        with tempfile.TemporaryDirectory() as folder, patch.dict(sys.modules, {"xlrd": SimpleNamespace(open_workbook=lambda _: book)}):
            path = Path(folder)
            (path / "test-2022.xls").write_bytes(b"public export")
            sales, _ = read_seoul_sales(path, {"through": "2022-12", "from": "2022-01", "legalArea": "서초구 신원동",
                                               "complexes": [{"id": "known", "legalLot": "1", "tradeName": "단지",
                                                              "built": 2014}]}, filename_prefix="test")
        self.assertEqual(sales["known"], {("2022-02-04", 80.0, 130000, "4")})
