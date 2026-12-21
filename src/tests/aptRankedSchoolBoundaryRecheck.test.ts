import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import evidence from '../housing/aptRankedSchoolBoundaryRecheck.20261221.odbl.json';

test('rechecked school sites use only matching current district and campus outlines',()=>{
  const rows=aptCatalogMarketDirectory(new Date('2026-12-21T22:05:00+09:00'));
  const after=aptCatalogMarketDirectory(new Date('2027-03-01T00:00:00+09:00'));
  assert.equal(Object.keys(evidence.records).length,7);
  for(const [id,ev] of Object.entries(evidence.records)){
    const grade=rows.find(r=>r.id===id)?.grades[5];
    assert.equal(grade?.schoolDistanceMetres,ev.metres,id);
    assert.equal(grade?.distanceBasis,'boundary',id);
    assert.equal(grade?.source,ev.source,id);
    assert.ok(typeof grade.score==='number' && grade.score<=8,id);
    assert.notEqual(after.find(r=>r.id===id)?.grades[5].source,ev.source,id);
  }
});

test('office-authored joint or building splits choose a representative only on matched compound identity',()=>{
  const before=aptCatalogMarketDirectory(new Date('2026-12-21T22:05:00+09:00'));
  const d2027=aptCatalogMarketDirectory(new Date('2027-03-01T00:00:00+09:00'));
  const expired=aptCatalogMarketDirectory(new Date('2028-03-01T00:00:00+09:00'));
  for (const [id,metres,basis] of [
    ['catalog-b63fede45de22b7d91445a74',230.893,'boundary'],
    ['catalog-4362fcc3f876458dcdc4761f',204.895,'center'],
  ] as const){
    for(const rows of [before,d2027]){
      const row=rows.find(r=>r.id===id)!;
      assert.equal(row.grades[5].schoolDistanceMetres,metres,id);
      assert.equal(row.grades[5].distanceBasis,basis,id);
    }
    assert.notEqual(expired.find(r=>r.id===id)?.grades[5].schoolDistanceMetres,metres,id);
  }
});

test('Uiwang written zones verify entire compounds; touching is never declared a safe crossing',()=>{
  for(const day of ['2026-12-21T22:05:00+09:00','2027-03-01T00:00:00+09:00']){
    const rows=aptCatalogMarketDirectory(new Date(day));
    for(const [id,m] of [
      ['catalog-b7bc088606950ebad1723836',17.38],
      ['catalog-01f47fe26e43f2e28c37f820',52.298],
      ['catalog-e370fd4fe9e7459fa1fbafe8',0],
    ] as const){
      const grade=rows.find(r=>r.id===id)?.grades[5];
      assert.equal(grade?.schoolDistanceMetres,m,id);
      assert.equal(grade?.distanceBasis,'boundary',id);
      assert.ok(typeof grade.score==='number' && grade.score<=8,id);
      assert.equal(grade.crossings,undefined,id);
    }
    assert.equal(rows.find(r=>r.id==='catalog-f4450b03b41e4485e51f0f0b')?.grades[5].score??null,null);
  }
});
