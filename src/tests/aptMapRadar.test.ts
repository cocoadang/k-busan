import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { aptMapRadar } from '../housing/aptMapRadar';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { aptCatalogTerrainGrade } from '../housing/aptCatalogTerrain';
import { readAptLocationScore } from '../housing/aptLocationScores';

test('use explicit API facts when a reviewed market-only complex has no facts shard', () => {
  const complex = { id: 'catalog-ffffffffffffffffffffffff', name: '아크로삼성', homes: 419, approvalDate: '2025-02-14',
    marketOnly:true, grades: aptCatalogLocationGrades(419, '2025-02-14', 2026, '아크로삼성') };
  assert.deepEqual(aptMapRadar(complex, 2026).map(readAptLocationScore), [7, null, 1, 10, null, null]);
  const planned = {...complex, approvalDate:null, grades:aptCatalogLocationGrades(419, null, 2026,'아크로삼성')};
  assert.equal(readAptLocationScore(aptMapRadar(planned,2026)[3]), null);
});

test('supplemental score remains distance-only and age or school absence is not assigned 0', () => {
  const complex = { id:'catalog-000000000000000000000000', name:'테스트', homes:0, marketOnly:true, grades:[] };
  const school = ['서울테스트초', 120, 'https://www.openstreetmap.org/way/123'] as const;
  const grades = aptMapRadar(complex,2026, {school:[...school], access:{station:['테스트 1번 출구',300,'456','boundary',null]}});
  assert.deepEqual(grades.map(readAptLocationScore),[0,8,null,null,null,8]);
  assert.equal(grades[5].distanceBasis,'boundary');
});

test('new terrain records are valid, do not replace earlier survey records, and include both catalog and operating IDs', () => {
  const from = (file:string) => JSON.parse(readFileSync('public/apt-catalog-terrain/'+file+'.json','utf8'));
  const original=from('seoul-survey-v1'), additions=from('seoul-survey-dec09-supplement');
  assert.equal(Object.keys(additions).length,14);
  for (const [id,row] of Object.entries(additions)) {
    assert.match(id,/^(?:catalog-[a-f0-9]{24}|A\d{8})$/);
    assert.ok(!Object.hasOwn(original,id) && aptCatalogTerrainGrade(row));
  }
});
