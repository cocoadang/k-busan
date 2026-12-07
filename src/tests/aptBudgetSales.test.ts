import assert from 'node:assert/strict';
import test from 'node:test';
import { excludeUnusuallyLowSales, type Sale } from '../housing/aptBudgetSales';

test('omits an unusually low sale when nearby same-size prices support the exclusion', () => {
  const sales: Sale[] = [
    ['2026-11-24', 59.9, 79000, 7],
    ['2026-11-14', 59.85, 99500, 4],
    ['2026-10-21', 59.95, 100000, 9],
    ['2026-10-13', 59.9, 105000, 11],
  ];
  assert.deepEqual(excludeUnusuallyLowSales('complex', sales), sales.slice(1));
});

test('keeps sparse sales and does not use different sizes, first floors, old sales, or duplicate rows as peers', () => {
  const sales: Sale[] = [
    ['2026-11-24', 59.9, 70000, 7],
    ['2026-11-14', 59.9, 100000, 4],
    ['2026-11-14', 59.9, 100000, 4],
    ['2026-10-21', 59.9, 100000, 1],
    ['2026-10-13', 60.5, 105000, 11],
    ['2026-07-13', 59.9, 105000, 11],
  ];
  assert.deepEqual(excludeUnusuallyLowSales('complex', sales), [sales[0], ...sales.slice(2)]);
});

test('omits the reviewed Munjeong Siyoung transaction while keeping the other unit sizes', () => {
  const sales: Sale[] = [
    ['2026-10-24', 25.65, 78700, 9],
    ['2026-10-15', 46.26, 92500, 7],
    ['2026-11-14', 35.46, 90000, 3],
    ['2026-11-05', 39.69, 121500, 5],
  ];
  assert.deepEqual(excludeUnusuallyLowSales('A13820007', sales), [sales[0], ...sales.slice(2)]);
  assert.deepEqual(excludeUnusuallyLowSales('another-complex', sales), sales);
});

test('uses verified historical comparables when the current feed has been reduced to one sale per size', () => {
  const sales: Sale[] = [
    ['2026-10-31', 134.98, 93000, 10],
    ['2026-10-30', 135, 120000, 15],
    ['2026-11-19', 102, 109000, 6],
  ];
  assert.deepEqual(excludeUnusuallyLowSales('A46512002', sales), sales.slice(1));
  assert.deepEqual(excludeUnusuallyLowSales('another-complex', sales), sales);
});
