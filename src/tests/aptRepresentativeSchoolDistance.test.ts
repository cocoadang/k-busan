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

test('Suwon final assignments replace a different school, preserve an eligible verified walk and use existing scoring', () => {
  const cases = [
    [{id:'A10022987', lawd:'41111', parcel:'640-0', homes:1063}, 101, '수일초등학교', 'B000003639', 439.630, 4, '파장초등학교'],
    [{id:'A44071603', lawd:'41111', parcel:'861-0', homes:1586}, 201, '수성초등학교', 'B000003619', 250.280, 7, '조원초등학교'],
    [{id:'A10022723', lawd:'41113', parcel:'861-0', homes:1150}, 201, '당수초등학교', 'B000003647', 877.212, 1, '수원금곡초등학교'],
  ] as const;
  for (const [complex, building, name, sid, metres, points, wrong] of cases) {
    const notice = aptSchoolEnrollmentNotice(complex, 2027, building);
    assert.ok(notice && notice.coverage === 'residential-buildings');
    assert.equal(notice.school.id, sid);
    assert.equal(aptSchoolEnrollmentNotice(complex, 2026), undefined);
    assert.equal(aptSchoolEnrollmentNotice(complex, 2027, 999), undefined);
    assert.equal(aptSchoolEnrollmentNotice({...complex, homes: complex.homes - 1}, 2027), undefined);
    const differentSchool = { grade:5, label: wrong + ' · 경계 직선거리 0.46m', schoolProximity: 'near-five' as const };
    const outline = notice.boundaryDistance?.apartmentBoundaryReference;
    assert.ok(outline);
    assert.equal(applyAptRepresentativeSchoolDistance(complex.id, differentSchool, notice, 'different perimeter'), differentSchool);
    const metric = applyAptRepresentativeSchoolDistance(complex.id, differentSchool, notice, outline);
    assert.equal(metric.distanceBasis, 'boundary');
    assert.equal(metric.schoolDistanceMetres, metres);
    assert.ok(metric.label?.startsWith(name + ' · '));
    assert.equal(metric.schoolProximity, undefined);
    assert.equal(metric.crossings, undefined);
    assert.equal(schoolScore(metric), points);
    const unverified = {grade:4, label:name + ' · 최단 보행망 300m 추정'};
    assert.equal(applyAptRepresentativeSchoolDistance(complex.id, unverified, notice, outline).schoolDistanceMetres, metres);
    const verified = {grade: 4, label:name + ' · 등록 출입구 기준 · 최단 보행망 340m'};
    assert.equal(applyAptRepresentativeSchoolDistance(complex.id, verified, notice), verified);
  }
});
