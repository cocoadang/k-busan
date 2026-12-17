import assert from 'node:assert/strict';
import test from 'node:test';
import { selectVerifiedAptSearchGap } from '../housing/aptVerifiedSearchGaps';
import fixture from '../housing/aptVerifiedSearchGapSales.20261207.json';
import type { Sale } from '../housing/aptBudgetSales';

const latest = {
  A42374401: ['2026-08-31', 59.9858, 121500, 9, 35051],
  A44693813: ['2026-08-21', 59.783, 94000, 10, 38961],
  A48092612: ['2026-07-06', 59.983, 29800, 18, 58045],
  A10022727: ['2026-06-14', 59.96, 36400, 5, 70545],
} as const;
const monthRecord = () => ({ reconcile: (checked: Sale[]) => checked });
const selectedMonths = new Set(['202609','202610','202611','202612']);
const id = 'A42374401';
const identity = { id, ...fixture.complexes[id] };
const august = latest[id].slice(0, 4).join('|');
const earlierAugust = '2026-08-14|59.9933|114000|2';
const expectedJuly = ['2026-07-01', 59.9933, 121000, 28];

test('no qualifying baseline sale: all four exact verified fallbacks keep normal price and date units', () => {
  assert.equal(Object.values(fixture.complexes).flatMap(row => row.rows).length, 45);
  for (const code of Object.keys(latest) as (keyof typeof latest)[]) {
    const price = selectVerifiedAptSearchGap({ id: code, ...fixture.complexes[code] }, [], undefined, '202612', selectedMonths, monthRecord);
    assert.deepEqual(price?.sale, latest[code].slice(0, 4));
    assert.equal(price?.evidence.recordNo, latest[code][4]);
    assert.equal(price?.evidence.observedOn, '2026-12-07');
    assert.match(price?.evidence.sha256 ?? '', /^[a-f0-9]{64}$/u);
  }
});

test('identical area still needs verified complex and road, and ordinary sales retain priority', () => {
  assert.equal(selectVerifiedAptSearchGap({ ...identity, address: '경기도 광명시 광덕산로 28' }, [], undefined,
    '202612', selectedMonths, monthRecord), undefined);
  assert.equal(selectVerifiedAptSearchGap({ ...identity, lawd: '41150' }, [], undefined,
    '202612', selectedMonths, monthRecord), undefined);
  assert.equal(selectVerifiedAptSearchGap(identity, [['2026-09-01', 59.9858, 100000, 7]], undefined,
    '202612', selectedMonths, monthRecord), undefined);
  assert.equal(selectVerifiedAptSearchGap(identity, [], ['2026-08-01', 59.9858, 110000, 7],
    '202612', selectedMonths, monthRecord), undefined);
});

test('archive cancellation, current cancellation, direct trades and ambiguous identity veto checked rows', () => {
  const veto = (vetoField: 'archiveCancelled' | 'liveCancelled' | 'liveDirect') =>
    selectVerifiedAptSearchGap(identity, [], undefined, '202612', selectedMonths, month => ({
      ...monthRecord(),
      [vetoField]: month === '202608' ? [august] : [],
    }));
  for (const vetoField of ['archiveCancelled', 'liveCancelled', 'liveDirect'] as const)
    assert.equal(veto(vetoField)?.sale.join('|'), earlierAugust);
  const unresolved = selectVerifiedAptSearchGap(identity, [], undefined, '202612', selectedMonths, month => ({
    ...monthRecord(), liveUnresolved: month === '202608' ? [id] : [],
  }));
  assert.deepEqual(unresolved?.sale, expectedJuly);
});

test('existing monthly reconciliation may supersede the export and no search month is re-labeled older', () => {
  const superseded = selectVerifiedAptSearchGap(identity, [], undefined, '202612', selectedMonths, month => ({
    reconcile: checked => month === '202608' ? [['2026-08-30', 59.9858, 120000, 7]] : checked,
  }));
  assert.deepEqual(superseded?.sale, expectedJuly);
  const activeWindow = selectVerifiedAptSearchGap(identity, [], undefined, '202612',
    new Set([...selectedMonths,'202608']), monthRecord);
  assert.deepEqual(activeWindow?.sale, expectedJuly);
});

test('raw evidence does not retain exact same-key cancellation/direct collisions', () => {
  const all = Object.values(fixture.complexes).flatMap(value => value.rows.map(row => row.slice(0, 4).join('|')));
  for (const veto of ['2026-02-28|59.9858|118000|11','2025-12-01|59.9858|100500|11','2026-04-17|59.783|90000|13'])
    assert.equal(all.includes(veto), false);
});
