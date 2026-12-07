import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingPriceColor, aptLivingPriceMonths, aptLivingPriceRows, aptReferenceLivingPlaces } from '../housing/aptLivingPriceMap';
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
  assert.equal(banpo.tier,1);
  assert.equal(banpo.rank,2);
  assert.equal(rows.find(x=>x.name==='과천')?.price,572000);
  assert.equal(rows.find(x=>x.name==='과천')?.samples.length,1);
  assert.equal(rows.find(x=>x.name==='신천')?.price,null);
  assert.equal(aptLivingPriceColor(299999).label,'20억~30억 미만');
  assert.equal(aptLivingPriceColor(300000).label,'30억 이상');
  assert.equal(aptLivingPriceColor(null).label,'표본 부족');
});
test('uses the same twelve prior calendar months, regardless of archive rollover', () => {
  const december=aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z'));
  assert.equal(december.length,12);
  assert.equal(december[0],'202512');
  assert.equal(december.at(-1),'202611');
  assert.equal(aptLivingPriceMonths(Date.parse('2026-12-31T15:00:00Z')).at(-1),'202612');
});
