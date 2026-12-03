import assert from 'node:assert/strict';
import test from 'node:test';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import { findAptMatches } from '../housing/aptSearchMatches';
import type { Sale } from '../housing/aptBudgetSales';

test('the six location scores distinguish complexes in the same existing grades', () => {
  const grades: AptLocationGrade[] = [
    { grade: 5, label: '건설사 · 3위' },
    { grade: 4, label: '단지 경계 기준 최단 도보 · 과천 · 보행망 383m' },
    { grade: 5 },
    { grade: 5 },
    { grade: 3, label: '추정 · 단지 주변 표면고도차 12.2m' },
    { grade: 3, label: '청계초등학교 · 직선거리 434m · 횡단 미확인' },
  ];
  const scores = scoreAptLocation(grades, 2099, 4);
  assert.deepEqual(scores.map(metric => metric.score), [9, 7, 8, 9, 6, 4]);
  assert.deepEqual(scores.map(metric => metric.grade), [5, 4, 5, 5, 3, 3]);
  grades[4] = { grade: 3, label: '추정 · 단지 주변 지면고도차 19.3m' };
  assert.equal(scoreAptLocation(grades, 2099, 4)[4].score, 5);
  grades[4] = { grade: 3, label: '지면고도차 15m' };
  assert.equal(scoreAptLocation(grades, 2099, 4)[4].score, 6);
});

test('missing evidence, valid zeroes and school crossing conditions remain distinct', () => {
  const grades: AptLocationGrade[] = [
    { grade: 1, label: '시공사 순위 미확인 · 기본 1점' },
    { grade: null, label: '보행 경로 미확인' },
    { grade: 5 },
    { grade: 1 },
    { grade: 1, label: '주변 표면고도차 45.1m' },
    { grade: 4, label: '도보 80m · 횡단 미확인' },
  ];
  assert.deepEqual(scoreAptLocation(grades, 3010, 35).map(readAptLocationScore), [1, null, 10, 0, 0, 8]);
  grades[5] = { grade: 2, label: '공개 보행망 80m · 지도상 차도 횡단 3회 · 최대 2차선(추정)' };
  assert.equal(scoreAptLocation(grades, 3010, 35)[5].score, 4);
  grades[5] = { grade: 5, label: '도보 210m · 차도 횡단 없음' };
  assert.equal(scoreAptLocation(grades, 3010, 35)[5].score, 9);
});

test('search ranks tied complexes by the new scores even when their saved grades match', () => {
  const sale: Sale = ['2026-12-01', 59, 100_000, 2];
  const directory = [
    { id: 'low', name: '가단지', grades: Array.from({ length: 6 }, () => ({ grade: 4, score: 7 })) },
    { id: 'high', name: '나다지', grades: Array.from({ length: 6 }, () => ({ grade: 4, score: 8 })) },
  ];
  const results = findAptMatches({ minimum: 90_000, maximum: 110_000, workplaces: [] },
    { directory, prices: { low: [sale], high: [sale] } });
  assert.deepEqual(results.map(result => result.complex.id), ['high', 'low']);
});
