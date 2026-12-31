import test from 'node:test';
import assert from 'node:assert/strict';
import { aptMarketWindow, brokeredAptRows, directOnlyKeys, guardAptMonth, molitSale, retryEmptyAptMonth } from '../housing/aptTradeRules.ts';
import type { Sale } from '../housing/aptBudgetSales';

const raw = { dealYear:'2026', dealMonth:'11', dealDay:'30', floor:'-1', excluUseAr:'59.971', dealAmount:'110,000' };
const broker: Sale = ['2026-11-30', 59.971, 110000, -1];
const direct: Sale = ['2026-11-30', 59.971, 90000, -1];

test('empty input cannot replace a populated legacy or counted month, but new months and explicit withdrawals pass', () => {
  const snapshot = (data?: Record<string,unknown>) => ({exists: !!data, get: (field:string) => data?.[field]});
  for (const data of [{salesJson:JSON.stringify({A:[broker]})}, {cancelledJson:JSON.stringify({A:[broker.join('|')]})},
    {directJson:JSON.stringify({A:[direct.join('|')]})}, {rawCount:1}, {audit:{fetched:1}}, {unresolved:['A']}]) {
    assert.throws(() => guardAptMonth(snapshot(data), 0), /MOLIT_EMPTY_REPLACEMENT/);
    assert.doesNotThrow(() => guardAptMonth(snapshot(data), 1));
  }
  assert.doesNotThrow(() => guardAptMonth(snapshot(), 0));
  assert.doesNotThrow(() => guardAptMonth(snapshot({salesJson:'{}', cancelledJson:'{}', rawCount:0}), 0));
});

test('one retry confirms surprising empty inputs and reports persistent failure', async () => {
  const attempts: boolean[] = [];
  const tryWrite = async (retry: boolean) => {
    attempts.push(retry);
    guardAptMonth({exists:true,get: field => field === 'rawCount' ? 3 : undefined}, 0);
  };
  await assert.rejects(retryEmptyAptMonth(tryWrite), /MOLIT_EMPTY_REPLACEMENT/);
  assert.deepEqual(attempts, [false, true]);
  assert.equal(await retryEmptyAptMonth(async retry => retry ? true : tryWrite(retry)), true);
});

test('calendar validity, month, exact area and basement floor survive the shared projector', () => {
  assert.deepEqual(molitSale(raw, '202611'), broker);
  for (const override of [{dealDay:'31'}, {floor:' '}, {dealMonth:'9'}, {floor:'0.1'}])
    assert.throws(() => molitSale({...raw, ...override}, '202611'), /MOLIT_INVALID_TRADE/);
  assert.equal(molitSale({...raw,dealYear:'2024',dealMonth:'2',dealDay:'29'}, '202402')[0], '2024-02-29');
});

test('comparison excludes only private tuples, preserving a matching brokered contract', () => {
  const key = direct.join('|');
  assert.deepEqual(directOnlyKeys([broker,direct], [key]), [key]);
  assert.deepEqual(brokeredAptRows([broker,direct],[key]), [broker]);
  assert.deepEqual(directOnlyKeys([direct,direct], [key]), []);
  assert.deepEqual(directOnlyKeys([direct,direct], [key,key]), [key]);
});

test('KST month rollover and sparse 36-month histories never shift the one-year window', () => {
  const end = Date.parse('2026-12-31T14:59:59.999Z');
  assert.deepEqual(aptMarketWindow(12,end), {start:'2026-01-01',through:'2026-12-31'});
  assert.deepEqual(aptMarketWindow(12,end+1), {start:'2026-02-01',through:'2027-01-01'});
  assert.equal(aptMarketWindow(36,end).start,'2024-01-01');
  assert.equal(aptMarketWindow(24,end).start,'2025-01-01');
});
