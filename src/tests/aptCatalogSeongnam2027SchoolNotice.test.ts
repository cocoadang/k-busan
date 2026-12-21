import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SchoolEnrollmentNote } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { aptCatalogSeongnam2027SchoolNotice, seongnam2027SchoolNoticeUrl } from '../housing/aptCatalogSeongnam2027SchoolNotice';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptMapRadar } from '../housing/aptMapRadar';
import { aptRankedSeongnamSchool } from '../housing/aptRankedSeongnamSchool';
import { aptMapDisplaysSchoolNotice } from '../housing/aptSchoolEnrollmentNotice';

const boundaryScores: Record<string, readonly [number, number]> = {
  'catalog-b459d74bbad049433d2758a8': [123.309,8],
  'catalog-64d083b9f93d4a4bf9ed690b': [106.108,8],
  'catalog-e15a6d39f857a8318bb46fae': [30.098,8],
  'catalog-aa59aef395c56404a4c6eb7c': [10.529,8],
  'catalog-76e820cfd14d0dc5a1a9d79e': [135.010,8],
  'catalog-1e919067ebbcf599f1e6c236': [16.135,8],
  'catalog-7f81596b40234136a609a91a': [10.978,8],
  'catalog-a366663a8276ef94d810ca74': [14.588,8],
  'catalog-e2ddd16e3b4100c1e81c079a': [143.822,8],
  'catalog-5bf75a94dc94fc8ea5adffc6': [261.907,7],
  'catalog-ed78c49d69c46d7835adb94c': [261.476,7],
  'catalog-1038496135c545adcf57f729': [610.844,3],
  'catalog-d59e00e7dd8baf43e995d59e': [216.719,7],
  'catalog-464a0da1df25049941072417': [72.348,8],
  'catalog-042492df51741fe6c0e7e863': [38.574,8],
  'catalog-4f99483ac50b7beee7799446': [154.510,8],
  'catalog-eb90c76bb06d03403a07e642': [185.412,8],
  'catalog-ce233c5cd74b93996561fa71': [437.485,4],
  'catalog-363f79b7db6549153033b23d': [32.267,8],
  'catalog-3ef9ad13b11e28dc617bc8b5': [163.517,8],
  'catalog-9ed99a8655b7f7606ad150c9': [51.289,8],
  'catalog-a8afbd8fbee1fee5b08a5e18': [563.810,3],
  'catalog-e30fda3b1d3b4dc050eceb2f': [104.019,8],
  'catalog-f18b53877dc3747472872049': [46.437,8],
  'catalog-a3ba7b12c25d82260c2642ca': [7.465029,8],
  'catalog-34ab74455c5a68975a382c54': [0.216643,8],
};

const centerScores: Record<string, readonly [number, number]> = {
  'catalog-06725136f7db14613c1632ef': [386.177,5],
  'catalog-485a9785cf22ce370652f5bf': [13.567,8],
};

