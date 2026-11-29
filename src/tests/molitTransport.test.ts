import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyMolitTransport } from '../housing/molitTransport.ts';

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
