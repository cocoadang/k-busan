import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingAssignment, aptLivingCenters, aptLivingPriceColor, aptLivingPriceMonths, aptLivingPriceRows, aptLivingRankText, aptReferenceLivingPlaces, type AptSmallReferenceRow } from '../housing/aptLivingPriceMap';
import type { Sale } from '../housing/aptBudgetSales';

const make=(id:string,district:string,dong:string)=>({id,name:id,district,dong,coordinates:[37.52,127.00] as [number,number]});
const trades=(area:number,price:number,count=2):Sale[]=>Array.from({length:count},(_,i)=>[
  `2026-11-${String(i+1).padStart(2,'0')}`,area,price,5,
]);
const zone=(prefix:string,district:string,dong:string)=>[0,1,2,3,4].map(i=>make(prefix+i,district,dong));
const month=['202611'];

test('keeps the reference area identities and the rank anchor',()=>{
  assert.equal(new Set(aptReferenceLivingPlaces.map(x=>x.name)).size,68);
  const keys=aptReferenceLivingPlaces.flatMap(p=>p.dongs.map(d=>p.district+'/'+d));
  assert.equal(new Set(keys).size,keys.length);
  const directory=[make('a','송파구','잠실동'),make('b','송파구','신천동')];
  const {rows}=aptLivingPriceRows({directory,prices:{a:trades(59,300000),b:trades(59,250000)},months:month});
  assert.deepEqual(rows.find(x=>x.name==='잠실')?.samples.map(x=>x.complex.id),['a']);
  assert.deepEqual(rows.find(x=>x.name==='신천')?.samples.map(x=>x.complex.id),['b']);
  assert.equal(aptLivingRankText(rows[0].score),'1.0');
  assert.equal(rows[0].price,null);
  assert.notDeepEqual(aptLivingPriceColor(1,5),aptLivingPriceColor(5,5));
});

test('requires five different complexes and ten valid sales; keeps each eligible same-area sample ahead of the mixed fallback',()=>{
  const directory=zone('a','송파구','잠실동');
  const prices=Object.fromEntries(directory.map((c,i)=>[c.id,[...trades(59,520000,i<4?3:0),...trades(84,420000),...trades(74,999999,8)]]));
  let row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.complexCount,5);
  assert.equal(row.deals,10);
  assert.equal(row.price,295000);
  assert.equal(row.estimated,true);
  assert.deepEqual(row.areaBasis,{minimum:84,maximum:85});
  prices.a4=trades(59,520000);
  row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.price,520000);
  assert.equal(row.estimated,false);
  for (const id of ['a0','a1','a2']) prices[id]=trades(59,520000,3);
  prices.a3=trades(59,520000,2);
  prices.a4=trades(74,520000,12);
  row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.price,498919);
  assert.equal(row.basis,'mixed');
  assert.equal(row.complexCount,5);
  assert.equal(row.deals,23);
  delete prices.a4;
  row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.price,null);
  assert.equal(row.score,null);
});

test('uses a per-complex mean and shares a rank for prices rounded to the same 50-million-won bucket',()=>{
  const a=zone('a','서초구','반포동'), b=zone('b','송파구','잠실동');
  const prices:Record<string,Sale[]>={};
  a.forEach((c,i)=>prices[c.id]=trades(59,i===0?400000:300000,i===0?20:2));
  b.forEach(c=>prices[c.id]=trades(59,321900));
  const {rows}=aptLivingPriceRows({directory:[...a,...b],prices,months:month});
  const first=rows.find(x=>x.name==='반포')!, second=rows.find(x=>x.name==='잠실')!;
  assert.equal(first.price,320000);
  assert.equal(second.price,321900);
  assert.equal(first.score,second.score);
});

test('counts repeated smaller complexes across months once and never displays them',()=>{
  const directory=[make('a','서초구','반포동')];
  const small:AptSmallReferenceRow[]=[
    ['서초구','반포동','202611','s1',[[2,500000],[0,0]]],
    ['서초구','반포동','202610','s1',[[2,500000],[0,0]]],
    ['서초구','반포동','202611','s2',[[2,500000],[0,0]]],
    ['서초구','반포동','202611','s3',[[2,500000],[0,0]]],
  ];
  const run=()=>aptLivingPriceRows({directory,prices:{a:trades(59,300000)},smallReference:small,months:['202610','202611']})
    .rows.find(x=>x.name==='반포')!;
  assert.equal(run().deals,10);
  assert.equal(run().complexCount,4);
  assert.equal(run().price,null);
  small.push(['서초구','반포동','202611','s4',[[1,250000],[0,0]]]);
  assert.equal(run().price,260000);
  assert.equal(run().complexCount,5);
  assert.equal(run().referenceComplexes,4);
  assert.deepEqual(run().samples.map(x=>x.complex.id),['a']);
});

test('uses the twelve prior calendar months in Korea',()=>{
  const months=aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z'));
  assert.equal(months.length,12);
  assert.equal(months[0],'202512');
  assert.equal(months.at(-1),'202611');
  assert.equal(aptLivingPriceMonths(Date.parse('2026-12-31T15:00:00Z')).at(-1),'202612');
});

