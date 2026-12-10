import json
import unittest
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
FILLED = PUBLIC / 'apt-tier-flow-filled-v5.json'
OLD = PUBLIC / 'apt-tier-flow-v5.json'

@unittest.skipUnless(FILLED.is_file(), 'optional flow asset is not built')
class TestFilledFlowAsset(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(FILLED.read_text())
        cls.old=json.loads(OLD.read_text())
        cls.window={p['label']:i for i,p in enumerate(cls.data['periods'])}

    def test_windows_and_existing_data(self):
        self.assertEqual(self.data['anchor'],'압구정')
        self.assertEqual([p['label'] for p in self.old['periods']],list(self.window))
        for zone, old in self.old['areas'].items():
            new=self.data['areas'][zone]
            for t in new.get('fallbackPeriods',[]):
                self.assertFalse((old['points'] or [None]*len(self.window))[t])
            # Explicit later exact-identity/selector edits affect four areas;
            # ordinary comparison values everywhere else cannot drift.
            if zone in ('수내','오리','신동탄','광교'):
                continue
            for t,previous in enumerate(old['points']):
                if previous is not None:
                    self.assertEqual(previous,new['points'][t],(zone,t))

    def test_empty_periods_are_verified_same_window_single_peaks(self):
        anchor=self.data['areas']['압구정']
        jan=self.window['2006-01']; feb=self.window['2006-02']; jun=self.window['2014-06']
        self.assertTrue(self.data['periods'][jan].get('anchorMissing'))
        self.assertIsNone(anchor['points'][jan])
        self.assertIn(feb,anchor['fallbackPeriods'])
        self.assertEqual(anchor['points'][feb],[100,1])
        member=self.data['representatives'][anchor['sampleIndices'][feb][0]]
        self.assertEqual(member,['reb-11680100050362','한양1차(영동한양)',936])
        for zone in ('과천','둔촌','백석','부천시청역','송도센트럴파크','주안역','시민공원역'):
            self.assertIn(jun,self.data['areas'][zone]['fallbackPeriods'])
        ids={q[0] for q in self.data['representatives']}
        self.assertTrue(ids.isdisjoint(('catalog-eb4e71791459f42194d2d62e','catalog-8febe5b5eda21ff0a04399de')))
        self.assertIn('catalog-9e4f36d61c3ae69716f8dfd8',ids)
        for area in self.data['areas'].values():
            for i in area.get('fallbackPeriods',[]):
                self.assertGreater(area['points'][i][0],0)
                self.assertGreater(area['points'][i][1],0)
                self.assertEqual(len(area['sampleIndices'][i]),1)
                self.assertGreaterEqual(self.data['representatives'][area['sampleIndices'][i][0]][2],400)

if __name__=='__main__':unittest.main()
