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
