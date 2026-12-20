import assert from 'node:assert/strict';
import test from 'node:test';
import { aptBudgetPricePoints, aptLivingRankPoints, aptPriorityBreakdown, aptCommutePoints, aptCommuteScore, compareAptCommutes, verifiedAptCommuteScore, aptPriority, parseWorkplaceCoordinates, straightLineKm } from '../housing/aptWorkplaceRanking';

const sixFives = [5, 5, 5, 5, 5, 5];
const range = [60_000, 80_000] as const;
const walk = (minutes: number) => ({minutes, mode: 'walk', source: 'kakao'} as const);

test('two workplaces are weighted equally and both influence priority', () => {
  const nearBoth = aptPriority([walk(2), walk(3)], 70_000, range, sixFives);
  assert.equal(nearBoth, aptPriority([walk(3), walk(2)], 70_000, range, sixFives));
  assert.ok(nearBoth > aptPriority([walk(2), walk(25)], 70_000, range, sixFives));
  assert.ok(nearBoth > aptPriority([walk(2), null], 70_000, range, sixFives));
});

test('higher prices within the budget and higher location scores increase priority with or without a workplace', () => {
  for (const distances of [[], [walk(3)]]) {
    assert.ok(aptPriority(distances, 80_000, range, sixFives) > aptPriority(distances, 60_000, range, sixFives));
    assert.ok(aptPriority(distances, 70_000, range, [10, 10, 10, 10, 10, 10]) > aptPriority(distances, 70_000, range, sixFives));
  }
  assert.equal(aptPriority([walk(0)], 70_000, [70_000, 70_000], [10, 10, 10, 10, 10, 10], 1), 100);
});

test('Korean coordinates use latitude first and return straight-line kilometres', () => {
  assert.deepEqual(parseWorkplaceCoordinates('37.5685, 126.9807'), [37.5685, 126.9807]);
  assert.equal(parseWorkplaceCoordinates('126.9807, 37.5685'), null);
  assert.equal(straightLineKm([37.5, 127], [37.5, 127]), 0);
  const km = straightLineKm([37.5, 127], [37.6, 127]);
  assert.ok(km > 11 && km < 11.2);
});

test('price and living-tier weights are independent of office count', () => {
  for (const routes of [[walk(10)], [walk(10), walk(10)], []]) {
    const gap = aptPriority(routes, range[1], range, sixFives) - aptPriority(routes, range[0], range, sixFives);
    assert.equal(gap, 7.5);
    assert.equal(aptPriority(routes, 60_000, range, sixFives, 1) - aptPriority(routes, 60_000, range, sixFives, 5), 30);
  }
});

test('price points use the entered maximum across one-sided and two-sided budgets', () => {
  const budget = [200_000, 220_000] as const;
  assert.equal(aptBudgetPricePoints(200_000, budget)?.toFixed(1), '27.3');
  assert.equal(aptBudgetPricePoints(218_000, budget)?.toFixed(1), '29.7');
  assert.equal(aptBudgetPricePoints(218_000, budget), aptBudgetPricePoints(218_000, [0, 220_000]));
  assert.equal(aptBudgetPricePoints(220_000, budget), 30);
  assert.equal(aptBudgetPricePoints(240_000, budget), 20);
  assert.equal(aptBudgetPricePoints(218_000, [150_000, Infinity]), null);
  assert.equal(aptBudgetPricePoints(200_000, [0, 0]), null);
});

test('living tier points use the fixed tier scale', () => {
  assert.equal(aptLivingRankPoints(undefined), null);
  assert.equal(aptLivingRankPoints(2.5), 18.75);
  assert.equal(aptLivingRankPoints(5.2), 0);
});

test('missing tier or commuting evidence is not turned into a confirmed zero', () => {
  const points = aptPriorityBreakdown([walk(5), null], 60_000, range, sixFives);
  assert.equal(points.tier, null);
  assert.equal(points.commute, 10);
  assert.equal(points.verifiedWeight, 60);
  assert.equal(aptPriorityBreakdown([null], 60_000, range, sixFives, 2).commute, null);
});

test('a single workplace uses the same configured 30:30:20:20 split as two', () => {
  const near = aptPriorityBreakdown([walk(4)], range[1], range, [0, 0, 0, 0, 0, 0], 1);
  const twoNear = aptPriorityBreakdown([walk(4),walk(4)], range[1], range, [0, 0, 0, 0, 0, 0], 1);
  assert.deepEqual(near, {price:30,tier:30,location:0,commute:20,verifiedWeight:100});
  assert.deepEqual(near, twoNear);
  assert.deepEqual(aptPriorityBreakdown([null], range[1], range, sixFives, 1),
    {price:30,tier:30,location:10,commute:null,verifiedWeight:80});
});

test('each door-to-door commute scores one point from ninety minutes onward', () => {
  assert.deepEqual([5, 25, 45, 65, 75, 90, 120].map(aptCommutePoints), [100, 70, 40, 10, 6.4, 1, 1]);
  assert.ok(aptCommutePoints(89.9) > 1);
  assert.equal(aptCommutePoints(null), 0);
  assert.ok(Math.abs(aptPriority([walk(5), walk(90)], range[1], range, [0, 0, 0, 0, 0, 0]) - 40.1) < 1e-9);
});

