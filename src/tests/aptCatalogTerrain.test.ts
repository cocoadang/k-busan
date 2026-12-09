import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { aptCatalogTerrainGrade, useSupplementalAptTerrain } from '../housing/aptCatalogTerrain';

test('official terrain observations fill missing grades without overriding existing evidence', () => {
  assert.equal(aptCatalogTerrainGrade([2.5, 10])?.score, 10);
  assert.equal(aptCatalogTerrainGrade([10.01, 12])?.score, 6);
  for (const row of [null, [], [null, 10], ['2', 10], [4, 9], [-1, 20]]) assert.equal(aptCatalogTerrainGrade(row), undefined);
  const existing = {grade: null, score: 0};
  const observed = aptCatalogTerrainGrade([5, 10]);
  assert.equal(useSupplementalAptTerrain(existing, observed), existing);
  assert.equal(useSupplementalAptTerrain({grade: null}, observed), observed);
});

test('published terrain observations have unique and valid complex identifiers', () => {
  const observations = JSON.parse(readFileSync('public/apt-catalog-terrain/seoul-survey-v1.json', 'utf8'));
  const { points } = JSON.parse(readFileSync('public/apt-catalog-points/20261209.json', 'utf8'));
  const keys = Object.keys(observations);
  assert.equal(keys.filter(id => Object.hasOwn(points, id)).length, 77);
  assert.equal(keys.filter(id => !Object.hasOwn(points, id)).length, 988);
  for (const [id, data] of Object.entries(observations)) {
    assert.match(id, /^(?:catalog-[a-f0-9]{24}|A\d{8})$/);
    assert.ok(aptCatalogTerrainGrade(data), id);
  }
});
