import assert from 'node:assert/strict';
import test from 'node:test';
import evidence from '../housing/aptMarketSeoulTerrainEvidence.json';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { aptCatalogTerrainGrade } from '../housing/aptCatalogTerrain';
import { applyAptMarketSeoulTerrain } from '../housing/aptMarketSeoulTerrain';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';

test('market search and map share the same 61 official terrain grades', () => {
  const map = aptCatalogMarketDirectory();
  const search = catalogAptSearchSidecar(new Set(), new Set(), '2026-12-20', new Map(), []);
  const lookup = new Map(search.directory.map(row => [row.id, row]));
  const sources = map.filter(row => row.grades[4].source === evidence.source);
  const ids = Object.keys(evidence.rows).sort();
  assert.equal(ids.length, 61);
  assert.deepEqual(sources.map(row => row.id).sort(), ids);
  for (const row of sources) {
    const [, , metres, , latest] = evidence.rows[row.id as keyof typeof evidence.rows] as [string, number[], number, number[], number[]];
    assert.deepEqual(row.grades[4], aptCatalogTerrainGrade([metres, latest[2]]), row.id);
    assert.deepEqual(lookup.get(row.id)?.grades, row.grades, row.id);
    const year = new Date(Date.now() + 9 * 3_600_000).getUTCFullYear();
    assert.deepEqual(row.grades.slice(0, 4), aptCatalogLocationGrades(row.homes, row.approvalDate ?? null, year, row.name, row.id).slice(0, 4), row.id);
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
