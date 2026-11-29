import assert from 'node:assert/strict';
import test from 'node:test';
import { findAptMatches } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';
import { aptProjectStatusUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';
import { REDEVELOPMENT_SEED_PROJECTS } from '../registry/redevelopmentRegistry';

const grades = Array.from({ length: 6 }, () => ({ grade: 3 }));
const directory = [{ id: 'candidate', name: '평형 비교', grades }, { id: 'no-sale', name: '거래 없음', grades }];
const prices: Record<string, Sale[]> = {
  candidate: [['2026-10-01', 49.9, 65_000, 12], ['2026-11-01', 49.9, 75_000, 12], ['2026-11-03', 84.9, 90_000, 8], ['2026-11-03', 71.5, 85_000, 10], ['2026-11-02', 59.99, 80_000, 9], ['2026-11-02', 60, 88_000, 9]],
};
const feed = { directory, prices };

test('budget search uses the highest qualifying sale below 60㎡ and the latest sale per area', () => {
  const results = findAptMatches({ minimum: 70_000, maximum: 100_000, workplaces: [] }, feed);
  assert.deepEqual(results.map(({ complex, listings }) => [complex.id, listings.map(row => row[1])]),
    [['candidate', [59.99]]]);
  assert.deepEqual(findAptMatches({ minimum: 70_000, maximum: 79_000, workplaces: [] }, feed)[0].listings.map(row => row[1]), [49.9]);
  assert.equal(findAptMatches({ minimum: 60_000, maximum: 70_000, workplaces: [] }, feed).length, 0);
});

test('an unbounded search excludes complexes without an eligible sale', () => {
  const results = findAptMatches({ minimum: 0, maximum: Infinity, workplaces: [] }, feed);
  assert.deepEqual(results.map(row => [row.complex.id, row.price]), [['candidate', 80_000]]);
});

test('each Apt redevelopment marker has its own registered project and status route', () => {
  assert.deepEqual(aptRedevelopmentPlaces.map(p => p.id).sort(), REDEVELOPMENT_SEED_PROJECTS.map(p => p.id).sort());
  assert.equal(aptProjectStatusUrl('gwacheon-89'), '/?view=redevelopment#/status/gwacheon-89');
});
