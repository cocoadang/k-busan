import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {flowChange,flowPointAt,flowRanking,flowRelative,tierFlowAsset,unpackTierFlow} from '../housing/aptTierFlow';

const data=unpackTierFlow(JSON.parse(readFileSync('public'+tierFlowAsset,'utf8')));
const last=data.periods.length-1;
test('six-month windows cover verified months and never fill absent regions',()=>{
  assert.equal(data.version,4);
  assert.equal(data.anchor,'압구정');
  assert.ok(data.periods.length>=83);
  assert.equal(data.periods[0].label,'2006-06');
  assert.ok(data.periods[last].label>='2026-11');
  for (const [i,p] of data.periods.entries()) {
    const start=new Date(p.start+'T00:00:00Z'), end=new Date(p.end+'T00:00:00Z');
    assert.equal((end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth(),5);
    assert.equal(start.getUTCDate(),1);
    assert.equal(new Date(end.getTime()+86_400_000).getUTCDate(),1);
    assert.match(p.coverage ?? '',/^서울(?:·경기)?(?:·인천)?$/);
    if(i>0)assert.ok(p.label>data.periods[i-1].label);
  }
  assert.equal(data.periods[0].tradeMethodUnknown,true);
  assert.ok(!data.periods[last].tradeMethodUnknown);
  assert.ok(flowPointAt(data.areas['과천'],last));
  assert.ok(flowRanking(data,last).length>=138);
  assert.equal(data.periods[0].coverage,'서울·경기·인천');
  assert.equal(data.periods[last].coverage,'서울·경기·인천');
  assert.ok(Object.values(data.areas).some(a=>a.region==='인천' && flowPointAt(a,0)));
  assert.ok(Object.values(data.areas).some(a=>a.region==='인천' && flowPointAt(a,last)));
  assert.ok(flowPointAt(data.areas['대화·주엽'],0));
  assert.ok(flowPointAt(data.areas['부천상동역'],0));
  assert.ok(flowPointAt(data.areas['송도센트럴파크'],last));
});
test('each index ranks observed top representatives and allows the selected cohort to change',()=>{
  let dynamic=false;
  for(const a of Object.values(data.areas)) {
    dynamic ||= new Set(a.periodSamples?.filter(Boolean).map(row=>JSON.stringify(row))).size>1;
    a.points.forEach((point,i)=>{
      const sample=a.periodSamples?.[i];
      if(!point) { assert.ok(!sample); return; }
      assert.ok(sample && sample.length>=1 && sample.length<=5);
      assert.ok(sample.every(([id,name,homes])=>id && name && homes>=400));
      assert.equal(new Set(sample.map(([id])=>id)).size,sample.length);
      assert.ok(point[0]>0 && Number.isInteger(point[1]) && point[1]>=sample.length);
    });
  }
  assert.ok(dynamic);
  for(let i=0;i<=last;i++) {
    const ranking=flowRanking(data,i), anchor=ranking.find(row=>row.name===data.anchor);
    assert.equal(anchor?.relative,100);
    assert.ok(ranking.every((r,pos)=>!pos||r.price<=ranking[pos-1].price));
    const observed=ranking.flatMap(r=>(r.area.periodSamples?.[i] ?? []).map(([id])=>id));
    assert.equal(new Set(observed).size,observed.length,'repeated complex across two living areas');
  }
  assert.equal(flowRelative(undefined,5000),null);
  assert.equal(flowRelative(3000,6000),50);
  assert.equal(flowChange(data.areas['압구정'],data.areas['압구정'],0,last),0);
});
