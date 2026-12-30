import test from 'node:test';
import assert from 'node:assert/strict';
import { changeMeasurement, distanceMeters, formatDistance, measurePath, type Measurement } from '../../apps/apt/screens/aptDistance';

test('meter distances use geographic coordinates, including the shorter longitude scale around Seoul', () => {
  const north = distanceMeters([37.5, 127], [37.501, 127]);
  const east = distanceMeters([37.5, 127], [37.5, 127.001]);
  assert.ok(Math.abs(north - 111.195) < 0.01);
  assert.ok(Math.abs(east - 88.217) < 0.01);
  assert.equal(distanceMeters([37.5, 127], [37.5, 127]), 0);
  assert.equal(distanceMeters([37.5, 127.001], [37.5, 127]), east);
  assert.ok(Math.abs(distanceMeters([0, 179.999], [0, -179.999]) - 222.39) < 0.01);
});

test('returning to the start counts every segment without rounding each leg', () => {
  const route = measurePath([[37.5, 127], [37.501004, 127], [37.5, 127]]);
  assert.equal(route.legs.length, 2);
  assert.equal(route.total, route.legs[0] * 2);
  assert.equal(formatDistance(route.legs[0]), '112m');
  assert.equal(formatDistance(route.total), '223m');
  assert.equal(formatDistance(0.4), '1m 미만');
  assert.equal(formatDistance(999), '999m');
  assert.equal(formatDistance(999.8), '1.00km');
  assert.equal(formatDistance(1323.4), '1.32km');
});

test('map taps only affect an active, unfinished path and invalid or duplicate taps are ignored', () => {
  const first = { point: [37.5, 127] as [number, number] };
  assert.equal(changeMeasurement(null, first), null);
  const empty = changeMeasurement(null, 'toggle')!;
  const one = changeMeasurement(empty, first)!;
  assert.equal(changeMeasurement(one, 'finish'), one);
  assert.equal(changeMeasurement(one, first), one);
  assert.equal(changeMeasurement(one, { point: [37.50000001, 127] }), one);
  assert.equal(changeMeasurement(one, { point: [NaN, 127] }), one);
  assert.equal(changeMeasurement(one, { point: [127, 37.5] }), one);
  const two = changeMeasurement(one, { point: [37.51, 127] })!;
  const finished = changeMeasurement(two, 'finish')!;
  assert.equal(finished.finished, true);
  assert.equal(changeMeasurement(finished, first), finished);
  assert.equal(changeMeasurement(finished, 'undo'), finished);
  assert.deepEqual(changeMeasurement(finished, 'resume'), two);
  assert.deepEqual(changeMeasurement(finished, 'reset'), empty);
});

test('undo, clear and exit retain no points in the next measurement', () => {
  const state: Measurement = { points: [[37.5, 127], [37.51, 127], [37.51, 127.01]], finished: false };
  const shorter = changeMeasurement(state, 'undo')!;
  assert.equal(state.points.length, 3);
  assert.deepEqual(shorter.points, state.points.slice(0, 2));
  assert.deepEqual(changeMeasurement(shorter, 'reset')?.points, []);
  assert.equal(changeMeasurement(shorter, 'close'), null);
  assert.equal(changeMeasurement(shorter, 'toggle'), null);
  assert.deepEqual(changeMeasurement(null, 'toggle')?.points, []);
});
