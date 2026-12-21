import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';
import { appendAptMapSearchCandidates, findAptMatches, type AptMapSearchFeed } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';

const grades=Array.from({length:6},()=>({grade:4,score:8,source:'https://example.org/source'}));
const row=(id:string)=>({id,name:id,grades});
const sale=(price:number,area=59,date='2026-12-10'):Sale=>[date,area,price,5];
const query={minimum:0,maximum:100_000,workplaces:[]};

test('exact map ids are deduplicated and only a comparably evidenced purchase enters the same ranking',()=>{
  const operating={directory:[row('original')],prices:{original:[sale(80_000)]}};
  const partial={id:'partial',name:'partial',grades:grades.slice(0,4)};
  const mapFeed:AptMapSearchFeed<ReturnType<typeof row>>={
    directory:[row('original'),row('full'),row('full'),partial,row('no-sale'),row('large'),row('above'),row('fallback'),row('hold')],
    prices:{original:[sale(500)],full:[sale(95_000)],partial:[sale(80_000)],hold:[sale(70_000)],
      large:[sale(60_000,84)],above:[sale(70_000,59,'2026-12-01'),sale(110_000)]},
    identityHolds:{hold:{officialHomes:396,catalogHomes:643,source:'https://example.org/official'}},
    fallbackPrices:{fallback:sale(81_000,40,'2026-05-04')}, recordedSaleIds:['original','full','partial','large','above','fallback'],
  };
  const joined=appendAptMapSearchCandidates(query,operating,mapFeed);
  assert.deepEqual(joined.feed?.directory.map(x=>x.id),['original','full','fallback']);
  assert.equal(joined.matched,2);
  assert.deepEqual(joined.unranked.map(x=>[x.complex.id,x.reason]),[
    ['partial','insufficient-metrics'],['no-sale','no-sale'],['large','no-comparable-area'],['above','outside-budget'],['hold','identity-hold'],
  ]);
  assert.deepEqual(joined.unranked[0].missingAxes,[4,5]);
  assert.deepEqual(findAptMatches(query,joined.feed).map(x=>x.complex.id).sort(),['fallback','full','original']);
  assert.equal(joined.feed?.prices.original[0][2],80_000);
  assert.equal(findAptMatches(query,joined.feed).find(x=>x.complex.id==='fallback')?.usesOlderSale,true);
  assert.ok(appendAptMapSearchCandidates({...query,maximum:Infinity},operating,mapFeed).unranked.some(x=>x.complex.id==='no-sale'));
});

test('an explicitly scored zero is usable brand evidence without display-label matching', () => {
  const zero = { ...row('brand-zero'), grades:[{ grade:1, score:0 }, ...grades.slice(1)] };
  const pending = { ...row('brand-unset'), grades:[{ grade:1 }, ...grades.slice(1)] };
  const joined = appendAptMapSearchCandidates(query, {directory:[],prices:{}}, {
    directory:[zero,pending], prices:{'brand-zero':[sale(70_000)],'brand-unset':[sale(70_000)]},
    fallbackPrices:{},recordedSaleIds:['brand-zero','brand-unset'],
  });
  assert.deepEqual(joined.feed?.directory.map(entry=>entry.id), ['brand-zero']);
  assert.deepEqual(joined.unranked.map(entry=>entry.missingAxes), [[0]]);
});

