import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingPriceColor, aptLivingPriceRows, aptReferenceLivingPlaces } from '../housing/aptLivingPriceMap';
import type { Sale } from '../housing/aptBudgetSales';

const make = (id:string,district:string,dong:string) => ({id,name:id,district,dong,coordinates:[37.52,127.00] as [number,number]});
test('map group names are distinct, with Jamsil and Sincheon not merged', () => {
  const result=aptLivingPriceRows({directory:[make('a','송파구','잠실동'),make('b','송파구','신천동'),make('c','서초구','잠원동')],prices:{}});
  assert.equal(new Set(aptReferenceLivingPlaces.map(x=>x.name)).size,aptReferenceLivingPlaces.length);
  for (const [name,id] of [['잠실','a'],['신천','b'],['잠원','c']]) {
    assert.deepEqual(result.rows.find(x=>x.name===name)?.members.map(x=>x.id),[id]);
  }
});
test('requires enough completed-month 59m² deals and weights each complex equally', () => {
  const directory=[make('high','서초구','반포동'),make('low','서초구','반포동'),make('sin','송파구','신천동')];
  const prices:Record<string,Sale[]> = {
    high:[['2026-11-01',59,400000,3],['2026-11-06',59,400000,3],['2026-11-10',59,400000,3],['2026-11-20',59,400000,3],['2026-11-22',59,400000,3],['2026-12-02',59,900000,3]],
    low:[['2026-11-11',59,200000,5],['2026-11-12',84,660000,8]],
    sin:[['2026-11-03',59,350000,6]],
  };
  const {rows,months}=aptLivingPriceRows({directory,prices,snapshotMonths:['202611']});
  const banpo=rows.find(x=>x.name==='반포')!;
  assert.deepEqual(months,['202611']);
  assert.equal(banpo.deals,6);
  assert.equal(banpo.price,300000);
  assert.equal(aptLivingPriceColor(banpo.price).label,'30억 이상');
  assert.equal(rows.find(x=>x.name==='신천')?.price,null);
  assert.equal(aptLivingPriceColor(null).label,'표본 부족');
});
