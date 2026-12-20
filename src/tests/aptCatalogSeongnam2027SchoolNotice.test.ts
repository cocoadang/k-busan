import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SchoolEnrollmentNote } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { aptCatalogSeongnam2027SchoolNotice, seongnam2027SchoolNoticeUrl } from '../housing/aptCatalogSeongnam2027SchoolNotice';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptMapDisplaysSchoolNotice } from '../housing/aptSchoolEnrollmentNotice';

test('the exact 29 Seongnam final school names change display metadata only', () => {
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
    assert.equal(row.grades[5]?.score,null);
    assert.equal(aptMapDisplaysSchoolNotice(n,row.marketOnly),true);
    assert.equal(aptMapDisplaysSchoolNotice(n,false),false);
    assert.equal(aptCatalogSeongnam2027SchoolNotice(row.id,row.name,row.address+'!',row.homes),undefined);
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
