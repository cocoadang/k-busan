import assert from 'node:assert/strict';
import test from 'node:test';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import { reviewedAptSchoolGrade } from '../housing/aptReviewedSchoolRoutes';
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
  assert.equal(scoreAptLocation(grades, 3010, 35)[5].score, 8);
  grades[5] = { grade: 5, label: '도보 210m · 차도 횡단 없음' };
  assert.equal(scoreAptLocation(grades, 3010, 35)[5].score, 9);
});

test('an adjacent school with a verified car-free walk earns 10 beyond 100 metres', () => {
  const grades: AptLocationGrade[] = Array.from({ length: 6 }, () => ({ grade: 4 }));
  grades[5] = { grade: 5, label: '학교 · 보행망 135m · 차도 횡단 없음', crossings: 0, adjacentSchool: true };
  assert.equal(scoreAptLocation(grades, 2000, 9)[5].score, 10);
  grades[5] = { grade: 5, label: '학교 · 단지 인접 · 차도 횡단 없음', crossings: 0, adjacentSchool: true };
  assert.equal(scoreAptLocation(grades, 2000, 9)[5].score, 10);
  grades[5] = { grade: 5, label: '학교 · 직선거리 80m · 횡단 미확인', adjacentSchool: true };
  assert.equal(scoreAptLocation(grades, 2000, 9)[5].score, 8);
});

