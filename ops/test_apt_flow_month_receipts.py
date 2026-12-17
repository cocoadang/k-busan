from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from apt_flow_month_receipts import (
    REGIONS, SOURCE, affected_windows, flow_receipts, rolled_months,
    selects_partition, source_in_window, window_months,
)

class FlowReceiptsTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)
        self.file='seoul-molit-nov.csv'
        original=b'original unfiltered archived export'
        (self.path/self.file).write_bytes(original)
        self.receipt={
            'file':self.file,'region':'서울','month':'2026-11','start':'2026-11-01','end':'2026-11-30',
            'retrievedAt':'2027-01-02T15:30:00+09:00','url':SOURCE,'sha256':sha256(original).hexdigest(),
            'queryScope':'province_all_districts_unfiltered','dataset':'apartment_ordinary_sale',
            'officialTotal':12,
        }
        fake_clock=patch('apt_flow_month_receipts.datetime',wraps=datetime)
        self.addCleanup(fake_clock.stop)
        mocked=fake_clock.start()
        mocked.now.return_value=datetime(2027,1,4,tzinfo=timezone.utc)

    def test_verified_recent_complete_snapshot_replaces_whole_month(self):
        manifest,_=flow_receipts(self.path,[self.receipt])
        self.assertTrue(selects_partition(manifest,self.file,'서울','2026-11-23'))
        self.assertFalse(selects_partition(manifest,'old-seoul-file','서울','2026-11-23'))
        self.assertTrue(selects_partition(manifest,'old-seoul-file','서울','2026-10-29'))
        # Late cancellation/price correction belongs to the fresh whole partition.
        old=[('old-seoul-file','서울','2026-11-23',900),('old-seoul-file','서울','2026-11-25',800),
             ('old-seoul-file','서울','2026-10-29',700)]
        revised=[(self.file,'서울','2026-11-25',820)]  # canceled 23rd row absent; revised 25th.
        selected=[(d,p) for f,r,d,p in old+revised if selects_partition(manifest,f,r,d)]
        self.assertEqual(selected,[('2026-10-29',700),('2026-11-25',820)])
        labels=['2026-10','2026-11','2026-12','2027-01','2027-02','2027-03','2027-04','2027-05']
        self.assertEqual(affected_windows('2026-11',labels),labels[1:-1])

    def test_partial_unverified_future_and_ambiguous_receipts_rejected(self):
        for delta in ({'sha256':'0'*64},{'officialTotal':True},{'start':'2026-11-02'},
                      {'queryScope':'district'},{'retrievedAt':'2026-12-30T23:59:00+09:00'},
                      {'retrievedAt':'2027-01-30T15:30:00+09:00'},
                      {'retrievedAt':'2027-01-02T15:30:00'},{'file':'../export.csv'}):
            with self.subTest(delta=delta), self.assertRaises(ValueError):
                flow_receipts(self.path,[{**self.receipt,**delta}])
        with self.assertRaises(ValueError):
            flow_receipts(self.path,[self.receipt,self.receipt])

    def test_rolls_only_when_all_regions_and_six_months_are_proven(self):
        months=set(window_months('2026-12')+window_months('2027-01'))
        receipts={(r,m):{'month':m} for r in REGIONS for m in months}
        self.assertEqual(rolled_months(receipts),['2026-12','2027-01'])
        del receipts['인천','2027-01']
        self.assertEqual(rolled_months(receipts),['2026-12'])
        self.assertEqual(len(source_in_window(receipts,'2026-12')),18)
        del receipts['서울','2026-07']
        self.assertEqual(rolled_months(receipts),[])

if __name__=='__main__':
    unittest.main()