test('with two offices, location and the average of both commute scores contribute 20 points each', () => {
  const low = [0, 0, 0, 0, 0, 0];
  const high = [10, 10, 10, 10, 10, 10];
  assert.equal(aptPriority([null, null], range[1], range, high), 50);
  assert.equal(aptPriority([walk(5), walk(5)], range[1], range, low), 50);
  assert.equal(aptPriority([walk(5), null], range[1], range, low), 40);
  assert.equal(aptPriority([walk(5), walk(5)], range[1], range, high, 1), 100);
});


test('the first subway boarding and each subsequent train reduce route and overall priority', () => {
  const minutes = 40;
  const scores = [0, 1, 2, 3].map(railTransfers => aptCommutePoints({ minutes, railTransfers }));
  assert.deepEqual(scores, [37.5, 27.5, 17.5, 7.5]);
  assert.equal(aptCommutePoints({ minutes: 75, railTransfers: 3 }), 1);
  assert.equal(aptCommutePoints({ minutes }), 47.5);
  const railRoute = (subwayChanges: number) => ({minutes, source: 'kakao', mode: 'rail',
    railTransfers: subwayChanges, boardings: {rail: subwayChanges + 1, bus: 0}} as const);
  const commute = [railRoute(1), railRoute(1)];
  const penalized = [railRoute(2), commute[1]];
  assert.ok(Math.abs(aptPriority(commute, 70_000, range, sixFives)
    - aptPriority(penalized, 70_000, range, sixFives) - 1.5) < 1e-9);
});


test('the boarding mode sets the deduction for each leg and preserves the one-point floor', () => {
  assert.equal(aptCommutePoints({ mode: 'walk', minutes: 40 }), 47.5);
  assert.equal(aptCommutePoints({ mode: 'rail', minutes: 40, transfers: 0 }), 37.5);
  assert.equal(aptCommutePoints({ mode: 'bus', minutes: 40, transfers: 0 }), 27.5);
  assert.equal(aptCommutePoints({ mode: 'bus', minutes: 40, transfers: 1 }), 7.5);
  assert.equal(aptCommutePoints({ mode: 'mixed', minutes: 40, transfers: 2 }), 7.5);
  assert.equal(aptCommutePoints({ mode: 'mixed', minutes: 40, boardings: { rail: 1, bus: 2 } }), 1);
  assert.deepEqual(aptCommuteScore({ mode: 'mixed', minutes: 65, transfers: 1 }), {
    points: 1, railPenalty: 10, busPenalty: 20, deducted: 9,
  });
  assert.ok(compareAptCommutes({ source: 'kakao', mode: 'rail', minutes: 32, km: 12, transfers: 0, boardings: { rail: 1, bus: 0 } },
    { source: 'kakao', mode: 'mixed', minutes: 25, km: 11, transfers: 1, boardings: { rail: 1, bus: 1 } }) < 0);
});

test('production ranking admits only provider walk or mode-consistent explicit boarding evidence', () => {
  const estimated = { mode: 'rail', minutes: 9, km: 3, railTransfers: 0 } as const;
  const incomplete = { source: 'kakao', mode: 'mixed', minutes: 10, km: 3, transfers: 1 } as const;
  const exact = { ...incomplete, minutes: 20, transfers: 2, boardings: { rail: 1, bus: 2 } };
  for (const route of [estimated, incomplete, 5, { ...exact, transfers: 1 },
    { ...exact, boardings: { rail: 0, bus: 3 } }, { ...exact, boardings: { rail: 1.5, bus: 1.5 } }]) {
    assert.equal(verifiedAptCommuteScore(route), null);
    assert.deepEqual(aptPriorityBreakdown([route], range[0], range, sixFives),
      aptPriorityBreakdown([null], range[0], range, sixFives));
  }
  assert.equal(verifiedAptCommuteScore(exact)?.points, 27.5);
  assert.equal(verifiedAptCommuteScore({ ...exact, minutes: 90 })?.points, 1);
  assert.equal(verifiedAptCommuteScore(walk(15))?.points, 85);
  assert.ok(compareAptCommutes(exact, incomplete) < 0);
  assert.ok(compareAptCommutes(estimated, { ...estimated, minutes: 10 }) < 0);
});

test('no missing hex axis ever supplies 5/10 or contributes to the available denominator', () => {
  for (const [routes, weight] of [[[],20/6], [[walk(5)],20/6], [[walk(5),null],20/6]] as const) {
    const complete = aptPriorityBreakdown([...routes], 60_000, range, [10,0,5,5,5,5], 1);
    const sparse = aptPriorityBreakdown([...routes], 60_000, range, [10,0,5,null,NaN,Infinity], 1);
    assert.equal(sparse.location, 1.5 * weight);
    assert.ok(Math.abs(complete.verifiedWeight - sparse.verifiedWeight - 3 * weight) < 1e-9);
    const absent = aptPriorityBreakdown([...routes], 60_000, range, [null,null,null,null,null,null], 1);
    assert.equal(absent.location, null);
    assert.ok(Math.abs(complete.verifiedWeight - absent.verifiedWeight - 6 * weight) < 1e-9);
  }
});

test('full evidence is out of 100, one of two comparable offices out of 90, no commute evidence out of 80', () => {
  const hex = Array(6).fill(10);
  for (const [routes, commute, max] of [
    [[walk(5), walk(5)], 20, 100], [[walk(5)], 20, 100], [[walk(5), null], 10, 90],
    [[null, null], null, 80], [[], null, 80],
  ] as const) {
    assert.deepEqual(aptPriorityBreakdown([...routes], range[1], range, hex, 1),
      { price: 30, tier: 30, location: 20, commute, verifiedWeight: max });
  }
});