test('one confirmed road crossing to an adjacent school earns 9, while station scoring uses distance', () => {
  const grades: AptLocationGrade[] = Array.from({ length: 6 }, () => ({ grade: 4 }));
  grades[1] = { grade: 5, label: '보행망 160m · 차도 횡단 3회' };
  grades[5] = { grade: 4, label: '학교 · 보행망 160m · 차도 횡단 1회 확인', crossings: 1 };
  const score = () => scoreAptLocation(grades, 2000, 9);
  assert.equal(score()[1].score, 9);
  assert.equal(score()[5].score, 9);
  grades[5] = { grade: 4, label: '학교 · 보행망 160m · 횡단 미확인' };
  assert.equal(score()[5].score, 8);
  grades[5] = { grade: 4, label: '학교 · 직선거리 80m · 차도 횡단 1회 확인', crossings: 1 };
  assert.equal(score()[5].score, 8);
  grades[5] = { grade: 4, label: '학교 · 보행망 215m · 차도 횡단 1회 확인', crossings: 1 };
  assert.equal(score()[5].score, 7);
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

test('reviewed school walks replace representative-point penalties and retain split assignments', () => {
  const score = (id: string) => {
    const grade = reviewedAptSchoolGrade(id);
    assert.ok(grade);
    return scoreAptLocation([...Array.from({ length: 5 }, () => ({ grade: null })), grade], 1100, 10)[5];
  };
  const geumho = score('A10027602');
  assert.equal(geumho.score, 8);
  assert.match(geumho.label ?? '', /서울금호초등학교.*146m/);
  assert.match(geumho.summary ?? '', /동산초는 인근 사립초/);

  const gracium = score('A10025263');
  assert.equal(gracium.score, 8);
  assert.match(gracium.label ?? '', /서울고덕초등학교.*66m 추정/);
  assert.doesNotMatch(gracium.label ?? '', /서울강덕초등학교|359m/);
  assert.match(gracium.summary ?? '', /서울강덕초등학교 .*359m.*서울고덕초등학교 .*66m/);
  const uberfield = score('A10024433');
  assert.equal(uberfield.score, 9);
  assert.equal(uberfield.crossings, 1);
  assert.match(uberfield.label ?? '', /문원초등학교.*197m.*차도 횡단 1회 확인/);
  assert.match(uberfield.summary ?? '', /221동.*별양로 횡단보도 1회.*정문/);
  for (const [id, meters] of [['A13876113', 74], ['A10027359', 91], ['A10022811', 94]] as const) {
    const grade = score(id);
    assert.equal(grade.score, 9);
    assert.equal(grade.crossings, 1);
    assert.ok(grade.label?.includes(meters + 'm'));
  }
  for (const id of ['A10024479', 'A10027920', 'A15721006']) {
    const grade = score(id);
    assert.equal(grade.score, 10);
    assert.equal(grade.crossings, 0);
    assert.match(grade.label ?? '', /단지 인접 · 차도 횡단 없음/);
  }
  assert.equal(reviewedAptSchoolGrade('A10025010'), undefined);
});

test('unverified school routes use shortest available distance without assumed crossing penalties', () => {
  const firstFive: AptLocationGrade[] = Array.from({ length: 5 }, () => ({ grade: 4 }));
  const build = (grade: AptLocationGrade) => scoreAptLocation([...firstFive, grade], 2000, 9)[5].score;
  assert.equal(build({ grade: 2, label: '학교 · 최단 보행망 325m · 지도상 차도 횡단 3회(추정) · 직선거리 90m' }), 6);
  assert.equal(build({ grade: 2, label: '학교 · 직선거리 1300m · 배정 미확인' }), 0);
  assert.equal(build({ grade: 4, label: '학교 · 보행망 160m 추정 · 차도 횡단 1회 확인', crossings: 1 }), 9);
  assert.equal(build({ grade: 4, label: '학교 · 배정 미확인' }), null);
  assert.equal(build(reviewedAptSchoolGrade('A10026232')!), 10);
});

test('Reviewed school corrections distinguish attached access from straight-line fallback', () => {
  const metric = (id: string) => {
    const school = reviewedAptSchoolGrade(id);
    assert.ok(school);
    return scoreAptLocation([...Array.from({ length: 5 }, () => ({ grade: null })), school], 1152, 36)[5];
  };
  const daerim = metric('A15609005');
  assert.equal(daerim.score, 10);
  assert.equal(daerim.crossings, 0);
  assert.match(daerim.label ?? '', /서울남성초등학교/);
  const kukdong = metric('A15681503');
  assert.equal(kukdong.score, 8);
  assert.equal(kukdong.crossings, undefined);
  assert.match(kukdong.label ?? '', /서울삼일초등학교 · 직선거리 40m/);
  assert.doesNotMatch(kukdong.label ?? '', /보행망|횡단 없음/);
  const dream = metric('A15180705');
  assert.equal(dream.score, 8);
  assert.equal(dream.crossings, undefined);
  assert.match(dream.label ?? '', /서울구암초등학교 · 직선거리 189m/);
});

test('recommendation prices do not change when comparable candidates are added or removed', () => {
  const grades = Array.from({length: 6}, () => ({grade: 3, score: 5}));
  const two = [{id:'leel', name:'잠실르엘', grades}, {id:'banpo', name:'반포자이', grades}];
  const prices: Record<string, Sale[]> = {
    leel: [['2026-11-30', 59.8, 356_300, 11]],
    banpo: [['2026-11-30', 59.9, 353_000, 5]],
  };
  const query = {minimum: 330_000, maximum: 380_000, workplaces: []};
  const tiers = {leel:{name:'신천', rank:2.7}};
  const all = findAptMatches(query, {directory:two, prices}, undefined, undefined, tiers);
  const one = findAptMatches(query, {directory:[two[0]], prices}, undefined, undefined, tiers);
  const featured = all.find(row => row.complex.id === 'leel');
  const ordinary = all.find(row => row.complex.id === 'banpo');
  assert.deepEqual(featured?.points, one[0]?.points);
  assert.equal(featured?.points.price?.toFixed(2), '18.75');
  assert.equal(ordinary?.points.price?.toFixed(2), '18.58');
  assert.equal(ordinary?.points.tier, null);
  assert.equal(ordinary?.points.verifiedWeight, 80);

  const uncapped = findAptMatches({...query, maximum: Infinity},
    {directory:[two[1]], prices}, undefined, undefined, tiers);
  assert.equal(uncapped[0]?.points.price, 35.3);
  assert.equal(uncapped[0]?.points.verifiedWeight, 60);
});
