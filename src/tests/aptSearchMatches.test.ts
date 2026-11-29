import assert from 'node:assert/strict';
import test from 'node:test';
import { findAptMatches } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';
import { aptProjectStatusUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';
import { REDEVELOPMENT_SEED_PROJECTS } from '../registry/redevelopmentRegistry';

const grades = Array.from({ length: 6 }, () => ({ grade: 3 }));
const directory = [{ id: 'candidate', name: '평형 비교', grades }, { id: 'no-sale', name: '거래 없음', grades }];
const prices: Record<string, Sale[]> = {
  candidate: [['2026-10-01', 49.9, 65_000, 12], ['2026-11-01', 49.9, 75_000, 12], ['2026-11-03', 84.9, 90_000, 8]],
};
const feed = { directory, prices };

test('budget search includes every size without room metadata and uses the latest sale per size', () => {
  const results = findAptMatches({ minimum: 70_000, maximum: 100_000, workplaces: [] }, feed);
  assert.deepEqual(results.map(({ complex, listings }) => [complex.id, listings.map(row => row[1])]),
    [['candidate', [84.9, 49.9]]]);
  assert.equal(findAptMatches({ minimum: 60_000, maximum: 70_000, workplaces: [] }, feed).length, 0);
});

test('unpriced complexes stay discoverable in an unbounded search after priced matches', () => {
  const results = findAptMatches({ minimum: 0, maximum: Infinity, workplaces: [] }, feed);
  assert.deepEqual(results.map(row => [row.complex.id, row.price]), [['candidate', 90_000], ['no-sale', null]]);
});

test('each Apt redevelopment marker has its own registered project and status route', () => {
  assert.deepEqual(aptRedevelopmentPlaces.map(p => p.id).sort(), REDEVELOPMENT_SEED_PROJECTS.map(p => p.id).sort());
  assert.equal(aptProjectStatusUrl('gwacheon-89'), '/?view=redevelopment#/status/gwacheon-89');
});
