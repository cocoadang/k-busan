import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAptCadastralWalks } from '../housing/aptCadastralWalks';
import { scoreAptLocation } from '../housing/aptLocationScores';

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
  assert.match(misa[5].label ?? '', /미사초.*보행망 835m.*횡단 미확인/);
});

test('reviewed walks fill all five missing location scores', () => {
  const base = Array.from({ length: 6 }, () => ({ grade: null }));
  const evidence = [
    ['A13611202', 1, /미아사거리역 4번 출구.*776m/, 3],
    ['A13611202', 5, /서울미아초 정문.*481m.*횡단 미확인/, 4],
    ['A10019865', 5, /단지 경계 인근.*서울대은초.*588m.*횡단 미확인/, 3],
    ['A10027691', 5, /미사초.*835m.*횡단 미확인/, 1],
    ['A15807707', 5, /서울은정초.*587m.*횡단 미확인/, 3],
  ] as const;
  for (const [id, axis, label, score] of evidence) {
    const metric = scoreAptLocation(applyAptCadastralWalks(id, base), 1000, null)[axis];
    assert.match(metric.label ?? '', label, id);
    assert.match(metric.source ?? '', /^https:\/\/www\.openstreetmap\.org\/(way|node)\//, id);
    assert.equal(metric.score, score, id);
  }
});