test('bulk map candidate feed matches exact map directory and never counts cancelled or future contracts',()=>{
  const full=aptCatalogMarketDirectory();
  const selected=new Set(['202609','202610','202611','202612']);
  const first=full[0].id, another=full[1].id;
  const cancelled=sale(12345);
  const sidecar=catalogAptSearchSidecar(new Set([first]),selected,'2026-12-20',
    new Map([['202612',{sales:{[another]:[cancelled,sale(12346,59,'2026-12-28')]},cancelled:{[another]:[cancelled.join('|')]}}]]),[]);
  assert.equal(sidecar.directory.length,new Set(full.map(x=>x.id)).size-1);
  assert.deepEqual(new Set(sidecar.directory.map(x=>x.id)),new Set(full.map(x=>x.id).filter(id=>id!==first)));
  for(const deals of [sidecar.prices[another]??[],[sidecar.fallbackPrices[another]].filter(Boolean)]) {
    assert.ok(deals.every(x=>x[2]!==12345&&x[0]<='2026-12-20'));
  }
  const intake=catalogAptSearchSidecar(new Set(),selected,'2026-12-20',new Map(),[]);
  for(const maximum of [Infinity,100_000]) {
    const sample=appendAptMapSearchCandidates({...query,maximum},{directory:[],prices:{}},intake);
    assert.equal(sample.matched+sample.unranked.length,intake.directory.length);
    const coverage=Object.fromEntries(['insufficient-metrics','outside-budget','no-comparable-area','no-sale','identity-hold','rental']
      .map(reason=>[reason,sample.unranked.filter(x=>x.reason===reason).length]));
    for(const id of ['A13402305','A13813006','A12009304']) {
      assert.ok(sample.unranked.some(x=>x.complex.id===id&&x.reason==='identity-hold'&&!x.listing));
      assert.equal(intake.prices[id],undefined);
      assert.equal(intake.fallbackPrices[id],undefined);
    }
    console.info('Map search coverage, checked-in sale archives only:',{maximum,matched:sample.matched,...coverage});
  }
});

test('adding a fully evidenced candidate changes a blank cap denominator, not a fixed one or original axis evidence', () => {
  const old = {...row('old'), coordinates:[37.5,127] as [number,number]};
  const previousMax = {...row('max'), coordinates:old.coordinates};
  const newRow = {...row('new'), coordinates:old.coordinates};
  const incomplete = {...row('held'), coordinates:old.coordinates, grades:grades.slice(0,5)};
  const before = {directory:[old,previousMax], prices:{old:[sale(200_000)],max:[sale(250_000)]}};
  const supplemental = {directory:[newRow,incomplete], prices:{new:[sale(300_000)],held:[sale(400_000)]},
    fallbackPrices:{}, recordedSaleIds:['new','held']};
  const office = {number:1,place:{label:'직장',address:'서울',coordinates:old.coordinates}};
  const workplace2 = {...office, number:2};
  const walk = {mode:'walk',minutes:5,km:0.2,source:'kakao'} as const;
  for (const maximum of [450_000, Infinity]) for (const complete of [true,false]) {
    const request = {minimum:0,maximum,workplaces:[office,workplace2]};
    const measured = new Map([[old.id,[walk,walk]], [previousMax.id,[walk,walk]], [newRow.id,[walk,complete ? walk : null]]]);
    const beforeRank = findAptMatches(request,before,null,measured);
    const joined = appendAptMapSearchCandidates(request,before,supplemental);
    const afterRank = findAptMatches(request,joined.feed,null,measured);
    assert.deepEqual(joined.unranked.map(x=>[x.complex.id,x.reason,x.missingAxes]),[['held','insufficient-metrics',[5]]]);
    const previous = beforeRank.find(x=>x.complex.id===old.id)!;
    const updated = afterRank.find(x=>x.complex.id===old.id)!;
    assert.deepEqual(updated.complex.grades, previous.complex.grades);
    assert.equal(updated.points.location,previous.points.location);
    assert.deepEqual(updated.commutes,previous.commutes);
    if (maximum === Infinity) {
      assert.equal(previous.points.price, 24);
      assert.equal(updated.points.price, 20);
    } else {
      assert.equal(previous.points.price, updated.points.price);
    }
    assert.equal(afterRank.find(x=>x.complex.id===newRow.id)?.commuteCohort,complete ? null : 'partial');
    assert.equal(beforeRank.slice(0,20).length,2);
    assert.equal(afterRank.slice(0,20).length,3);
  }
});
