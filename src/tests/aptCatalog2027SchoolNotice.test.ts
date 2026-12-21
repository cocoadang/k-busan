import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalog2027SchoolNotice, aptCatalogJointSchoolNotice } from '../housing/aptCatalog2027SchoolNotice';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';

test('official school display evidence scores only when the perimeter and assignment also qualify', () => {
  const published = aptCatalogMarketDirectory().filter(row => row.schoolEnrollment2027?.coverage !== 'split-zone' && row.schoolEnrollment2027?.displayDistance);
  assert.deepEqual(published.map(row=>row.id).sort(), ["A41183807","A41183811","catalog-0a1a50b16aa54329d12f0c61","catalog-148a6424fcd5684323df9661","catalog-223079372b32ea23086a7d9c","catalog-40839329775509ae6c1f1ae8","catalog-53dad14d0562a4f68b302333","catalog-5c58251d0b616cf9aba0c1c4","catalog-626a2b64642e86b230f8154a","catalog-76fa049172b1fdc2d48cd749","catalog-79273606ecd64ef93120a810","catalog-84e7f30c21c8fae6cfded37d","catalog-88d27fbbb2b56884d16496bb","catalog-8c25e605e08734a772babf0b","catalog-90b4e8c79f021b82f94d0020","catalog-be6c807b8e8b78441baccc9b","catalog-c7544eac20fb20c346187d09","catalog-d35b52cc764d974aa408cd27"]);
  for (const row of published) {
    const notice = row.schoolEnrollment2027;
    assert.ok(notice && notice.coverage !== 'split-zone');
    assert.equal(notice.academicYear, 2027);
    assert.equal(notice.assignmentOnly,true);
    assert.ok(notice.displayDistance);
    assert.equal(notice.boundaryDistance,undefined);
    assert.equal(typeof row.grades[5]?.score, 'number');
    assert.equal(row.grades[5].distanceBasis,'boundary');
    if (row.id === 'catalog-0a1a50b16aa54329d12f0c61') {
      assert.equal(row.grades[5].schoolDistanceMetres,8.084);
      assert.equal(row.grades[5].score,8);
    }
    assert.equal(aptCatalog2027SchoolNotice(row.id, row.address+' 수정', row.homes),undefined);
    assert.equal(aptCatalog2027SchoolNotice(row.id, row.address, row.homes+1, row.roadAddress),undefined);
    if (!row.address) {
      assert.equal(aptCatalog2027SchoolNotice(row.id, '', row.homes),undefined);
      assert.equal(aptCatalog2027SchoolNotice(row.id, '', row.homes, '다른 주소'),undefined);
      assert.equal(aptCatalog2027SchoolNotice(row.id, '', row.homes, row.roadAddress)?.noticeUrl,notice.noticeUrl);
    }
  }
  const m9 = published.find(row=>row.id==='A41183807')?.schoolEnrollment2027;
  assert.ok(m9 && m9.coverage !== 'split-zone');
  assert.deepEqual([m9.displayDistance?.basis, m9.displayDistance?.metres], ['representative-points',130]);
});

test('joint zones retain both choices and only validated whole-compound geometry enters the score', () => {
  const rows = aptCatalogMarketDirectory(new Date('2026-12-21T22:05:00+09:00')).filter(row=>row.catalogJointSchool2027);
  assert.deepEqual(rows.map(row=>row.id).sort(), ["catalog-5b693594d444e85b51194bf1","catalog-c0c6b388a518471fe27a71d3"]);
  for (const row of rows) {
    const n = row.catalogJointSchool2027;
    assert.ok(n);
    assert.equal(n.academicYear,2027);
    assert.equal(n.distanceBasis,'mapped-boundaries');
    assert.equal(n.options.length,2);
    assert.equal(n.representativeByDistanceId,n.options[0].id);
    assert.ok(n.options[0].metres < n.options[1].metres);
    assert.equal(row.schoolEnrollment2027,undefined);
    assert.equal(row.grades[5]?.score, row.id==='catalog-c0c6b388a518471fe27a71d3' ? 6 : null);
    assert.equal(aptCatalogJointSchoolNotice(row.id,row.address,row.homes+1),undefined);
  }
});

test('the newer Alpha1 final names 보평초 without overwriting its separately registered Alpha2 neighbor', () => {
  const rows = aptCatalogMarketDirectory();
  const alpha1 = rows.find(row=>row.id==='catalog-c7544eac20fb20c346187d09')?.schoolEnrollment2027;
  const alpha2 = rows.find(row=>row.id==='catalog-a8afbd8fbee1fee5b08a5e18');
  assert.ok(alpha1 && alpha1.coverage !== 'split-zone');
  assert.equal(alpha1.school.id,'B000003743');
  assert.equal(alpha1.displayDistance?.metres,673.481);
  assert.ok(alpha2);
  const alpha2Notice = alpha2.schoolEnrollment2027;
  assert.ok(alpha2Notice && alpha2Notice.coverage !== 'split-zone');
  assert.equal(alpha2Notice.school.id,'B000003746');
  assert.equal(alpha2Notice.displayDistance,undefined);
});
