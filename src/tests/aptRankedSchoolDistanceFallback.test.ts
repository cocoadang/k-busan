import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptMapRadar } from '../housing/aptMapRadar';
import seed from '../housing/aptRankedSchoolDistanceFallback.20261221.json';

test('school proximity fallbacks change the exact eligible school axis only, never a legal assignment',()=>{
  const rows=aptCatalogMarketDirectory(new Date('2026-12-21T22:57:00+09:00'));
  assert.equal(rows.length,253);
  assert.equal(Object.keys(seed.rows).length,48);
  const fallback=rows.filter(r=>r.grades[5].schoolDistanceReference);
  assert.equal(fallback.length,48);
  assert.equal(rows.filter(r=>r.grades[5].score===null).length,0);
  for(const x of fallback){
    const evidence=seed.rows[x.id as keyof typeof seed.rows];
    const grade=x.grades[5];
    assert.equal(grade?.schoolDistanceMetres, Math.min(...evidence.options.map(y=>y.metres)), x.id);
    assert.ok(typeof grade.score==='number' && grade.score>=0 && grade.score<=(evidence.mode==='touching-geometry'?10:8),x.id);
    assert.equal(grade.crossings,undefined,x.id);
    assert.equal(x.schoolEnrollment2027,undefined,x.id);
    assert.equal(aptMapRadar(x,2026)[5].schoolDistanceReference,grade.schoolDistanceReference,x.id);
  }
  for(const id of ['catalog-35698bbd1e40feca6acdfe99','catalog-dff26b1009bb70c593983e5f','catalog-640b38f5bf67d0fd900fa6f7']){
    const s=rows.find(r=>r.id===id)?.grades[5];
    assert.equal(s?.schoolDistanceMetres,0,id);
    assert.equal(s?.score,10,id);
    assert.equal(s?.grade,5,id);
  }
  for(const id of ['A14207202','A13402002']){
    const x=rows.find(r=>r.id===id)!;
    assert.equal(x.outlineSource,undefined,id);
    assert.equal(x.grades[5].distanceBasis,'center',id);
    assert.match(x.grades[5].label??'',/단지 기준점/,id);
  }
  const after=aptCatalogMarketDirectory(new Date('2027-03-01T00:00:00+09:00'));
  assert.equal(after.filter(x=>x.grades[5].schoolDistanceReference).length,0);
});
