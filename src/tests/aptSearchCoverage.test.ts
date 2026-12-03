import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { selectAptSearchMonths } from '../housing/aptIndependentSearch.ts';
import { findAptMatches } from '../housing/aptSearchMatches.ts';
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
  const duration = trip?.duration;
  assert.ok(duration && duration.walking > 0 && duration.rail > 0 && duration.transfer > 0 && duration.waiting > 0);
  assert.ok(Math.abs(Object.values(duration).reduce((sum, minutes) => sum + minutes, 0) - trip.minutes) < 1e-9);
});
