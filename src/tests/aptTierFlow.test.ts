import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {flowChange,flowRanking,flowRelative,tierFlowAsset,type TierFlow} from '../housing/aptTierFlow';

const data=JSON.parse(readFileSync('public'+tierFlowAsset,'utf8')) as TierFlow;
test('flow compares the same verified household-weighted cohort in every complete period',()=>{
  assert.equal(data.anchor,'압구정');
  assert.deepEqual(data.periods.map(p=>p.label),['2025-06','2025-09','2025-12','2026-03','2026-06','2026-09','2026-11']);
  for (const p of data.periods) {
    const start=new Date(p.start+'T00:00:00Z');
    const end=new Date(p.end+'T00:00:00Z');
    assert.equal((end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth(),5);
    assert.equal(start.getUTCDate(),1);
    const next=new Date(end.getTime()+86_400_000);
    assert.equal(next.getUTCDate(),1);
  }
  const rows=Object.values(data.areas);
  assert.equal(rows.length,104);
  assert.equal(rows.filter(a=>a.points.length).length,81);
  const homes=new Set<string>();
  for (const a of rows) {
    if (!a.points.length) { assert.equal(a.sample.length,0); continue; }
    assert.equal(a.points.length,data.periods.length);
    assert.ok(a.sample.length >= (a.total===1?1:2) && a.sample.length<=a.total);
    for (const [id,n,count] of a.sample) {
      assert.ok(n && count>=400);
      assert.ok(!homes.has(id),id);homes.add(id);
    }
    for (const [p,n] of a.points) assert.ok(p>0&&Number.isInteger(p)&&Number.isInteger(n)&&n>=a.sample.length);
  }
  assert.deepEqual(data.areas['압구정'].sample.map(x=>x[1]),['압구정신현대','미성2차']);
});
test('period ordering, missing data, and same-period anchor are preserved',()=>{
  for (let index=0;index<data.periods.length;index++) {
    const rows=flowRanking(data,index);
    assert.equal(rows.length,81);
    assert.equal(rows.find(r=>r.name===data.anchor)?.relative,100);
    assert.ok(rows.every((r,i)=>!i||r.price<=rows[i-1].price));
    assert.ok(!rows.some(r=>r.name==='광운대'));
  }
  assert.equal(flowRelative(undefined as unknown as number,5000),null);
  assert.equal(flowRelative(3000,6000),50);
  assert.equal(flowChange(data.areas['압구정'],data.areas['압구정'],0,6),0);
  assert.equal(flowChange(data.areas['광운대'],data.areas['압구정'],0,6),null);
});