test('a named area can include neighboring legal dongs only once, with distinct Wolgye station areas',()=>{
  const a={...make('a','동대문구','전농동'),coordinates:[37.579017,127.045164] as [number,number]};
  const b={...make('b','동대문구','용두동'),coordinates:[37.577416,127.043596] as [number,number]};
  const c={...make('c','노원구','월계동'),coordinates:[37.622,127.0613] as [number,number]};
  const d={...make('d','노원구','월계동'),coordinates:[37.631,127.0603] as [number,number]};
  const e={...make('e','동대문구','전농동'),coordinates:[37.5601,127.0634] as [number,number]};
  const centers=aptLivingCenters([a,b,c,d,e]);
  assert.equal(aptLivingAssignment(a,centers),'청량리');
  assert.equal(aptLivingAssignment(b,centers),'청량리');
  assert.equal(aptLivingAssignment(c,centers),'광운대');
  assert.equal(aptLivingAssignment(d,centers),'월계');
  assert.equal(aptLivingAssignment(e,centers),undefined);
  const {rows}=aptLivingPriceRows({directory:[a,b,c,d,e,a],centers,prices:{a:trades(59,300000),b:trades(59,300000),c:trades(59,100000),d:trades(59,100000)},months:month});
  const sampleIds=rows.flatMap(r=>r.samples.map(s=>s.complex.id));
  assert.equal(sampleIds.length,new Set(sampleIds).size);
  assert.deepEqual(rows.find(r=>r.name==='청량리')?.includedDongs,['용두동','전농동']);
});

test('combines all three buckets without repeating complexes or admitting sales outside the span',()=>{
  const directory=[make('a','동대문구','청량리동'),make('b','동대문구','청량리동')];
  const small:AptSmallReferenceRow[]=[
    ['동대문구','청량리동','202611','s1',[[1,200000],[1,200000],[1,200000]]],
    ['동대문구','청량리동','202611','s2',[[0,0],[1,200000],[1,200000]]],
    ['동대문구','청량리동','202611','s3',[[0,0],[0,0],[1,200000]]],
  ];
  const prices={a:[...trades(59,200000),...trades(85,999999,8)],b:[...trades(84,420000),...trades(58.99,999999,8)]};
  const row=aptLivingPriceRows({directory,prices,smallReference:small,months:month}).rows.find(x=>x.name==='청량리')!;
  assert.equal(row.basis,'mixed');
  assert.equal(row.complexCount,5);
  assert.equal(row.deals,10);
  assert.equal(row.referenceComplexes,3);
  assert.equal(row.price,219000);
  assert.deepEqual(row.areaBasis,{minimum:59,maximum:85});
});

test('registers eight Yongsan mixed-use apartment targets without widening the area or duplicating Park Tower',()=>{
  const central={...make('A10024691','용산구','한강로3가'),coordinates:[37.525263,126.967888] as [number,number]};
  const prices={A10024691:[...trades(84.9,250000),...trades(102,350000,8)]};
  const targetSmallReference:AptSmallReferenceRow[]=[
    ['용산구','용산동5가','202611','3dc7839829b50407a5a49d6b',[[0,0],[2,450000],[0,0]]],
    ['용산구','용산동5가','202610','3dc7839829b50407a5a49d6b',[[0,0],[2,450000],[0,0]]],
  ];
  const result=aptLivingPriceRows({directory:[central],prices,smallReference:targetSmallReference,months:['202610','202611']});
  const yongsan=result.rows.find(r=>r.name==='한강로')!;
  assert.equal(yongsan.reviewedTargets?.length,8);
  assert.equal(yongsan.reviewedTargets?.find(r=>r.name==='용산센트럴파크')?.sales,2);
  assert.equal(yongsan.reviewedTargets?.find(r=>r.name==='용산 파크타워')?.sales,4);
  assert.equal(yongsan.complexCount,2);
  assert.equal(yongsan.deals,6);
  assert.equal(yongsan.price,null);
  assert.ok(result.rows.filter(r=>r.reviewedTargets).every(r=>r.name==='한강로'));
});

test('selects the most expensive five across normalised eligible trades, then checks the common area bands',()=>{
  const directory=[...zone('a','송파구','잠실동'),make('a5','송파구','잠실동')];
  const prices:Record<string,Sale[]>=Object.fromEntries(directory.map((c,i)=>[c.id,trades(59,250000+i*20000,3)]));
  prices.a0=trades(59,120000,4);
  prices.a5=trades(74,500000,4);
  prices.a4=[...trades(59,330000,4),['2026-11-15',59,90000,5]];
  const row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.candidateComplexes,6);
  assert.equal(row.complexCount,5);
  assert.equal(row.basis,'mixed');
  assert.equal(row.deals,17);
  assert.deepEqual(row.samples.map(r=>r.complex.id),['a5','a4','a3','a2','a1']);
  assert.equal(row.samples.find(r=>r.complex.id==='a4')?.price,330000);
});

test('official Mokdong Shinshigaji complexes in Sinjeong are assigned once to Mokdong',()=>{
  const approved=make('A15807606','양천구','신정동');
  const other=make('other','양천구','신정동');
  const directory=[approved,other];
  const centers=aptLivingCenters(directory);
  assert.equal(aptLivingAssignment(approved,centers),'목동');
  assert.equal(aptLivingAssignment(other,centers),'신정');
  const rows=aptLivingPriceRows({directory,months:month,prices:{[approved.id]:trades(71,220000),other:trades(71,100000)}}).rows;
  assert.deepEqual(rows.find(r=>r.name==='목동')?.includedDongs,['신정동']);
  assert.deepEqual(rows.find(r=>r.name==='신정')?.samples.map(s=>s.complex.id),['other']);
});
