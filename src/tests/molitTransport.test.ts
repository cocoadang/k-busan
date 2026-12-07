import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyMolitTransport, confirmMolitReachability, retryTransientMolit } from '../housing/molitTransport.ts';

test('MOLIT transport diagnostics classify only known causes', () => {
  const errors = [
    ['UND_ERR_CONNECT_TIMEOUT', 'MOLIT_HTTP_TIMEOUT'],
    ['ENOTFOUND', 'MOLIT_HTTP_DNS'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'MOLIT_HTTP_TLS'],
    ['ECONNRESET', 'MOLIT_HTTP_CONNECTION'],
    ['https://example.invalid/?serviceKey=fixture', 'MOLIT_HTTP_TRANSPORT'],
  ];
  for (const [code, safe] of errors) {
    assert.equal(classifyMolitTransport(new TypeError('request URL with private values', { cause: { code } })), safe);
  }
  assert.equal(classifyMolitTransport(new DOMException('fixture', 'TimeoutError')), 'MOLIT_HTTP_TIMEOUT');
  assert.equal(classifyMolitTransport('arbitrary rejected value'), 'MOLIT_HTTP_TRANSPORT');
});

test('a transient failure retries only once and a successful retry preserves the response', async () => {
  let calls = 0, pauses = 0;
  const rows = await retryTransientMolit(async () => {
    if (++calls === 1) throw Error('MOLIT_HTTP_TIMEOUT');
    return [1];
  }, async () => { pauses++; });
  assert.deepEqual(rows, [1]);
  assert.equal(calls, 2);
  assert.equal(pauses, 1);
  calls = 0;
  await assert.rejects(retryTransientMolit(async () => {
    calls++; throw Error('MOLIT_HTTP_CONNECTION');
  }, async () => {}), /MOLIT_HTTP_CONNECTION/);
  assert.equal(calls, 2);
});

test('credential, rate-limit, and TLS errors do not cause more requests', async () => {
  for (const code of ['MOLIT_HTTP_403', 'MOLIT_RESPONSE_30', 'MOLIT_HTTP_429', 'MOLIT_RESPONSE_22', 'MOLIT_HTTP_TLS']) {
    let calls = 0;
    const load = async () => { calls++; throw Error(code); };
    await assert.rejects(confirmMolitReachability('11650', '11710', d =>
      retryTransientMolit(() => load(), async () => { throw Error('unexpected retry for ' + d); })), { message: code });
    assert.equal(calls, 1);
  }
});

test('one district failure is retained if another passes; two failures stop before batches', async () => {
  const visited: string[] = [];
  const available = await confirmMolitReachability('11650', '11710', async d => {
    visited.push(d);
    if (d === '11650') throw Error('MOLIT_RESPONSE_04');
    return [{ row: 'fixture' }];
  });
  assert.deepEqual(visited, ['11650', '11710']);
  assert.deepEqual(available, [
    { district: '11650', status: 'failed', code: 'MOLIT_RESPONSE_04' },
    { district: '11710', status: 'available', rows: [{ row: 'fixture' }] },
  ]);
  visited.length = 0;
  await assert.rejects(confirmMolitReachability('11650', '11710', async d => {
    visited.push(d); throw Error('MOLIT_HTTP_TRANSPORT');
  }), /MOLIT_HTTP_TRANSPORT/);
  assert.deepEqual(visited, ['11650', '11710']);
});
