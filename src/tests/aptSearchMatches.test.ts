import assert from 'node:assert/strict';
import test from 'node:test';
import { findAptMatches, findUnverifiedAptMatches } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';
import { aptProjectStatusUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';
import { REDEVELOPMENT_SEED_PROJECTS } from '../registry/redevelopmentRegistry';

const grades = Array.from({ length: 6 }, () => ({ grade: 3 }));
const directory = [{
  id: 'candidate', name: '평형 비교', grades,
  unitTypes: [49.9, 59.99, 60, 71.5, 84.9].map(area => ({ area, rooms: 2 })),
}, { id: 'no-sale', name: '거래 없음', grades }];
const prices: Record<string, Sale[]> = {
  candidate: [['2026-10-01', 49.9, 65_000, 12], ['2026-11-01', 49.9, 75_000, 12], ['2026-11-03', 84.9, 90_000, 8], ['2026-11-03', 71.5, 85_000, 10], ['2026-11-02', 59.99, 80_000, 9], ['2026-11-02', 60, 88_000, 9]],
};
const feed = { directory, prices };

test('budget search uses the highest qualifying sale from 40㎡ through 60㎡ and the latest sale per area', () => {
  const results = findAptMatches({ minimum: 70_000, maximum: 100_000, workplaces: [] }, feed);
  assert.deepEqual(results.map(({ complex, listing }) => [complex.id, listing[1]]), [['candidate', 60]]);
  assert.equal(findAptMatches({ minimum: 70_000, maximum: 79_000, workplaces: [] }, feed)[0].listing[1], 49.9);
  assert.equal(findAptMatches({ minimum: 60_000, maximum: 70_000, workplaces: [] }, feed).length, 0);
});

test('an unbounded search excludes complexes without an eligible sale', () => {
  const results = findAptMatches({ minimum: 0, maximum: Infinity, workplaces: [] }, feed);
  assert.deepEqual(results.map(row => [row.complex.id, row.price]), [['candidate', 88_000]]);
});

test('budget search requires confirmed rooms at the exact traded area, without rounding the area', () => {
  const sales: Sale[] = [
    ['2026-11-10', 40.67, 111_800, 2],
    ['2026-11-10', 39.99, 114_000, 2],
    ['2026-11-10', 40.671, 115_000, 2],
    ['2026-11-10', 49, 116_000, 2],
    ['2026-11-10', 55, 117_000, 2],
    ['2026-11-10', 59, 118_000, 2],
  ];
  const directory = [
    { id: 'verified', name: '방 수 확인', grades, unitTypes: [
      { area: 40.67, rooms: 2 },
      { area: 39.99, rooms: 2 },
      { area: 49, rooms: 2 },
      { area: 49, rooms: 1 },
      { area: 55, rooms: 0 },
    ] },
    { id: 'unknown', name: '방 수 미확인', grades },
  ];
  const results = findAptMatches({ minimum: 110_000, maximum: 120_000, workplaces: [] }, {
    directory, prices: { verified: sales, unknown: sales },
  });
  assert.deepEqual(results.map(({ complex, listing, rooms }) => [complex.id, listing, rooms]), [['verified', sales[0], 2]]);
});

test('each Apt redevelopment marker has its own registered project and status route', () => {
  assert.deepEqual(aptRedevelopmentPlaces.map(p => p.id).sort(), REDEVELOPMENT_SEED_PROJECTS.map(p => p.id).sort());
  assert.equal(aptProjectStatusUrl('gwacheon-89'), '/?view=redevelopment#/status/gwacheon-89');
});

test('affordable layouts pending verification remain visible without counting as confirmed matches', () => {
  const sale: Sale = ['2026-11-02', 49.9, 80_000, 9];
  const records = [
    { id: 'unverified', name: '방 미확인', grades },
    { id: 'one', name: '방 한 개', grades, unitTypes: [{ area: 49.9, rooms: 1 }, { area: 49.9, rooms: 0 }] },
    { id: 'confirmed', name: '방 두 개', grades, unitTypes: [{ area: 49.9, rooms: 2 }] },
  ];
  const current = { directory: records, prices: {
    unverified: [sale], one: [sale], confirmed: [sale, ['2026-11-03', 59.9, 85_000, 9] as Sale],
  } };
  const query = { minimum: 60_000, maximum: 100_000, workplaces: [] };
  assert.deepEqual(findAptMatches(query, current).map(row => row.complex.id), ['confirmed']);
  assert.deepEqual(findUnverifiedAptMatches(query, current).map(row => [row.complex.id, row.listing]), [['unverified', sale]]);
});

test('both result lists use inclusive 40㎡ and 60㎡ boundaries', () => {
  const areas = [39.99, 40, 59.99, 60, 60.01];
  const directory = areas.flatMap(area => [
    { id: 'verified-' + area, name: '확인', grades, unitTypes: [{ area, rooms: 2 }] },
    { id: 'unknown-' + area, name: '미확인', grades },
  ]);
  const prices: Record<string, Sale[]> = {};
  for (const area of areas) {
    prices['verified-' + area] = [['2026-11-02', area, 80_000, 9]];
    prices['unknown-' + area] = [['2026-11-02', area, 80_000, 9]];
  }
  const query = { minimum: 60_000, maximum: 100_000, workplaces: [] };
  const results = { directory, prices };
  for (const list of [findAptMatches(query, results), findUnverifiedAptMatches(query, results)]) {
    assert.deepEqual(list.map(row => row.listing[1]).sort((a, b) => a - b), [40, 59.99, 60]);
  }
});
