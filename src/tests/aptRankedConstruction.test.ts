import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptRankedConstructionGrade } from '../housing/aptReviewedConstruction';

test('reviewed construction evidence is applied to the exact market/search identity only until the recheck date', () => {
  const ids = [
    ['2cd284bfdb2e5ddac15ab4d4','2030-01-01'],
    ['598ce860ac986c697efa8996','2028-07-01'],
    ['1dc98fa28ce385c20c430641','2027-12-01'],
    ['ac34d79510a8d843bcd11809','2027-03-01'],
    ['cf9c5d99f0e9099a8923b3d9','2029-08-01'],
  ] as const;
  const asOf = new Date('2026-12-21T09:00:00+09:00');
  const rows = aptCatalogMarketDirectory(asOf);
  const empty = {grade:null,score:null};
  for (const [suffix, expiry] of ids) {
    const row = rows.find(x => x.id === 'catalog-'+suffix);
    assert.ok(row, suffix);
    assert.equal(row.grades[3].score, 10);
    assert.match(row.grades[3].label ?? '', /입주 예정$/);
    assert.match(row.grades[3].source ?? '', /^https:/);
    assert.equal(row.approvalDate ?? null, null);
    for (const drift of [{address:row.address+'-1'}, {coordinates:[1,2]}, {outlineSource:'osm'}, {homes:800}, {approvalDate:'2026-12-21'}]) {
      assert.equal(aptRankedConstructionGrade(empty, {...row,...drift}, asOf), empty);
    }
    const cutoff = new Date(expiry+'T00:00:00+09:00');
    assert.equal(aptRankedConstructionGrade(empty,row,new Date(cutoff.getTime()-1)).score,10);
    assert.equal(aptRankedConstructionGrade(empty,row,cutoff),empty);
    const approved = {grade:1,score:0,source:'https://example.com/approved'};
    assert.equal(aptRankedConstructionGrade(approved,row,asOf),approved);
  }
});
