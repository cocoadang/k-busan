import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAptCadastralWalks } from '../housing/aptCadastralWalks';

test('cadastral distance labels preserve Korean destination names', () => {
  const base = Array.from({ length: 6 }, () => ({ grade: null }));
  const rose = applyAptCadastralWalks('A13824005', base);
  assert.match(rose[1].label ?? '', /잠실나루.*보행망 92m/);

  const daelim = applyAptCadastralWalks('A15288814', base);
  assert.match(daelim[5].label ?? '', /서울신미림초.*보행망 234m/);
  assert.equal(daelim[0], base[0]);
});
