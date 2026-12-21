import assert from 'node:assert/strict';
import test from 'node:test';
import legacy from '../housing/aptMarketSeoulTerrainLegacy.json';
import { readFileSync } from 'node:fs';
import evidence from '../housing/aptMarketSeoulTerrainEvidence.json';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { aptCatalogTerrainGrade } from '../housing/aptCatalogTerrain';
import { applyAptMarketSeoulTerrain } from '../housing/aptMarketSeoulTerrain';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';

test('market search and map share existing official and exact-anchor legacy terrain grades', () => {
  const map = aptCatalogMarketDirectory();
  const search = catalogAptSearchSidecar(new Set(), new Set(), '2026-12-20', new Map(), []);
  const lookup = new Map(search.directory.map(row => [row.id, row]));
  const sources = map.filter(row => row.grades[4].source === evidence.source);
  const ids = Object.keys(evidence.rows).sort();
  assert.equal(ids.length, 64);
  assert.deepEqual(sources.map(row => row.id).sort(), [...ids, ...Object.keys(legacy)].sort());
  const originalSurvey = JSON.parse(readFileSync('public/apt-catalog-terrain/seoul-survey-v1.json','utf8'));
  for (const row of sources) {
    const official = evidence.rows[row.id as keyof typeof evidence.rows] as [string, number[], number, number[], number[]] | undefined;
    const survey = official ? [official[2], official[4][2]] : originalSurvey[row.id];
    assert.ok(survey, row.id);
    assert.deepEqual(row.grades[4], aptCatalogTerrainGrade(survey), row.id);
    assert.deepEqual(lookup.get(row.id)?.grades, row.grades, row.id);
    const year = new Date(Date.now() + 9 * 3_600_000).getUTCFullYear();
    const previous = aptCatalogLocationGrades(row.homes, row.approvalDate ?? null, year, row.name, row.id);
    for (const i of [0, 2, 3]) assert.deepEqual(row.grades[i], previous[i], row.id);
    if (row.grades[1].stationDistanceMetres === undefined) assert.deepEqual(row.grades[1], previous[1], row.id);
  }
});

test('terrain fallback never overwrites sourced or numbered grades and fails closed on anchor changes', () => {
  const [id, raw] = Object.entries(evidence.rows)[0];
  const [name, point] = raw as [string, number[]];
  const empty = {grade:null};
  assert.equal(applyAptMarketSeoulTerrain(empty, id, name, point).source, evidence.source);
  assert.equal(applyAptMarketSeoulTerrain(empty, id, name + '2', point), empty);
  assert.equal(applyAptMarketSeoulTerrain(empty, id, name, [point[0] + 0.000001, point[1]]), empty);
  assert.equal(applyAptMarketSeoulTerrain(empty, '__proto__', name, point), empty);
  for (const existing of [{grade:null, score:0}, {grade:1}, {grade:null, source:'other'}]) {
    assert.equal(applyAptMarketSeoulTerrain(existing, id, name, point), existing);
  }
});

test('legacy terrain needs the accepted source anchor and identical address and household scope', () => {
  for (const [id, raw] of Object.entries(legacy)) {
    const [name,address,homes,coordinates,survey] = raw as [string,string,number,number[],number[]];
    const empty = {grade:null, score:null};
    assert.deepEqual(applyAptMarketSeoulTerrain(empty,id,name,coordinates,{address,homes}), aptCatalogTerrainGrade(survey));
    assert.equal(applyAptMarketSeoulTerrain(empty,id,name,coordinates,{address,homes:homes+1}), empty);
    assert.equal(applyAptMarketSeoulTerrain(empty,id,name,coordinates,{address:address+'-1',homes}), empty);
    assert.equal(applyAptMarketSeoulTerrain(empty,id,name,[coordinates[0]+0.00001,coordinates[1]],{address,homes}), empty);
  }
});
