import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { latestOlderAptSearchSale, projectAptHistoryMonth, selectAptSearchMonths } from '../housing/aptIndependentSearch.ts';
import { aptMeasuredOriginGroups, findAptMatches } from '../housing/aptSearchMatches.ts';
import type { Sale } from '../housing/aptBudgetSales.ts';
import { aptCommutePlanner } from '../housing/aptTransitRouting.ts';

test('the current contract month never displaces a previous month when collection succeeds', () => {
  const now = Date.parse('2026-11-30T15:00:00Z');
  const expected = ['202609', '202610', '202611', '202612'];
  assert.deepEqual(selectAptSearchMonths(now, ['202609', '202610', '202611']), expected);
  assert.deepEqual(selectAptSearchMonths(now, ['202608', ...expected]), expected);
  assert.deepEqual(selectAptSearchMonths(now, ['202608', '202610', '202611', '202612']), ['202608', ...expected]);
  assert.deepEqual(selectAptSearchMonths(Date.parse('2026-12-31T15:00:00Z'), expected),
    ['202610', '202611', '202612', '202701']);
});

test('the first collection in December keeps Gwacheon Xi in the 18–23억 results', () => {
  const months = selectAptSearchMonths(Date.parse('2026-12-03T03:00:00Z'),
    ['202609', '202610', '202611', '202612']);
  const sales: Sale[] = [
    ['2026-09-09', 59.97, 218_000, 8],
    ['2026-11-07', 84.93, 261_500, 32],
  ];
  const id = 'A10024059';
  const [match] = findAptMatches({ minimum: 180_000, maximum: 230_000, workplaces: [] }, {
    directory: [{ id, name: '과천자이', grades: [] }],
    prices: { [id]: sales.filter(([date]) => months.includes(date.slice(0, 7).replace('-', ''))) },
  });
  assert.deepEqual(match?.listing, sales[0]);
});

test('the rail commute includes walking, riding, transfers and boarding wait', () => {
  const stations: [number, number][] = [[37.5, 127], [37.55, 127], [37.55, 127.001], [37.6, 127.001]];
  const plan = aptCommutePlanner({ updatedOn: '', stations, lines: [], edges: [[0, 1, 0], [1, 2, 1], [2, 3, 0]] }, [[37.601, 127.001]]);
  const [trip] = plan([37.499, 127]);
  assert.equal(trip?.mode, 'rail');
  assert.equal(trip?.railTransfers, 1);
  const duration = trip?.duration;
  assert.ok(duration && duration.walking > 0 && duration.rail > 0 && duration.transfer > 0 && duration.waiting > 0);
  assert.ok(Math.abs(Object.values(duration).reduce((sum, minutes) => sum + minutes, 0) - trip.minutes) < 1e-9);
});

test('search uses the most recent valid older sale in the area range when there is no recent sale in that range', () => {
  const id = 'A10024059';
  const cancelled: Sale = ['2026-08-17', 59.97, 216_000, 5];
  const latest: Sale = ['2026-08-12', 59.97, 215_000, 5];
  const recent: Sale[] = [['2026-11-07', 84.93, 261_500, 32]];
  const older = () => [
    ['2026-06-19', 59.97, 219_000, 7] satisfies Sale,
    ...projectAptHistoryMonth(id, '123-1', '202608', [cancelled, latest], {
      lawd: '41290', month: '202608', fetchedAt: '2026-10-01T00:00:00Z',
      salesJson: JSON.stringify({ [id]: [latest] }),
      cancelledJson: JSON.stringify({ [id]: [cancelled.join('|')] }),
      unresolved: [],
    }).rows,
  ];
  const fallback = latestOlderAptSearchSale(id, recent, older);
  assert.deepEqual(fallback, latest);
  const feed = { directory: [{ id, name: '과천자이', grades: [] }],
    prices: { [id]: recent }, fallbackPrices: { [id]: latest } };
  const query = { minimum: 180_000, maximum: 230_000, workplaces: [] };
  const [match] = findAptMatches(query, feed);
  assert.deepEqual(match?.listing, latest);
  assert.equal(match?.usesOlderSale, true);
  assert.deepEqual(findAptMatches({ ...query, minimum: 218_000 }, feed), []);
});