test('the exact 29 Seongnam final school assignments do not imply distance without reviewed geometry', () => {
  const expected = ["catalog-042492df51741fe6c0e7e863","catalog-06725136f7db14613c1632ef","catalog-1038496135c545adcf57f729","catalog-1e919067ebbcf599f1e6c236","catalog-34ab74455c5a68975a382c54","catalog-363f79b7db6549153033b23d","catalog-3ef9ad13b11e28dc617bc8b5","catalog-464a0da1df25049941072417","catalog-485a9785cf22ce370652f5bf","catalog-4f99483ac50b7beee7799446","catalog-5bf75a94dc94fc8ea5adffc6","catalog-64d083b9f93d4a4bf9ed690b","catalog-76e820cfd14d0dc5a1a9d79e","catalog-7f81596b40234136a609a91a","catalog-9ed99a8655b7f7606ad150c9","catalog-a366663a8276ef94d810ca74","catalog-a3ba7b12c25d82260c2642ca","catalog-a8afbd8fbee1fee5b08a5e18","catalog-aa59aef395c56404a4c6eb7c","catalog-b459d74bbad049433d2758a8","catalog-ce233c5cd74b93996561fa71","catalog-d59e00e7dd8baf43e995d59e","catalog-e15a6d39f857a8318bb46fae","catalog-e2ddd16e3b4100c1e81c079a","catalog-e30fda3b1d3b4dc050eceb2f","catalog-eb90c76bb06d03403a07e642","catalog-ed78c49d69c46d7835adb94c","catalog-f18b53877dc3747472872049","catalog-f7b5c9ec64a3b81a954c0996"];
  const catalog = aptCatalogMarketDirectory();
  const rows = catalog.filter(row=>aptCatalogSeongnam2027SchoolNotice(row.id,row.name,row.address,row.homes));
  assert.deepEqual(rows.map(row=>row.id).sort(),expected);
  for (const row of rows) {
    const n = row.schoolEnrollment2027;
    assert.ok(n && n.coverage === 'whole-verified-compound');
    assert.equal(n.noticeUrl,seongnam2027SchoolNoticeUrl);
    assert.equal(n.academicYear,2027);
    assert.equal(n.assignmentOnly,true);
    assert.equal(n.boundaryDistance,undefined);
    assert.equal(n.displayDistance,undefined);
    const expectedBoundary = row.id === 'catalog-f7b5c9ec64a3b81a954c0996' ? [0,8] : boundaryScores[row.id];
    const expectedDistance = expectedBoundary ?? centerScores[row.id];
    assert.equal(row.grades[5]?.score,expectedDistance?.[1] ?? null);
    assert.equal(row.grades[5]?.schoolDistanceMetres,expectedDistance?.[0]);
    if (centerScores[row.id]) assert.equal(row.grades[5].distanceBasis,'center');
    if (expectedBoundary) {
      assert.equal(row.grades[5].distanceBasis,'boundary');
      assert.match(row.grades[5].label ?? '', /직선거리/);
      const map = aptMapRadar(row,2026,{access:{school:[n.school.name,900,'way/123','boundary',null]}});
      assert.deepEqual(map[5],row.grades[5]);
      const empty = {grade:null,score:null};
      assert.equal(aptRankedSeongnamSchool(empty,row.id,n,[],row.outlineSource),empty);
      assert.equal(aptRankedSeongnamSchool(empty,row.id,n,row.outline,row.outlineSource==='osm' ? 'vworld' : 'osm'),empty);
      assert.equal(aptRankedSeongnamSchool(empty,row.id,{...n,school:{...n.school,id:'other'}},row.outline,row.outlineSource),empty);
      const current = {grade:5,score:10,crossings:0};
      assert.equal(aptRankedSeongnamSchool(current,row.id,n,row.outline,row.outlineSource),current);
    }
    assert.equal(aptMapDisplaysSchoolNotice(n,row.marketOnly),true);
    assert.equal(aptMapDisplaysSchoolNotice(n,false),false);
    assert.equal(aptCatalogSeongnam2027SchoolNotice(row.id,row.name,row.address+'!',row.homes),undefined);
  }
  for (const id of ['catalog-a3ba7b12c25d82260c2642ca','catalog-34ab74455c5a68975a382c54']) {
    const row = rows.find(r=>r.id===id)!;
    assert.equal(row.grades[5].score,8);
    assert.deepEqual(aptMapRadar(row,2026)[5],row.grades[5]);
  }
  for (const id of ['catalog-c7544eac20fb20c346187d09','catalog-b5e2d5e0eff83791a6439669']) {
    const rejected = catalog.find(row=>row.id===id);
    assert.ok(rejected);
    assert.equal(aptCatalogSeongnam2027SchoolNotice(id,rejected.name,rejected.address,rejected.homes),undefined);
  }
  const a2 = rows.find(row=>row.id==='catalog-a8afbd8fbee1fee5b08a5e18')?.schoolEnrollment2027;
  assert.ok(a2 && a2.coverage !== 'split-zone');
  assert.equal(a2.school.id,'B000003746');
  const markup = renderToStaticMarkup(createElement(SchoolEnrollmentNote,{notice:a2}));
  assert.match(markup,/신백현초등학교/);
  assert.match(markup,/교육지원청 통학구역 안내/);
  assert.doesNotMatch(markup,/직선거리|통학로|점수/);
});
