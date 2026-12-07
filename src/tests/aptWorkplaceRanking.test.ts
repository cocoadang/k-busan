import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCommutePoints, aptCommuteScore, compareAptCommutes, aptPriority, parseWorkplaceCoordinates, straightLineKm } from '../housing/aptWorkplaceRanking';

const sixFives = [5, 5, 5, 5, 5, 5];
const range = [60_000, 80_000] as const;

test('two workplaces are weighted equally and both influence priority', () => {
  const nearBoth = aptPriority([2, 3], 70_000, range, sixFives);
  assert.equal(nearBoth, aptPriority([3, 2], 70_000, range, sixFives));
  assert.ok(nearBoth > aptPriority([2, 25], 70_000, range, sixFives));
  assert.ok(nearBoth > aptPriority([2, null], 70_000, range, sixFives));
});

test('higher prices and higher location scores increase priority with or without a workplace', () => {
  for (const distances of [[], [3]]) {
    assert.ok(aptPriority(distances, 80_000, range, sixFives) > aptPriority(distances, 60_000, range, sixFives));
    assert.ok(aptPriority(distances, 70_000, range, [10, 10, 10, 10, 10, 10]) > aptPriority(distances, 70_000, range, sixFives));
  }
  assert.equal(aptPriority([0], 70_000, [70_000, 70_000], [10, 10, 10, 10, 10, 10]), 100);
});

test('Korean coordinates use latitude first and return straight-line kilometres', () => {
  assert.deepEqual(parseWorkplaceCoordinates('37.5685, 126.9807'), [37.5685, 126.9807]);
  assert.equal(parseWorkplaceCoordinates('126.9807, 37.5685'), null);
  assert.equal(straightLineKm([37.5, 127], [37.5, 127]), 0);
  const km = straightLineKm([37.5, 127], [37.6, 127]);
  assert.ok(km > 11 && km < 11.2);
});

test('a full price-score increase is worth 25 points with one office, 40 with two and 75 without', () => {
  for (const [routes, expected] of [[[10], 25], [[10, 10], 40], [[], 75]] as const) {
    const distances = [...routes];
    const gap = aptPriority(distances, 80_000, range, sixFives) - aptPriority(distances, 60_000, range, sixFives);
    assert.ok(Math.abs(gap - expected) < 1e-9);
  }
});

test('a four-minute commute beats an hour-long commute even with the lowest price and location grades', () => {
  const near = aptPriority([4], 60_000, range, [0, 0, 0, 0, 0, 0]);
  const far = aptPriority([61], 80_000, range, [10, 10, 10, 10, 10, 10]);
  assert.ok(near > far);
  assert.ok(far > aptPriority([null], 80_000, range, [10, 10, 10, 10, 10, 10]));
});

test('each door-to-door commute scores one point from ninety minutes onward', () => {
  assert.deepEqual([5, 25, 45, 65, 75, 90, 120].map(aptCommutePoints), [100, 70, 40, 10, 6.4, 1, 1]);
  assert.ok(aptCommutePoints(89.9) > 1);
  assert.equal(aptCommutePoints(null), 0);
  assert.ok(Math.abs(aptPriority([5, 90], 60_000, range, [0, 0, 0, 0, 0, 0]) - 15.15) < 1e-9);
});

test('with two offices, location and the average of both commute scores contribute 30 points each', () => {
  const low = [0, 0, 0, 0, 0, 0];
  const high = [10, 10, 10, 10, 10, 10];
  assert.equal(aptPriority([null, null], range[0], range, high), 30);
  assert.equal(aptPriority([5, 5], range[0], range, low), 30);
  assert.equal(aptPriority([5, null], range[0], range, low), 15);
  assert.equal(aptPriority([5, 5], range[1], range, high), 100);
});


test('the first subway boarding and each subsequent train reduce route and overall priority', () => {
  const minutes = 40;
  const scores = [0, 1, 2, 3].map(railTransfers => aptCommutePoints({ minutes, railTransfers }));
  assert.deepEqual(scores, [37.5, 27.5, 17.5, 7.5]);
  assert.equal(aptCommutePoints({ minutes: 75, railTransfers: 3 }), 1);
  assert.equal(aptCommutePoints({ minutes }), 47.5);
  const commute = [{ minutes, railTransfers: 1 }, { minutes, railTransfers: 1 }];
  const penalized = [{ minutes, railTransfers: 2 }, commute[1]];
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
  assert.ok(compareAptCommutes({ mode: 'rail', minutes: 32, km: 12, transfers: 0 },
    { mode: 'mixed', minutes: 25, km: 11, transfers: 1 }) < 0);
});
