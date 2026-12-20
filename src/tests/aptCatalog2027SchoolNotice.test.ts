import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalog2027SchoolNotice } from '../housing/aptCatalog2027SchoolNotice';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';

test('four supplemental catalog rows carry official school evidence without adding a school score', () => {
  const published = aptCatalogMarketDirectory().filter(row => row.schoolEnrollment2027);
  assert.deepEqual(published.map(row=>row.id).sort(), ["A41183807","A41183811","catalog-53dad14d0562a4f68b302333","catalog-90b4e8c79f021b82f94d0020"]);
  for (const row of published) {
    const notice = row.schoolEnrollment2027;
    assert.ok(notice && notice.coverage !== 'split-zone');
    assert.equal(notice.academicYear, 2027);
    assert.equal(notice.assignmentOnly,true);
    assert.ok(notice.displayDistance);
    assert.equal(notice.boundaryDistance,undefined);
    assert.equal(row.grades[5]?.score,null);
    assert.equal(aptCatalog2027SchoolNotice(row.id, row.address+' 수정', row.homes),undefined);
    assert.equal(aptCatalog2027SchoolNotice(row.id, row.address, row.homes+1),undefined);
  }
  const m9 = published.find(row=>row.id==='A41183807')?.schoolEnrollment2027;
  assert.ok(m9 && m9.coverage !== 'split-zone');
  assert.deepEqual([m9.displayDistance?.basis, m9.displayDistance?.metres], ['representative-points',130]);
});
