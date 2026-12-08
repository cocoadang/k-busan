import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingPriceRows, type AptTierComplex } from '../housing/aptLivingPriceMap';
import reviewed from '../housing/aptPyeongchonReviewed.json';
import expansion from '../housing/aptExpansionComparables.json';
import type { Sale } from '../housing/aptBudgetSales';

test('평촌은 사용자 지도에 보이는 대표 5곳만 선택하고 공식 거래와 지도 좌표를 보존한다', () => {
  const makeComplex = (id: string, name: string, homes: number, coordinates: [number, number]): AptTierComplex =>
    ({ id, name, district: '안양시 동안구', dong: '호계동', homes, coordinates });
  const directory = [
    makeComplex('A10020714', '아크로베스티뉴', 1011, [37.3871636, 126.9484287]),
    makeComplex('A10022268', '평촌트리지아 아파트', 2417, [37.3814779, 126.9506695]),
    makeComplex('outsider', '화면 밖 단지', 2886, [37.3734393, 126.9607]),
  ];
  const months = ['202512', ...Array.from({ length: 11 }, (_, index) => '2026' + String(index + 1).padStart(2, '0'))];
  const verifiedDuplicate = reviewed.complexes.find(c => c.kaptId === 'A10022268')!.rows
    .find(r => r[0] === '2026-08-14')!.slice(0, 4) as Sale;
  const prices: Record<string, Sale[]> = { outsider: [['2026-08-01', 59, 400000, 12]] };
  const calc = (priceInput: typeof prices) => aptLivingPriceRows({
    directory, prices: priceInput, months, priceBasis: 'highest-unit-price', minimumHouseholds: 400,
    householdWeight: true, referenceHouseholds: expansion.homes,
  }).rows.find(row => row.name === '평촌')!;
  const row = calc(prices);
  assert.deepEqual(row.rankedComparisons.map(c => c.name), [
    '아크로베스티뉴', '향촌현대5차', '평촌트리지아', '귀인마을현대홈타운', '향촌현대4차',
  ]);
  assert.deepEqual(row.rankedComparisons.map(c => c.price), [125420, 118276, 118039, 116717, 114181]);
  assert.deepEqual(row.rankedComparisons.map(c => c.tradeKind), [2, 0, 0, 0, 0]);
  assert.equal(row.rankedComparisons.filter(c => c.coordinates?.length === 2).length, 5);
  const withCanonicalDuplicate = calc({ ...prices, A10022268: [verifiedDuplicate] });
  assert.deepEqual(withCanonicalDuplicate.rankedComparisons, row.rankedComparisons);
});
