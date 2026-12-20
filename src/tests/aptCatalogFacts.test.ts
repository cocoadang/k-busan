import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { aptCatalogLocationGrades, type AptCatalogFacts } from '../housing/aptCatalogFacts';

test('official household and approval facts cover all collected Seoul and Gyeonggi records without filling unverified scores', () => {
  const all = new Map<string, AptCatalogFacts>();
  for (const hex of '0123456789abcdef') {
    const rows = JSON.parse(readFileSync('public/apt-catalog-facts/20261208/' + hex + '.json', 'utf8')) as Record<string,AptCatalogFacts>;
    for (const [key,value] of Object.entries(rows)) {
      assert.match(key, new RegExp('^' + hex + '[a-f0-9]{23}$'));
      assert.ok(!all.has(key));
      assert.match(value[6] ?? '', /^\d{4}-\d{2}-\d{2}$/);
      all.set(key,value);
    }
  }
  assert.equal(all.size,8780);
  assert.equal([...all.values()].filter(row=>row[5] === null).length,4);
  const confirmed = aptCatalogLocationGrades(1230,'2024-08-01',2026);
  assert.deepEqual(confirmed.map(x=>x.score),[null,null,4,10,null,null]);
  assert.deepEqual(aptCatalogLocationGrades(null,'2027-01-01',2026).map(x=>x.score),Array(6).fill(null));
  assert.equal(aptCatalogLocationGrades(50,'1990-01-01',2026)[2].score,0);
  assert.equal(aptCatalogLocationGrades(482,'2010-01-01',2026,'과천힐스테이트')[0].score,8);
  assert.equal(aptCatalogLocationGrades(482,'2020-01-01',2026,'과천힐스테이트')[0].score,9);
});
