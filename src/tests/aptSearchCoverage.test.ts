import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { selectAptSearchMonths } from '../housing/aptIndependentSearch.ts';
import { aptCommutePlanner } from '../housing/aptTransitRouting.ts';

test('an incomplete new month keeps the most recent saved three months', () => {
  const recent = ['202610', '202611', '202612'];
  assert.deepEqual(selectAptSearchMonths(recent, ['202609', '202610', '202611']), ['202609', ...recent]);
  assert.deepEqual(selectAptSearchMonths(recent, ['202609', ...recent]), recent);
});

test('the rail commute includes walking, riding, transfers and boarding wait', () => {
  const stations: [number, number][] = [[37.5, 127], [37.55, 127], [37.55, 127.001], [37.6, 127.001]];
  const plan = aptCommutePlanner({ updatedOn: '', stations, lines: [], edges: [[0, 1, 0], [1, 2, 1], [2, 3, 0]] }, [[37.601, 127.001]]);
  const [trip] = plan([37.499, 127]);
  assert.equal(trip?.mode, 'rail');
  const duration = trip?.duration;
  assert.ok(duration && duration.walking > 0 && duration.rail > 0 && duration.transfer > 0 && duration.waiting > 0);
  assert.ok(Math.abs(Object.values(duration).reduce((sum, minutes) => sum + minutes, 0) - trip.minutes) < 1e-9);
});
