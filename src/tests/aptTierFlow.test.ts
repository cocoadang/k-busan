import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {flowChange,fullWindowStart,flowPointAt,flowRanking,flowRelative,tierFlowAsset,tierFlowHistoricalReviewAsset,poreonRightsAsset,unpackTierFlow,unpackTierFlowWithHistory,withPoreonFlowRights} from '../housing/aptTierFlow';

const data=unpackTierFlow(JSON.parse(readFileSync('public'+tierFlowAsset,'utf8')));
const last=data.periods.length-1;

test('reviewed substitutes fill only empty historical windows with the same verified benchmark',async()=>{
  const raw=readFileSync('public'+tierFlowAsset,'utf8');
  const review=JSON.parse(readFileSync('public'+tierFlowHistoricalReviewAsset,'utf8'));
  const result=await unpackTierFlowWithHistory(raw,review);
  const feb=result.periods.findIndex(p=>p.label==='2006-02');
  const september=result.periods.findIndex(p=>p.label==='2012-09');
  assert.deepEqual(result.areas.과천.points[feb],[48.9726,1]);
  assert.deepEqual(result.areas.과천.periodSamples?.[feb],[['historical-4129010900-7-1983','과천주공4단지',1110]]);
  assert.deepEqual(result.areas.방배.points[september],[60.4183,16]);
  assert.deepEqual(result.areas.방배.periodSamples?.[september]?.map(row=>row[1]),[
    '래미안방배아트힐','방배경남','방배신동아','방배삼익','방배임광1·2차',
  ]);
  for(const [name,area] of Object.entries(data.areas)) {
    area.points.forEach((point,i)=>{
      if(point) {
        assert.deepEqual(result.areas[name].points[i],point);
        assert.deepEqual(result.areas[name].periodSamples?.[i],area.periodSamples?.[i]);
      }
    });
  }
  assert.equal(flowPointAt(result.areas.과천,0),null);
  assert.deepEqual(await unpackTierFlowWithHistory(raw+'\n',review),data);
  const changed={...review,windows:[{...review.windows[0],anchorSales:-1}]};
  assert.deepEqual(await unpackTierFlowWithHistory(raw,changed),data);
});

test('an earlier ordinary sale keeps its contract date and cannot use a date within or after the requested window',async()=>{
  const raw=readFileSync('public'+tierFlowAsset,'utf8');
  const published=JSON.parse(readFileSync('public'+tierFlowHistoricalReviewAsset,'utf8'));
  const window=published.windows.find((row:{area:string;label:string})=>row.area==='과천' && row.label==='2008-06');
  const index=data.periods.findIndex(period=>period.label===window.label);
  const result=await unpackTierFlowWithHistory(raw,{...published,windows:[window]});
  assert.equal(flowPointAt(data.areas.과천,index),null);
  assert.deepEqual(result.areas.과천.olderSalePeriods?.[index],{saleDate:'2007-07-21',since:'2007-02-14'});
  assert.deepEqual(result.areas.과천.periodSamples?.[index],[['reb-41290100007447','과천주공8단지',1400]]);
  for (const olderSaleDate of [window.start,'2007-02-30','2008-07-01']) {
    const invalid={...published,windows:[{...window,olderSaleDate}]};
    assert.deepEqual(await unpackTierFlowWithHistory(raw,invalid),data);
  }
});

