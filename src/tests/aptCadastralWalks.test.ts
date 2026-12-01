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

test('Misa 13 reports its assigned school without inventing a walking distance', () => {
  const base = Array.from({ length: 6 }, () => ({ grade: null, label: null as string | null }));
  base[5].label = '인근 윤슬초등학교 · 배정 미확인 · 직선거리 438m';
  const misa = applyAptCadastralWalks('A10027691', base);
  assert.match(misa[1].label ?? '', /미사.*보행망 947m/);
  assert.equal(misa[5].label, '미사초 · 배정 확인 · 도보 거리 미확인');
  assert.equal(misa[5].grade, null);
});
