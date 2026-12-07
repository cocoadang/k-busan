import assert from 'node:assert/strict';
import test from 'node:test';
import { aptSchoolBoundaryGrade, selectAptReviewedSchool } from '../housing/aptSchoolBoundaryDistances';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import evidence from '../housing/aptSchoolBoundaryDistances.json';

const id = 'A13527203';
const [name, , oldMeters] = evidence[id];
const old: AptLocationGrade = {
  grade: 1,
  label: `${name} · 공식 통학구역 · 최단 보행망 ${oldMeters}m · 횡단 미확인`,
  pending: '횡단 미확인',
};
const schoolScore = (current: AptLocationGrade) => scoreAptLocation([
  ...Array.from({ length: 5 }, () => ({ grade: null })), current,
], 1500, 20)[5].score;

test('shortest boundary distance never implies a road-free path', () => {
  const next = aptSchoolBoundaryGrade(old, id);
  assert.notEqual(next, old);
  assert.match(next.label!, /학교 경계 직선거리 0m · 횡단 미확인/);
  assert.equal(next.crossings, undefined);
  assert.equal(schoolScore(next), 8);
});

test('does not overwrite verified paths, a changed school or a newer walk distance', () => {
  for (const row of [{ ...old, crossings: 0 }, { ...old, summary: '직접 확인' },
    { ...old, label: old.label!.replace(String(name), '다른초등학교') },
    { ...old, label: old.label!.replace(`${oldMeters}m`, '102m') },
    { ...old, label: old.label!.replace('최단 보행망', '등록 출입구 기준 · 최단 보행망') }]) {
    assert.equal(aptSchoolBoundaryGrade(row, id), row);
  }
});

test('a straight-line review applies only until an entrance-to-gate route is available', () => {
  const straight: AptLocationGrade = { grade: 4, label: `${name} · 직선거리 40m` };
  const checked: AptLocationGrade = { grade: 3, label: `${name} · 등록 출입구 기준 · 최단 보행망 425m` };
  assert.equal(selectAptReviewedSchool(old, straight), straight);
  assert.equal(selectAptReviewedSchool(checked, straight), checked);
  const oneCrossing: AptLocationGrade = { ...checked, crossings: 1 };
  assert.equal(selectAptReviewedSchool(oneCrossing, straight), oneCrossing);
  const direct: AptLocationGrade = { ...checked, crossings: 0, adjacentSchool: true };
  assert.equal(selectAptReviewedSchool(checked, direct), direct);
});