test('short reference windows and complete six-month windows cover verified actual sales',()=>{
  assert.equal(data.version,5);
  assert.equal(data.anchor,'압구정');
  assert.ok(data.periods.length>=88);
  assert.equal(data.periods[0].label,'2006-01');
  assert.equal(fullWindowStart(data),5);
  assert.equal(data.periods[fullWindowStart(data)].label,'2006-06');
  assert.ok(data.periods[last].label>='2026-11');
  for (const [i,p] of data.periods.entries()) {
    const start=new Date(p.start+'T00:00:00Z'), end=new Date(p.end+'T00:00:00Z');
    assert.equal((end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth(),p.months-1);
    assert.equal(p.months,i<5?i+1:6);
    if(i<5) assert.equal(p.start,'2006-01-01');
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
  assert.ok(Object.values(data.areas).some(a=>a.region==='인천' && flowPointAt(a,fullWindowStart(data))));
  assert.equal(data.periods[0].anchorMissing,true);
  assert.ok((data.periods[0].observedSales ?? 0)>0);
  assert.equal(flowRanking(data,0).length,0);
  assert.ok(Object.values(data.areas).some(a=>a.region==='인천' && flowPointAt(a,last)));
  assert.ok(flowPointAt(data.areas['대화·주엽'],fullWindowStart(data)));
  assert.ok(flowPointAt(data.areas['부천상동역'],fullWindowStart(data)));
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
    assert.equal(anchor?.relative,data.periods[i].anchorMissing?undefined:100);
    assert.ok(ranking.every((r,pos)=>!pos||r.price<=ranking[pos-1].price));
    const observed=ranking.flatMap(r=>(r.area.periodSamples?.[i] ?? []).map(([id])=>id));
    assert.equal(new Set(observed).size,observed.length,'repeated complex across two living areas');
  }
  assert.equal(flowRelative(undefined,5000),null);
  assert.equal(flowRelative(3000,6000),50);
  assert.equal(flowChange(data.areas['압구정'],data.areas['압구정'],fullWindowStart(data),last),0);
});

test('the previously blank gaps have source-backed ordinary-sale observations',()=>{
  for(const zone of ['방배','둔촌','방이','수내','오리','의왕시청','고촌','인천터미널역','인천가좌역','검암역']){
    assert.ok(flowPointAt(data.areas[zone],last),zone);
  }
  assert.ok(!data.areas['고양장항']?.points[last]);
  const phases=data.areas['방이'].periodSamples?.[last] ?? [];
  assert.ok(phases.length>=2);
  assert.equal(new Set(phases.map(([id])=>id)).size,phases.length);
});

test('recovered indices use one same-window representative and preserve existing unrelated observations',()=>{
  const previous=unpackTierFlow(JSON.parse(readFileSync('public/apt-tier-flow-v5.json','utf8')));
  assert.deepEqual(data.periods.map(p=>p.label),previous.periods.map(p=>p.label));
  const updatedSelections=new Set(['수내','오리','신동탄','광교']);
  const seen=new Set<string>();
  let recovered=0;
  for (const [name,area] of Object.entries(data.areas)) {
    for (const i of area.fallbackPeriods ?? []) {
      assert.ok(!seen.has(name+'/'+i)); seen.add(name+'/'+i);
      assert.ok(flowPointAt(area,i));
      assert.equal(area.periodSamples?.[i]?.length,1);
      assert.ok(!previous.areas[name]?.points[i]);
    }
    for (const [i,p] of (previous.areas[name]?.points ?? []).entries()) {
      if (!p && area.points[i]) recovered++;
      if (p && !updatedSelections.has(name)) {
        assert.deepEqual(area.points[i],p,`${name} ${data.periods[i].label}`);
      }
    }
  }
  assert.ok(recovered>=300);
  const june2014=data.periods.findIndex(p=>p.label==='2014-06');
  for (const name of ['둔촌','과천','백석','부천시청역']) {
    assert.ok(data.areas[name].fallbackPeriods?.includes(june2014),name);
  }
  assert.equal(data.periods[1].anchorMissing,undefined);
  assert.equal(data.areas.압구정.points[1]?.[0],100);
  assert.ok(data.periods[0].anchorMissing);
});

test('extra older housing matches do not replace previously published index values',()=>{
  const previous=unpackTierFlow(JSON.parse(readFileSync('public/apt-tier-flow-filled-v5.json','utf8')));
  assert.deepEqual(data.periods,previous.periods);
  for(const [name,area] of Object.entries(previous.areas)) {
    for(const [i,point] of area.points.entries()) {
      if(point) assert.deepEqual(data.areas[name]?.points[i],point,`${name} ${data.periods[i].label}`);
    }
  }
  const june2014=data.periods.findIndex(p=>p.label==='2014-06');
  const area=data.areas['석바위시장역'];
  assert.ok(flowPointAt(area,june2014));
  assert.ok(area.fallbackPeriods?.includes(june2014));
  assert.deepEqual(area.periodSamples?.[june2014]?.map(([id,,households])=>[id,households]),[['reb-28177120095494',1696]]);
  assert.equal(flowPointAt(data.areas['가락'],june2014),null);
  assert.ok(flowPointAt(data.areas['가락'],last));
});


test('official Poreon rights fill the same ordinary gap without changing other indices or labels',()=>{
  const raw=JSON.parse(readFileSync('public'+poreonRightsAsset,'utf8'));
  const enriched=withPoreonFlowRights(data,raw);
  const i=(label:string)=>data.periods.findIndex(p=>p.label===label);
  const prior=data.areas['둔촌'], dun=enriched.areas['둔촌'];
  assert.equal(enriched.areas.압구정,data.areas.압구정);
  assert.equal(enriched.areas['고덕'],data.areas['고덕']);
  for(const month of ['2020-06','2021-12','2022-12']){
    assert.equal(flowPointAt(dun,i(month)),null);
  }
  for(const month of ['2022-03','2025-12','2026-03']){
    assert.equal(dun.rightPeriods?.[i(month)],'입주권');
    assert.equal(dun.periodSamples?.[i(month)]?.[0]?.[0],'A10021122');
    assert.ok(flowPointAt(dun,i(month)));
  }
  assert.deepEqual(dun.points[i('2026-06')],prior.points[i('2026-06')]);
  assert.equal(dun.rightPeriods?.[i('2026-06')],undefined);
  const misdated={...raw,periods:{'2022-03':{...raw.periods['2022-03'],start:'2022-01-01'}}};
  assert.equal(withPoreonFlowRights(data,misdated),data);
});

test('separate right types remain supplemental to the ordinary-sale series and do not bypass benchmark provenance',()=>{
  const revision='a'.repeat(64);
  const base={...data,revision};
  const i=(label:string)=>data.periods.findIndex(p=>p.label===label);
  const low=i('2022-03'), normal=i('2026-06');
  const row=(j:number)=>({start:data.periods[j].start,end:data.periods[j].end,
    byKind:{'입주권':[65,3] as [number,number], '분양권':[55,2] as [number,number]}});
  const raw={area:'둔촌' as const,sample:['A10021122','올림픽파크 포레온',12032] as [string,string,number],
    baseRevision:revision,periods:{},typedPeriods:{'2022-03':row(low),'2026-06':row(normal),'2006-01':row(0)}};
  const result=withPoreonFlowRights(base,raw);
  const area=result.areas['둔촌'];
  assert.notEqual(area,base.areas['둔촌']);
  assert.deepEqual(area.rightObservations?.[low],row(low).byKind);
  assert.deepEqual(area.rightObservations?.[normal],row(normal).byKind);
  assert.equal(area.rightObservations?.[0],undefined);
  assert.deepEqual(area.points[normal],base.areas['둔촌'].points[normal]);
  assert.equal(area.rightPeriods?.[normal],undefined);
  assert.deepEqual(area.points[low],[65,3]);
  assert.equal(area.rightPeriods?.[low],'입주권');
  assert.equal(result.areas.압구정,base.areas.압구정);
  assert.equal(withPoreonFlowRights(base,{...raw,baseRevision:undefined}),base);
  assert.equal(withPoreonFlowRights(base,{...raw,baseRevision:'b'.repeat(64)}),base);
});
