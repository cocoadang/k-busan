import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import { aptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';
import { applyAptRepresentativeSchoolDistance } from '../housing/aptRepresentativeSchoolDistance';

const sk = { id: 'A10020620', lawd: '41430', parcel: '683-0', homes: 2633 };
const el = { id: 'A10025188', lawd: '41430', parcel: '487-22', homes: 1774 };
const schoolScore = (metric: AptLocationGrade) =>
  scoreAptLocation([...Array.from({ length: 5 }, () => ({ grade: null })), metric], 2633, 1)[5].score;
const estimate = { grade: 2, label: '내손초등학교 · 경계 인근 또는 기준점 연결 추정 · 최단 보행망 503m',
  pending: '통학로 차도 횡단 확인 필요' };

test('verified assigned-school geometry beats estimated walks, but not a verified entrance walk or override', () => {
  const notice = aptSchoolEnrollmentNotice(sk, 2027);
  const result = applyAptRepresentativeSchoolDistance(sk.id, estimate, notice);
  assert.equal(result.schoolDistanceMetres, 247.186);
  assert.match(result.label ?? '', /내손초등학교.*지도 경계 최단 직선거리 247m.*통학로·횡단 미확인/);
  assert.doesNotMatch(result.label ?? '', /503m/);
  assert.equal(result.crossings, undefined);
  assert.equal(schoolScore(result), 7);
  const verified = { grade: 4, label: '내손초등학교 · 등록 출입구 기준 · 최단 보행망 340m' };
  assert.equal(applyAptRepresentativeSchoolDistance(sk.id, verified, notice), verified);
  const wrongSchool = { ...verified, label: verified.label.replace('내손초등학교', '내동초등학교') };
  assert.equal(applyAptRepresentativeSchoolDistance(sk.id, wrongSchool, notice).schoolDistanceMetres, 247.186);
  const overridden = { ...verified, schoolProximity: 'near-five-road' as const };
  assert.equal(applyAptRepresentativeSchoolDistance(sk.id, overridden, notice), overridden);
  assert.equal(applyAptRepresentativeSchoolDistance(sk.id, estimate), estimate);
});

test('split zones require both same-basis school pairs and yield one zone-labelled representative', () => {
  const notice = aptSchoolEnrollmentNotice(el, 2027);
  assert.ok(notice?.coverage === 'split-zone');
  const result = applyAptRepresentativeSchoolDistance(el.id, estimate, notice);
  assert.equal(result.schoolDistanceMetres, 229.369);
  assert.equal(result.distanceBasis, 'boundary');
  assert.match(result.label ?? '', /인덕원초 배정구역 기준.*229m/);
  assert.doesNotMatch(result.label ?? '', /포일초|407m|503m/);
  assert.equal(schoolScore(result), 7);
  assert.equal(applyAptRepresentativeSchoolDistance(el.id, estimate, { ...notice, zones: notice.zones.slice(0, 1) }), estimate);
});

test('a display-rounded boundary does not change its score threshold across a decimal edge', () => {
  const barelyOutside = { grade: 4, label: '학교 · 지도 경계 최단 직선거리 275m',
    distanceBasis: 'boundary' as const, schoolDistanceMetres: 275.01, pending: '차도 횡단 미확인' };
  assert.equal(schoolScore(barelyOutside), 6);
});
