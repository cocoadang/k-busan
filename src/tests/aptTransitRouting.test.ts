import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';

const network: AptTransitNetwork = {
  updatedOn: '2026-11-29',
  lines: ['1', '2'],
  stations: [[37.5, 126.9], [37.5, 126.96], [37.501, 126.96], [37.5, 127.02]],
  edges: [[0, 1, 0], [1, 2, 1], [2, 3, 0]],
};

test('finds a directed rail trip through a transfer, including first and last mile', () => {
  const plan = aptCommutePlanner(network, [[37.502, 127.02], [37.8, 127.2]]);
  const [trip, missing] = plan([37.502, 126.9]);
  assert.equal(trip?.mode, 'rail');
  assert.ok(trip!.km > 12);
  assert.ok(trip!.minutes > 25);
  assert.equal(missing, null);
  assert.deepEqual(aptCommutePlanner(network, [[37.502, 126.9]])([37.502, 127.02]), [null]);
});

test('supports short walking trips without a rail connection', () => {
  assert.equal(aptCommutePlanner(network, [[37.502, 126.9]])([37.503, 126.9])[0]?.mode, 'walk');
});
