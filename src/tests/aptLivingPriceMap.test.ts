import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingPriceColor, aptLivingPriceMonths, aptLivingPriceRows, aptLivingRankText, aptReferenceLivingPlaces } from '../housing/aptLivingPriceMap';
import type { Sale } from '../housing/aptBudgetSales';

const make = (id:string,district:string,dong:string) => ({id,name:id,district,dong,coordinates:[37.52,127.00] as [number,number]});
test('keeps the reference map membership distinct, including Jamsil and Sincheon', () => {
  assert.equal(aptReferenceLivingPlaces.length,68);
  assert.equal(new Set(aptReferenceLivingPlaces.map(x=>x.name)).size,68);
  const keys = aptReferenceLivingPlaces.flatMap(p=>p.dongs.map(d=>p.district+'/'+d));
  assert.equal(new Set(keys).size,keys.length);
  const directory=[make('a','송파구','잠실동'),make('b','송파구','신천동')];
  const sale:Sale=['2026-11-01',59,300000,3];
  const {rows}=aptLivingPriceRows({directory,prices:{a:[sale],b:[sale]},months:['202611']});
  assert.deepEqual(rows.find(x=>x.name==='잠실')?.samples.map(x=>x.complex.id),['a']);
  assert.deepEqual(rows.find(x=>x.name==='신천')?.samples.map(x=>x.complex.id),['b']);
});
test('takes one arithmetic mean over at least ten unique, valid 59m² sales', () => {
  const directory=[make('high','서초구','반포동'),make('low','서초구','반포동'),make('sin','송파구','신천동'),make('one','과천시','원문동')];
  const nine:Sale[]=Array.from({length:9},(_,i)=>[`2026-11-${String(i+1).padStart(2,'0')}`,59.5,595000,3]);
  const prices:Record<string,Sale[]> = {
    high:[...nine,nine[0],['2026-11-12',58.99,900000,3],['2026-11-13',60,900000,3],['2026-11-14',59,900000,0],['2026-12-02',59,900000,3]],
    low:[['2026-10-11',59,200000,5]],
    sin:nine,
    one:[...nine,['2026-11-20',59,410000,3]],
  };
  const {rows,months}=aptLivingPriceRows({directory,prices,months:['202610','202611']});
  const banpo=rows.find(x=>x.name==='반포')!;
  assert.deepEqual(months,['202610','202611']);
  assert.equal(banpo.deals,10);
  assert.equal(banpo.price,551000);
  assert.equal(banpo.score,1.2);
  assert.equal(banpo.estimated,false);
  assert.equal(rows.find(x=>x.name==='과천')?.price,572000);
  assert.equal(rows.find(x=>x.name==='과천')?.samples.length,1);
  assert.equal(rows.find(x=>x.name==='신천')?.price,null);
  assert.equal(rows.find(x=>x.name==='신천')?.score,null);
  assert.equal(aptLivingRankText(rows.find(x=>x.name==='압구정')!.score),'1.0');
  assert.notDeepEqual(aptLivingPriceColor(1,5),aptLivingPriceColor(5,5));
  assert.equal(aptLivingPriceColor(null,5).bg,'#f1f5f9');
});
test('estimates missing 59m² from actual price per m² and anchors Apgujeong even below another price', ()=>{
  const directory=[make('a','강남구','압구정동'),make('b','서초구','반포동'),
    make('c','송파구','잠실동'),make('d','송파구','신천동'),make('f','서초구','잠원동')];
  const trades=(area:number,price:number,count=10):Sale[]=>Array.from({length:count},(_,i)=>[
    `2026-11-${String(i+1).padStart(2,'0')}`,area,price,3]);
  const {rows,highestScore}=aptLivingPriceRows({directory,months:['202611'],prices:{
    a:trades(100,800000),b:trades(84,840000),c:trades(66,396000),d:trades(84,504000),f:trades(100,500000,9),
  }});
  const [a,b,c,d]=rows;
  assert.deepEqual([a.name,a.score,a.price,a.estimated],['압구정',1,472000,true]);
  assert.deepEqual([b.name,b.score,b.price,b.areaBasis],['반포',1.1,590000,{minimum:40,maximum:85}]);
  assert.equal(c.price,354000);
  assert.equal(c.score,1.2);
  assert.equal(d.price,c.price);
  assert.equal(d.score,c.score);
  assert.equal(highestScore,1.2);
  assert.equal(rows.find(x=>x.name==='잠원')?.price,null);
});
test('uses the same twelve prior calendar months, regardless of archive rollover', () => {
  const december=aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z'));
  assert.equal(december.length,12);
  assert.equal(december[0],'202512');
  assert.equal(december.at(-1),'202611');
  assert.equal(aptLivingPriceMonths(Date.parse('2026-12-31T15:00:00Z')).at(-1),'202612');
});

test('uses smaller-complex totals only to supplement sparse areas, never as displayed complexes', ()=>{
  const directory=[make('large','서초구','반포동'), make('j','송파구','잠실동')];
  const sales:Sale[]=Array.from({length:10},(_,i)=>[`2026-11-${i+10}`,59,300000,3]);
  const primary=[5,1250000] as const;
  const {rows}=aptLivingPriceRows({directory,months:['202611'],prices:{large:sales.slice(0,5),j:sales},smallReference:[
    ['서초구','반포동','202611',[primary,primary,primary,primary]],
    ['송파구','잠실동','202611',[primary,primary,primary,primary]],
    ['송파구','신천동','202610',[primary,primary,primary,primary]],
  ]});
  const main=rows.find(x=>x.name==='반포')!;
  assert.equal(main.deals,10);
  assert.equal(main.referenceDeals,5);
  assert.equal(main.price,275000);
  assert.deepEqual(main.samples.map(s=>s.complex.id),['large']);
  assert.equal(rows.find(x=>x.name==='잠실')?.referenceDeals,0);
  assert.equal(rows.find(x=>x.name==='신천')?.deals,0);
});
