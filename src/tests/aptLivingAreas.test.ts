import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingArea } from '../housing/aptLivingAreas';

test('using the published Seoul living districts keeps Banpo and eastern Jamsil separate', () => {
  assert.equal(aptLivingArea('A13704104', '11650'), '반포');
  assert.equal(aptLivingArea('A10020230', '11710'), '잠실2');
  assert.equal(aptLivingArea('missing', '11710'), undefined);
  assert.equal(aptLivingArea('A13704104', '41290'), undefined);
});
