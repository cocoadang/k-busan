import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { aptExclusiveAreaOptions, formatAptExclusiveArea } from '../housing/aptExclusiveAreaDisplay';
import { aptRecentMarketPinText } from '../../apps/apt/screens/aptRecentMarketPin';
import { createAptMarketHistoryHandler } from '../housing/aptIndependentSearch';

test('exclusive area display uses at most two decimal places without forced zeros', () => {
  assert.deepEqual(
    [59, 59.1, 59.97, 59.9745, 84.6899, 59.995].map(formatAptExclusiveArea),
    ['59', '59.1', '59.97', '59.97', '84.69', '60'],
  );
});

test('map pin displays 59.96㎡ without rounding away the fraction or leaking source noise', () => {
  for (const area of [59.96, 59.959999]) {
    const pin = aptRecentMarketPinText('아파트', {area, price: 63000, date: '2026-06-06', older: false});
    assert.equal(pin.second, '59.96㎡');
    assert.match(pin.title, /전용 59\.96㎡$/);
  }
});

test('verified Baekseok tier representative opens its own saved market history instead of returning 400', async () => {
  const id = 'catalog-84e7f30c21c8fae6cfded37d'; // 백석흰돌마을3단지국제한진
  const handler = createAptMarketHistoryHandler(() => {
    assert.fail('Catalog-backed market history should resolve without Firestore');
  });
  const request = {query:{complex:id}} as unknown as Request;
  let status = 200;
  let body: {rows?: [string, number, number, number][]; officialThrough?: string} | undefined;
  const response = {
    setHeader: () => {},
    status: (code: number) => {status = code; return response;},
    json: (value: typeof body) => {body = value;},
  };
  await handler(request, response as unknown as Response, error => assert.fail(String(error)));
  assert.equal(status, 200);
  assert.match(body?.officialThrough ?? '', /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(body?.rows?.some(row => row[0] === '2026-06-06' && row[1] === 84.69 && row[2] === 63000 && row[3] === 12));
});

test('market selector distinguishes colliding exact areas without changing option values or other labels', () => {
  assert.deepEqual(aptExclusiveAreaOptions([59.9388, 84.9794, 84.9883, 84.9943]), [
    { value: 59.9388, label: '59.94㎡' },
    { value: 84.9794, label: '84.98㎡' },
    { value: 84.9883, label: '84.9883㎡' },
    { value: 84.9943, label: '84.9943㎡' },
  ]);
  assert.deepEqual(aptExclusiveAreaOptions([84.925, 84.927, 84.935, 84.935]), [
    { value: 84.925, label: '84.925㎡' },
    { value: 84.927, label: '84.927㎡' },
    { value: 84.935, label: '84.94㎡' },
  ]);
  assert.deepEqual(aptExclusiveAreaOptions([84.9883]), [{ value: 84.9883, label: '84.99㎡' }]);
});
