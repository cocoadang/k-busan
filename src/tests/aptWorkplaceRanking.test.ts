import assert from 'node:assert/strict';
import test from 'node:test';
import { aptPriority, parseWorkplaceCoordinates, straightLineKm } from '../housing/aptWorkplaceRanking';

const sixThrees = [3, 3, 3, 3, 3, 3];
const range = [60_000, 80_000] as const;

test('two workplaces are weighted equally and both influence priority', () => {
  const nearBoth = aptPriority([2, 3], 70_000, range, sixThrees);
  assert.equal(nearBoth, aptPriority([3, 2], 70_000, range, sixThrees));
  assert.ok(nearBoth > aptPriority([2, 25], 70_000, range, sixThrees));
  assert.ok(nearBoth > aptPriority([2, null], 70_000, range, sixThrees));
});

test('lower prices and higher location scores increase priority with or without a workplace', () => {
  for (const distances of [[], [3]]) {
    assert.ok(aptPriority(distances, 60_000, range, sixThrees) > aptPriority(distances, 80_000, range, sixThrees));
    assert.ok(aptPriority(distances, 70_000, range, [5, 5, 5, 5, 5, 5]) > aptPriority(distances, 70_000, range, sixThrees));
  }
  assert.equal(aptPriority([0], 70_000, [70_000, 70_000], [5, 5, 5, 5, 5, 5]), 100);
});

test('Korean coordinates use latitude first and return straight-line kilometres', () => {
  assert.deepEqual(parseWorkplaceCoordinates('37.5685, 126.9807'), [37.5685, 126.9807]);
  assert.equal(parseWorkplaceCoordinates('126.9807, 37.5685'), null);
  assert.equal(straightLineKm([37.5, 127], [37.5, 127]), 0);
  const km = straightLineKm([37.5, 127], [37.6, 127]);
  assert.ok(km > 11 && km < 11.2);
});
