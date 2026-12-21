import assert from 'node:assert/strict';
import test from 'node:test';
import { estimateAptMortgage, findAptMatches, parseAptPurchaseCap } from '../housing/aptSearchMatches';
import type { AptCommute } from '../housing/aptTransitRouting';
import type { SearchQuery } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';
import { aptProjectTimelineUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';
import { REDEVELOPMENT_SEED_PROJECTS } from '../registry/redevelopmentRegistry';

const grades = Array.from({ length: 6 }, () => ({ grade: 3 }));
const directory = [{
  id: 'candidate', name: '평형 비교', grades,
  unitTypes: [49.9, 59.99, 60, 71.5, 84.9].map(area => ({ area, rooms: 2 })),
}, { id: 'no-sale', name: '거래 없음', grades }];
const prices: Record<string, Sale[]> = {
  candidate: [['2026-10-01', 49.9, 65_000, 12], ['2026-11-01', 49.9, 75_000, 12], ['2026-11-03', 84.9, 90_000, 8], ['2026-11-03', 71.5, 85_000, 10], ['2026-11-02', 59.99, 80_000, 9], ['2026-11-02', 60, 88_000, 9]],
};
const feed = { directory, prices };

test('budget search uses the highest qualifying sale from 40㎡ through 60㎡ and the latest sale per area', () => {
  const results = findAptMatches({ minimum: 70_000, maximum: 100_000, workplaces: [] }, feed);
  assert.deepEqual(results.map(({ complex, listing }) => [complex.id, listing[1]]), [['candidate', 60]]);
  assert.equal(findAptMatches({ minimum: 70_000, maximum: 79_000, workplaces: [] }, feed)[0].listing[1], 49.9);
  assert.equal(findAptMatches({ minimum: 60_000, maximum: 70_000, workplaces: [] }, feed).length, 0);
});

test('without a ceiling the highest qualifying listing determines the 30-point price score', () => {
  const query = { minimum: 75_000, maximum: Infinity, workplaces: [] };
  const lower = { ...directory[0], id: 'lower', grades: [] };
  const smaller = { ...directory[0], id: 'smaller', grades: [] };
  const results = findAptMatches(query, {
    directory: [...directory, lower, smaller],
    prices: { ...prices, lower: [['2026-12-02', 59.9, 79_200, 5]], smaller: [['2026-12-02', 39, 100_000, 5]] },
  });
  assert.deepEqual(results.map(row => [row.complex.id, row.price, row.points.price]),
    [['candidate', 88_000, 30], ['lower', 79_200, 27]]);
});

test('search keeps price-band points when the displayed living-area rank exceeds 5', () => {
  const [match] = findAptMatches({minimum:70_000,maximum:100_000,workplaces:[]},feed,null,undefined,{
    candidate:{name:'비교 생활권',rank:17.3,priceBandRank:2.5},
  });
  assert.equal(match.tier?.rank,17.3);
  assert.equal(match.points.tier,18.75);
});

test('each Apt redevelopment marker has its own registered project and timeline route', () => {
  // 한남3구역 is selectable in project views; no map marker is inferred from a district address.
  assert.deepEqual(aptRedevelopmentPlaces.map(p => p.id).sort(),
    REDEVELOPMENT_SEED_PROJECTS.filter(p => p.id !== 'hannam-3').map(p => p.id).sort());
  assert.equal(aptProjectTimelineUrl('hannam-3'), '/?view=redevelopment#/timeline/hannam-3');
  assert.equal(aptProjectTimelineUrl('gwacheon-89'), '/?view=redevelopment#/timeline/gwacheon-89');
});

test('budget search ranks qualifying sales regardless of bedroom count or missing layout data', () => {
  const sale: Sale = ['2026-11-02', 49.9, 80_000, 9];
  const records = [
    { id: 'unverified', name: '방 미확인', grades },
    { id: 'one', name: '방 한 개', grades, unitTypes: [{ area: 49.9, rooms: 1 }, { area: 49.9, rooms: 0 }] },
    { id: 'confirmed', name: '방 두 개', grades, unitTypes: [{ area: 49.9, rooms: 2 }] },
  ];
  const current = { directory: records, prices: {
    unverified: [sale], one: [sale], confirmed: [sale, ['2026-11-03', 59.9, 85_000, 9] as Sale],
  } };
  const query = { minimum: 60_000, maximum: 100_000, workplaces: [] };
  assert.deepEqual(findAptMatches(query, current).map(row => row.complex.id).sort(), ['confirmed', 'one', 'unverified']);
});

test('budget search uses inclusive 40㎡ and 60㎡ boundaries', () => {
  const areas = [39.99, 40, 59.99, 60, 60.01];
  const directory = areas.flatMap(area => [
    { id: 'verified-' + area, name: '확인', grades, unitTypes: [{ area, rooms: 2 }] },
    { id: 'unknown-' + area, name: '미확인', grades },
  ]);
  const prices: Record<string, Sale[]> = {};
  for (const area of areas) {
    prices['verified-' + area] = [['2026-11-02', area, 80_000, 9]];
    prices['unknown-' + area] = [['2026-11-02', area, 80_000, 9]];
  }
  const query = { minimum: 60_000, maximum: 100_000, workplaces: [] };
  const results = { directory, prices };
  assert.deepEqual(findAptMatches(query, results).map(row => row.listing[1]).sort((a, b) => a - b),
    [40, 40, 59.99, 59.99, 60, 60]);
});

test('the full eligible cohort uses only common axes and common per-workplace routes', () => {
  const make = (scores: (number|null)[]) => scores.map(score => ({grade: score === null ? null : 3, score}));
  const shortlist = [
    {id:'a',name:'A',grades:make([0,8,6,4,2,10])},
    {id:'b',name:'B',grades:make([0,8,6,4,2,null])},
    {id:'outside-budget',name:'C',grades:make([null,null,null,null,null,null])},
  ];
  const sales: Record<string, Sale[]> = {
    a: [['2026-11-01',59,60_000,8]],
    b: [['2026-11-01',59,60_000,8]],
    'outside-budget': [['2026-11-01',59,140_000,8]],
  };
  const searchFeed={directory:shortlist,prices:sales};
  const tiers={a:{name:'동일',rank:1},b:{name:'동일',rank:1}};
  const options: SearchQuery = {minimum:60_000,maximum:90_000,workplaces:[]};
  const office: SearchQuery['workplaces'][number] = {number:1,place:{label:'회사1',address:'서울',coordinates:[37.5,127]}};
  const verified = (minutes:number): AptCommute => ({minutes,km:1,mode:'walk',source:'kakao'});
  const partial: AptCommute = {minutes:8,km:1,mode:'bus',source:'kakao'};
  const estimated: AptCommute = {minutes:5,km:1,mode:'walk'};
  const common = [true,true,true,true,true,false];
  const noOffices=findAptMatches(options,searchFeed,null,undefined,tiers);
  assert.deepEqual(noOffices.map(row=>row.locationComparison),[common,common]);
  assert.deepEqual(noOffices.map(row=>row.points.location),[20 / 3,20 / 3]);
  assert.deepEqual(noOffices.map(row=>row.points.verifiedWeight),[60+20*5/6,60+20*5/6]);
  assert.equal(noOffices[0].complex.grades[5].score,10); // Detail evidence is not erased.
  assert.equal(noOffices[1].complex.grades[5].score,null);

  const one=findAptMatches({...options,workplaces:[office]},searchFeed,null,
    new Map([['a',[verified(5)]],['b',[estimated]]]),tiers);
  assert.deepEqual(one.map(x=>[x.points.location,x.points.commute,x.points.verifiedWeight]),[[20/3,20,80+20*5/6],[20/3,null,60+20*5/6]]);
  assert.deepEqual(one[0].commuteComparison,[true]);
  assert.equal(one[0].commutes[0]?.minutes,5);

  const two=findAptMatches({...options,workplaces:[office,{...office,number:2}]},searchFeed,null,
    new Map([['a',[verified(5),verified(5)]],['b',[verified(5),partial]]]),tiers);
  assert.deepEqual(two.map(x=>[x.points.location,x.points.commute,x.points.verifiedWeight]),[[20/3,20,80+20*5/6],[20/3,null,60+20*5/6]]);
  assert.deepEqual(two[0].commuteComparison,[true,true]);
  assert.equal(two[1].commutes[1]?.minutes,8);
});

test('single Apt purchase cap accepts blank or an exact positive integer 만원', () => {
  assert.equal(parseAptPurchaseCap(' '), Infinity);
  assert.equal(parseAptPurchaseCap('8.0001'), 80_001);
  assert.equal(parseAptPurchaseCap('.5'), 5000);
  for (const invalid of ['0', '-1', '1e1', '1.00001', 'NaN', '9,2', '9007199254740999']) {
    assert.equal(parseAptPurchaseCap(invalid), null);
  }
  const result = findAptMatches({ minimum: 0, maximum: parseAptPurchaseCap('8')!, workplaces: [] }, feed);
  assert.equal(result[0].price, 80_000);
  assert.equal(result[0].points.price, 30);
  assert.equal(findAptMatches({ minimum: 0, maximum: parseAptPurchaseCap('7.9999')!, workplaces: [] }, feed)[0].price, 75_000);
});

test('mortgage estimates fixed-rate equal monthly payments without ranking inputs', () => {
  const standard = estimateAptMortgage(10_000, 4, 30);
  assert.ok(standard);
  assert.ok(Math.abs(standard.monthly - 47.74153) < 0.0001);
  assert.ok(Math.abs(standard.totalInterest - (standard.monthly * 360 - 10_000)) < 0.00001);
  const zero = estimateAptMortgage(10_000, 0, 30);
  assert.ok(zero);
  assert.ok(Math.abs(zero.monthly - 27.77778) < 0.0001);
  assert.equal(zero.totalInterest, 0);
  for (const [principal, rate, years] of [[0, 4, 30], [10_000, -1, 30], [10_000, NaN, 30], [10_000, 4, 0], [10_000, 4, 30.5]] as const) {
    assert.equal(estimateAptMortgage(principal, rate, years), null);
  }
});