test('a recent sale in the area range takes precedence even when it exceeds the budget', () => {
  const id = 'A10024059';
  const recent: Sale[] = [['2026-11-07', 59.97, 245_000, 8]];
  assert.equal(latestOlderAptSearchSale(id, recent, () => assert.fail('Older sales are unnecessary')), undefined);
  assert.deepEqual(findAptMatches({ minimum: 180_000, maximum: 230_000, workplaces: [] }, {
    directory: [{ id, name: '과천자이', grades: [] }], prices: { [id]: recent },
    fallbackPrices: { [id]: ['2026-08-12', 59.97, 215_000, 5] },
  }), []);
});


test('provider evidence is preserved while estimates and incomplete boardings do not enter priority', () => {
  const stations: [number, number][] = [[37.428, 126.997], [37.390, 126.951]];
  const place = { coordinates: stations[1], label: '범계역', address: '범계역' };
  const id = 'A10024059';
  const feed = { directory: [{ id, name: '과천자이', coordinates: stations[0], grades: [] }], prices: {
    [id]: [['2026-11-25', 59.97, 215_000, 8] satisfies Sale],
  } };
  const query = { minimum: 200_000, maximum: 230_000, workplaces: [{ number: 1, place }] };
  const network = { updatedOn: '', stations, lines: [], edges: [[0, 1, 0] as [number, number, 0]] };
  const [fallback] = findAptMatches(query, feed, network, new Map([[id, [null]]]));
  assert.equal(fallback.commutes[0]?.mode, 'rail');
  assert.equal(fallback.commutes[0]?.railTransfers, 0);
  assert.equal(fallback.commutes[0]?.source, undefined);

  const mixed = { mode: 'mixed', source: 'kakao', minutes: 20, km: 8, transfers: 1 } as const;
  const [measured] = findAptMatches(query, feed, network, new Map([[id, [mixed]]]));
  assert.deepEqual(measured.commutes, fallback.commutes);
  const [reference] = findAptMatches(query, feed, null, new Map([[id, [mixed]]]));
  assert.deepEqual(reference.commutes, [mixed]);
  assert.equal(reference.points.commute, null);
  assert.equal(fallback.points.commute, null);
  assert.equal(measured.points.commute, null);
  assert.equal(measured.priority, fallback.priority);
  assert.equal(measured.points.verifiedWeight, fallback.points.verifiedWeight);

  const exact = { ...mixed, boardings: { rail: 1, bus: 1 } };
  const [verified] = findAptMatches(query, feed, network, new Map([[id, [exact]]]));
  assert.deepEqual(verified.commutes, [exact]);
  assert.ok(verified.priority > measured.priority);
  assert.equal(verified.points.verifiedWeight - measured.points.verifiedWeight, 30);

  const walk = { mode: 'walk', source: 'kakao', minutes: 10, km: 0.75 } as const;
  const [walkOnly] = findAptMatches(query, feed, undefined, new Map([[id, [walk]]]));
  assert.deepEqual(walkOnly.commutes, [walk]);
  assert.ok(walkOnly.priority > verified.priority);
});

test('a local estimate cannot change the relative ranking of two otherwise identical candidates', () => {
  const stations: [number, number][] = [[37.428, 126.997], [37.390, 126.951]];
  const price = ['2026-11-25', 59.97, 215_000, 8] satisfies Sale;
  const feed = { directory: [
    { id: 'b', name: '나단지', grades: [], coordinates: stations[0] },
    { id: 'a', name: '가단지', grades: [] },
  ], prices: { b: [price], a: [price] } };
  const query = { minimum: 200_000, maximum: 230_000,
    workplaces: [{ number: 1, place: { coordinates: stations[1], label: '범계역', address: '범계역' } }] };
  const network = { updatedOn: '', stations, lines: [], edges: [[0, 1, 0] as [number, number, 0]] };
  const matches = findAptMatches(query, feed, network);
  assert.deepEqual(matches.map(item => item.complex.id), ['a', 'b']);
  assert.equal(matches[0].priority, matches[1].priority);
  assert.equal(matches[1].commutes[0]?.mode, 'rail');
});

