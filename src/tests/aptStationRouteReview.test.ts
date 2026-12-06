import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import { applyAptShortestWalks } from '../housing/aptShortestWalks';

function input(station: AptLocationGrade = { grade: null }): AptLocationGrade[] {
  return [{ grade: 2 }, station, { grade: 3 }, { grade: 2 }, { grade: 3 }, { grade: null }];
}

const fallback = {
  grade: 2,
  label: '단지 기준점 도보 · 미아사거리역 4번 출구 · 공개 보행망 776m · 거리 기준 추정 · © OpenStreetMap contributors',
  source: 'https://www.openstreetmap.org/node/3401490102',
};

test('drops the disconnected Wolgot detour without inventing a replacement distance or score', () => {
  const grades = scoreAptLocation(applyAptShortestWalks('A42983405', input()), 2_560, 24);
  assert.equal(grades[1].grade, null);
  assert.equal(grades[1].score, null);
  assert.equal(grades[1].label, '월곶역 1번 출구 · 경로 재확인 필요');
  assert.match(grades[1].pending ?? '', /보행망이 연결되지 않아/);
  assert.doesNotMatch(grades[1].label ?? '', /오이도|4,617/);
});

test('flags conflicting Gileum candidates without scoring the other unverified route', () => {
  const base = input(fallback);
  const flagged = applyAptShortestWalks('A13611202', base);
  assert.equal(flagged[1].label, fallback.label);
  assert.match(flagged[1].pending ?? '', /길음역 8번 출구와 미아사거리역 4번 출구/);
  assert.equal(scoreAptLocation(flagged, 1_377, 23)[1].score,
    scoreAptLocation(base, 1_377, 23)[1].score);
});

test('a reviewed replacement and unrelated station are not put on hold', () => {
  const reviewed = {
    grade: 4,
    label: '등록 출입구 도보 · 월곶역 1번 출구 · 공개 보행망 450m · 차도 횡단 1회 확인',
    source: 'https://www.openstreetmap.org/node/3408217106',
  };
  assert.deepEqual(applyAptShortestWalks('A42983405', input(reviewed))[1], reviewed);
  const reviewedGileum = {
    ...fallback,
    label: '등록 출입구 도보 · 미아사거리역 4번 출구 · 공개 보행망 650m · 차도 횡단 1회 확인',
  };
  assert.deepEqual(applyAptShortestWalks('A13611202', input(reviewedGileum))[1], reviewedGileum);
  assert.equal(applyAptShortestWalks('A10024059', input())[1].pending, undefined);
});
