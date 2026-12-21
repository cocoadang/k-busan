import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SchoolEnrollmentNote, RepresentativeSchoolDetail } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { aptMapRadar } from '../housing/aptMapRadar';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptRankedOfficialSchoolExterior } from '../housing/aptRankedOfficialSchoolExterior';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';

test('ranked school perimeter fills reach both map and finder; 0m is geometry, not a verified safe crossing', () => {
  const rows = aptCatalogMarketDirectory();
  const search = new Map(catalogAptSearchSidecar(new Set(), new Set(), '2026-12-21', new Map(), []).directory.map(row=>[row.id,row]));
  for (const [id, metres, score] of [
    ['A41183807',0,8], ['A41183811',229.727,7],
    ['catalog-f7b5c9ec64a3b81a954c0996',0,8], ['catalog-ccc3bad252e374e230e41690',29.955,8],
    ['catalog-18c3847a0058ca3b2d195f93',1.632,8], ['catalog-a77e9bb1aa1177f369a66bde',6.367,8],
    ['catalog-53dad14d0562a4f68b302333',228.628,7], ['catalog-90b4e8c79f021b82f94d0020',28.862,8],
    ['catalog-88d27fbbb2b56884d16496bb',71.278,8], ['catalog-be6c807b8e8b78441baccc9b',12.117,8],
    ['catalog-c7544eac20fb20c346187d09',673.481,2],
  ] as const) {
    const row = rows.find(point=>point.id===id)!;
    const grade = row.grades[5], notice = row.schoolEnrollment2027;
    assert.equal(grade.distanceBasis,'boundary');
    assert.equal(grade.schoolDistanceMetres,metres);
    assert.equal(grade.score,score);
    assert.equal(grade.crossings,undefined);
    assert.equal(grade.adjacentSchool,undefined);
    assert.deepEqual(search.get(id)?.grades[5],grade);
    assert.deepEqual(aptMapRadar(row,2026)[5],grade);
    const walk = {grade:5,score:10,distanceBasis:'walk',crossings:0} as const;
    assert.equal(aptRankedOfficialSchoolExterior(walk,id,notice,row.outline,row.outlineSource),walk);
    const empty = {grade:null,score:null};
    assert.equal(aptRankedOfficialSchoolExterior(empty,id,notice,[],row.outlineSource),empty);
    assert.ok(notice && notice.coverage!=='split-zone');
    assert.equal(aptRankedOfficialSchoolExterior(empty,id,{...notice,school:{id:'other',name:notice.school.name}},row.outline,row.outlineSource),empty);
    if (notice.coverage==='residential-buildings') {
      assert.equal(aptRankedOfficialSchoolExterior(empty,id,{...notice,buildings:notice.buildings.slice(1)},row.outline,row.outlineSource),empty);
    }
    if (id==='A41183807') {
      const note = renderToStaticMarkup(createElement(SchoolEnrollmentNote,{notice,representative:grade}));
      assert.doesNotMatch(note,/130m|대표점/);
      const detail = renderToStaticMarkup(createElement(RepresentativeSchoolDetail,{notice,grade}));
      assert.match(detail,/직선거리 0m/);
    }
  }
});