test('only actual apartment entrances are marked scorable by the provider request packing', () => {
  const center: [number, number] = [37.428, 126.997];
  const gates: [number, number][] = Array.from({ length: 23 }, (_, index) => [center[0] + index / 10000, center[1]]);
  const [measured, overBudget, missingGates] = aptMeasuredOriginGroups([
    { coordinates: center, routeEntrances: gates.slice(0, 22) },
    { coordinates: center, routeEntrances: gates },
    { coordinates: center },
  ]);
  assert.equal(measured.centerFallback, false);
  assert.equal(measured.points.length, 22);
  assert.deepEqual(overBudget, { points: [center], centerFallback: true });
  assert.deepEqual(missingGates, overBudget);
});

test('query-budget coverage cannot give a checked candidate an unfair commute bonus', () => {
  const point: [number, number] = [37.428, 126.997];
  const price = ['2026-11-25', 59.97, 215_000, 8] satisfies Sale;
  const feed = { directory: [
    { id: 'b', name: '나단지', grades: [], coordinates: point },
    { id: 'a', name: '가단지', grades: [], coordinates: point },
  ], prices: { b: [price], a: [price] } };
  const office = { coordinates: point, label: '회사', address: '' };
  const query = { minimum: 200_000, maximum: 230_000, workplaces: [{ number: 1, place: office }] };
  const short = { source: 'kakao', mode: 'walk', minutes: 5, km: 0.4 } as const;
  const long = { ...short, minutes: 15, km: 1.2 };

  const halfChecked = findAptMatches(query, feed, null, new Map([['b', [short]]]));
  assert.deepEqual(halfChecked.map(item => item.complex.id), ['a', 'b']);
  assert.deepEqual(halfChecked[1].commutes, [short]);
  assert.equal(halfChecked[1].points.commute, null);
  assert.equal(halfChecked[1].priority, halfChecked[0].priority);
  assert.deepEqual(halfChecked[1].commuteComparison, [false]);

  const bothChecked = findAptMatches(query, feed, null, new Map([['b', [short]], ['a', [long]]]));
  assert.deepEqual(bothChecked.map(item => item.complex.id), ['b', 'a']);
  assert.deepEqual(bothChecked[0].commuteComparison, [true]);
  assert.ok(bothChecked[0].priority > bothChecked[1].priority);

  const bothWorkplaces = { ...query, workplaces: [...query.workplaces, { number: 2, place: office }] };
  const sharedOne = findAptMatches(bothWorkplaces, feed, null,
    new Map([['b', [short, null]], ['a', [long, short]]]));
  assert.deepEqual(sharedOne.map(item => item.complex.id), ['b', 'a']);
  assert.deepEqual(sharedOne[0].commuteComparison, [true, false]);
  assert.deepEqual(sharedOne[1].commuteComparison, [true, false]);
  assert.equal(sharedOne[0].points.verifiedWeight, sharedOne[1].points.verifiedWeight);
  assert.deepEqual(sharedOne[1].commutes, [long, short]);
});

test('registered entrance geometry can fill an estimated route when the centre is out of graph range', () => {
  const stations: [number,number][]=[[37.428,126.997],[37.390,126.951]];
  const network={updatedOn:'',stations,lines:[],edges:[[0,1,0] as [number,number,0]]};
  const query={minimum:200_000,maximum:230_000,workplaces:[{number:1,place:{coordinates:stations[1],label:'범계역',address:'범계역'}}]};
  const listing=['2026-11-25',59.97,215_000,8] satisfies Sale;
  const far={id:'far',name:'검증 단지',grades:[],coordinates:[37.454,126.997] as [number,number]};
  const feed={directory:[far],prices:{far:[listing]}};
  assert.equal(findAptMatches(query,feed,network)[0].commutes[0],null);
  const accessible={...far,routeEntrances:[[37.448,126.997] as [number,number]]};
  const match=findAptMatches(query,{...feed,directory:[accessible]},network)[0];
  assert.equal(match.commutes[0]?.mode,'rail');
  assert.equal(match.commutes[0]?.source,undefined);
  assert.equal(match.points.commute,null);
});
