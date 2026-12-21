import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogHwaseong2027SchoolNotice, hwaseong2027SchoolNoticeUrl } from '../housing/aptCatalogHwaseong2027SchoolNotice';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptMapDisplaysSchoolNotice } from '../housing/aptSchoolEnrollmentNotice';

test('seven exact Hwaseong housing rows carry official 2027 school names and known building scope', () => {
  const all=aptCatalogMarketDirectory();
  const rows=all.filter(row=>row.schoolEnrollment2027?.noticeUrl===hwaseong2027SchoolNoticeUrl);
  assert.deepEqual(rows.map(row=>row.id).sort(),["catalog-18c3847a0058ca3b2d195f93","catalog-5e40fc484ca774c66b0e045a","catalog-9e4f36d61c3ae69716f8dfd8","catalog-a4e53e69ede680c54a207493","catalog-a77e9bb1aa1177f369a66bde","catalog-ccc3bad252e374e230e41690","catalog-eb4e71791459f42194d2d62e"]);
  const byId=Object.fromEntries(rows.map(row=>[row.id,row]));
  for (const [id,schoolId,buildings] of [["catalog-5e40fc484ca774c66b0e045a","B000004167",[431,432,433,434,435,436,437,438]],["catalog-18c3847a0058ca3b2d195f93","B000004169",null],["catalog-a4e53e69ede680c54a207493","B000024674",[101,102,103]],["catalog-a77e9bb1aa1177f369a66bde","B000004171",null],["catalog-ccc3bad252e374e230e41690","B000004167",[441,442,443,444,445,446,447,448,449,450,451,452,453,454]],["catalog-eb4e71791459f42194d2d62e","B000024655",[101,102,103,104]],["catalog-9e4f36d61c3ae69716f8dfd8","B000024674",[1401,1402,1403,1404,1405,1406,1407,1408]]] as const) {
    const row=byId[id];
    const n=row.schoolEnrollment2027;
    assert.ok(n && n.coverage !== 'split-zone');
    assert.equal(n.school.id,schoolId);
    assert.deepEqual(n.buildings??null,buildings);
    assert.equal(n.academicYear,2027);
    assert.equal(n.assignmentOnly,true);
    assert.equal(n.displayDistance,undefined);
    assert.equal(n.boundaryDistance,undefined);
    assert.equal(aptMapDisplaysSchoolNotice(n,row.marketOnly),true);
    const distances = {
      'catalog-18c3847a0058ca3b2d195f93': [1.632,8,'boundary'],
      'catalog-a77e9bb1aa1177f369a66bde': [6.367,8,'boundary'],
      'catalog-ccc3bad252e374e230e41690': [29.955,8,'boundary'],
      'catalog-5e40fc484ca774c66b0e045a': [52.492,8,'center'],
      'catalog-a4e53e69ede680c54a207493': [415.61,5,'center'],
      'catalog-eb4e71791459f42194d2d62e': [229.134,7,'boundary'],
      'catalog-9e4f36d61c3ae69716f8dfd8': [59.226,8,'center'],
    } as const;
    const metric=row.grades[5];
    assert.deepEqual([metric.schoolDistanceMetres,metric.score,metric.distanceBasis],distances[id]);
    assert.equal(aptCatalogHwaseong2027SchoolNotice(id,row.name,row.address,row.homes+1),undefined);
    assert.equal(aptCatalogHwaseong2027SchoolNotice(id,row.name,row.address+' 2차',row.homes),undefined);
    assert.equal(aptCatalogHwaseong2027SchoolNotice(id,row.name+' 2차',row.address,row.homes),undefined);
  }
  const solbit=byId['catalog-5e40fc484ca774c66b0e045a'];
  assert.equal(solbit.schoolEnrollment2027?.addressJoinUrl,'https://www.jachilaw.com/common/lawview.asp?group=GG-HS2&FileName=1-08-02-00-101-20260227');
  assert.match(solbit.schoolEnrollment2027?.addressJoinReference ?? '',/동탄2동 3통/);
  assert.equal(aptCatalogHwaseong2027SchoolNotice(solbit.id,'동탄나루마을신도브래뉴','경기도 화성시 동탄구 동탄반석로 41 (반송동)',809),undefined);
});
