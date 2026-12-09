import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {flowChange,flowPointAt,flowRanking,flowRelative,tierFlowAsset,type TierFlow} from '../housing/aptTierFlow';

const data=JSON.parse(readFileSync('public'+tierFlowAsset,'utf8')) as TierFlow;
test('the timeline uses equivalent six-month windows without filling geographic gaps',()=>{
  assert.equal(data.version,2);
  assert.equal(data.anchor,'압구정');
  assert.equal(data.periods.length,19);
  assert.equal(data.periods[0].label,'2022-06');
  assert.equal(data.periods[18].label,'2026-11');
  for (const [i,p] of data.periods.entries()) {
    const start=new Date(p.start+'T00:00:00Z');
    const end=new Date(p.end+'T00:00:00Z');
    assert.equal((end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth(),5);
    assert.equal(start.getUTCDate(),1);
    assert.equal(new Date(end.getTime()+86_400_000).getUTCDate(),1);
    assert.equal(p.coverage,i<12?'서울':'서울·경기');
    if(i>0)assert.ok(p.label>data.periods[i-1].label);
  }
  assert.equal(flowPointAt(data.areas['과천'],0),null);
  assert.ok(flowPointAt(data.areas['과천'],18));
  const rows=Object.values(data.areas);
  assert.equal(rows.length,104);
  assert.equal(rows.filter(a=>flowPointAt(a,18)).length,80);
  const homes=new Set<string>();
  for (const a of rows) {
    if (!a.points.length) { assert.equal(a.sample.length,0); continue; }
    assert.equal(a.points.length,data.periods.length);
    assert.ok(a.sample.length >= (a.total===1?1:2) && a.sample.length<=a.total);
    for (const [id,n,count] of a.sample) {
      assert.ok(n && count>=400);
      assert.ok(!homes.has(id),id);homes.add(id);
    }
    for (const point of a.points) if(point) {
      const [p,n]=point;
      assert.ok(p>0&&Number.isInteger(p)&&Number.isInteger(n)&&n>=a.sample.length);
    }
  }
  assert.deepEqual(data.areas['압구정'].sample.map(x=>x[1]),['압구정신현대','미성2차']);
});
test('rank series are calculated only from observed prices and the same-period anchor',()=>{
  for (let index=0;index<data.periods.length;index++) {
    const rows=flowRanking(data,index);
    assert.ok(rows.length>0);
    assert.equal(rows.find(r=>r.name===data.anchor)?.relative,100);
    assert.ok(rows.every((r,i)=>!i||r.price<=rows[i-1].price));
    assert.ok(!rows.some(r=>r.name==='광운대'||r.name==='정자'));
  }
  assert.equal(flowRelative(undefined,5000),null);
  assert.equal(flowRelative(3000,6000),50);
  assert.equal(flowChange(data.areas['압구정'],data.areas['압구정'],0,18),0);
  assert.equal(flowChange(data.areas['정자'],data.areas['압구정'],0,18),null);
});
