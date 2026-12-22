import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogSavedMarketRows } from '../housing/aptOfficialTierMarket';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';
import { appendAptMapSearchCandidates, findAptMatches, type AptMapSearchFeed } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';
import addressCoverage from '../housing/aptCatalogAddressCoverage.json';
import seoulAddressCoverage from '../housing/aptCatalogSeoulAddressCoverage.json';
import tierAddressCoverage from '../housing/aptCatalogTierAddressCoverage.json';
import addressHistory from '../housing/aptCatalogAddressHistory.20261222.json';
import rechecked from '../housing/aptCatalogRecheckedAddressCoverage.json';
import parcelReview from '../housing/aptCatalogParcelAddressCoverage.json';
import recheckedSales from '../housing/aptRecheckedSales.20261222.json';
import parcelSales from '../housing/aptParcelSales.20261222.json';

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

test('expanded catalog preserves primary ids, rejects rental and unresolved sales and uses verified older prices', () => {
  const recent = 'catalog-1ff36fe6891855d98d00d206';
  const older = 'catalog-af9c224ba32aaa4246404673';
  const saved:Sale = ['2026-11-16',59.87,22700,23];
  const direct = sale(70000);
  const feed = catalogAptSearchSidecar(new Set(['original']), new Set(['202611','202612']), '2026-12-20',
    new Map(), [{ month:'202612', cancelled:{}, direct:{direct:[direct.join('|')]}, unresolved:['pending'],
      sales:{ [recent]:[saved], original:[direct], direct:[direct], pending:[direct], rental:[direct], A14276311:[direct] } }],
    [row('original'),row(recent),row(recent),row(older),row('direct'),row('pending'),
      {...row('rental'),details:{rentalShare:100}},row('A14276311')]);
  assert.equal(feed.directory.length,6);
  assert.deepEqual(feed.recordedSaleIds,[recent,older]);
  assert.equal(feed.prices[recent].filter(r=>r.join('|')===saved.join('|')).length,1);
  assert.deepEqual(Object.keys(feed.prices),[recent]);
  assert.deepEqual(feed.fallbackPrices,{ [older]:['2026-03-19',59.9809,28000,7] });
});

test('corrected parcels share verified ordinary sales across map detail, pins and budget search', () => {
  const singil = 'catalog-609352d201f7058ecaa71f58';
  const uiwang = 'catalog-bb4427a634276b1c1e65d455';
  const unverified = 'catalog-86423c50fab254ce4102778e';
  const feed = catalogAptSearchSidecar(new Set(),new Set(['202611','202612']),'2026-12-22',new Map(),[],
    [row(singil),row(uiwang),row(unverified)]);
  for (const id of [singil,uiwang]) {
    const history = aptCatalogMarketHistory(id)!;
    assert.deepEqual(history.rows,aptCatalogSavedMarketRows[id]);
    assert.deepEqual(feed.prices[id],history.rows.filter(([date])=>date>='2026-11-01'));
  }
  assert.ok(aptCatalogMarketHistory(singil)?.historySource?.startsWith('https://land.seoul.go.kr/'));
  assert.ok(feed.prices[singil].some(r=>r.join('|')==='2026-11-07|59.687|150000|20'));
  assert.ok(feed.prices[uiwang].some(r=>r.join('|')==='2026-12-01|59.995|64000|4'));
  assert.ok(!feed.prices[uiwang].some(r=>r.join('|')==='2026-11-26|74.9106|75000|10'));
  assert.deepEqual(aptCatalogMarketHistory(unverified)?.rows,[]);
  assert.deepEqual(feed.recordedSaleIds,[singil,uiwang]);
  assert.equal(aptCatalogMarketHistory('catalog-000000000000000000000000'),undefined);
});

test('new official addresses never borrow a price when their own ordinary sale archive is absent', () => {
  const registered = {...addressCoverage,...seoulAddressCoverage,...tierAddressCoverage,...rechecked,...parcelReview};
  const archives = {...addressHistory,...recheckedSales,...parcelSales};
  for (const [id,record] of Object.entries(registered)) {
    const history = aptCatalogMarketHistory(id);
    assert.ok(history,id);
    if ('rental' in record && record.rental || !Object.hasOwn(archives,id)) {
      assert.deepEqual(history.rows,[],id);
      assert.equal(history.historySource,null,id);
      continue;
    }
    const keys = history.rows.map(sale=>sale.join('|'));
    assert.equal(new Set(keys).size,keys.length,id);
    assert.ok(keys.length>0,id);
    assert.equal(history.officialThrough,history.rows[0][0],id);
    assert.equal(history.officialSince,history.rows.at(-1)?.[0],id);
    assert.ok(!history.rightsRows?.length && !history.asks.length,id);
  }
  for (const id of Object.keys(archives)) assert.ok(Object.hasOwn(registered,id),id);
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
      assert.ok(!Object.hasOwn(intake.identityHolds,id));
      assert.ok(intake.prices[id]?.length && intake.recordedSaleIds.includes(id));
      assert.ok(!sample.unranked.some(x=>x.complex.id===id && x.reason==='identity-hold'));
    }
    console.info('Map search coverage, checked-in sale archives only:',{maximum,matched:sample.matched,...coverage});
  }
});

test('a mismatched site stays on hold and a later cancellation cannot return from older data',()=>{
  const id='A13402305';
  const site=aptCatalogMarketDirectory().find(row=>row.id===id)!;
  const selected=new Set(['202611']);
  const bad=catalogAptSearchSidecar(new Set(),selected,'2026-12-22',new Map(),[],[{...site,homes:396}]);
  assert.equal(bad.identityHolds[id].catalogHomes,643);
  assert.ok(!bad.recordedSaleIds.includes(id));
  const stale:Sale=['2026-11-10',114.65,148500,18];
  const ok=catalogAptSearchSidecar(new Set(),selected,'2026-12-22',
    new Map([['202611',{sales:{[id]:[stale]},cancelled:{}}]]),[],[site]);
  assert.ok(ok.prices[id].some(row=>row[0]==='2026-11-20'));
  assert.ok(!ok.prices[id].some(row=>row.join('|')===stale.join('|')));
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
