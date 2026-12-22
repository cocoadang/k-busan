import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptSchoolCrossingReview as review } from '../housing/aptSchoolCrossingReview';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import evidence from '../housing/aptSchoolCrossingReview.20261222.odbl.json';

function sample(school:string, overrides:Partial<AptLocationGrade> = {}) {
  const grades:AptLocationGrade[] = Array.from({length:6},()=>({grade:4,score:7}));
  grades[5] = {
    grade:5, score:8, distanceBasis:'boundary', schoolDistanceMetres:87.3,
    label:school + ' · 경계 직선거리 88m · 보행경로 미확인',
    source:'https://www.openstreetmap.org/copyright', pending:'차도 횡단 미확인', ...overrides,
  };
  return grades;
}

test('modelled crossings preserve every input grade, original distance, pending flag and score', () => {
  let marked = 0, knownLanes = 0, points = 0;
  assert.equal(Object.keys(evidence.records).length,2171);
  for (const [id,row] of Object.entries(evidence.records)) {
    const before = sample(String(row[0]));
    const result = review(id,before);
    const {schoolRouteReview:route,...grade} = result[5];
    assert.ok(route,id);
    assert.equal(route.school,row[0]);
    assert.equal(route.asOf,'2026-12-20');
    assert.deepEqual(grade,before[5],id);
    assert.deepEqual(result.slice(0,5),before.slice(0,5),id);
    assert.equal(review(id,result),result);
    assert.equal(scoreAptLocation(result,1500,5)[5].score,8);
    if (route.possibleCrossings) {
      assert.ok(route.possibleCrossings.length);
      marked++;
      points += route.possibleCrossings.length;
      knownLanes += route.possibleCrossings.filter(p=>p.lanes !== undefined).length;
    }
  }
  assert.deepEqual([marked,points,knownLanes],[514,967,188]);
});

test('no candidate means unknown, and only individually supported lane counts are shown', () => {
  const unknown = review('A10019911',sample('서울방배초등학교'))[5];
  assert.equal(unknown.crossings,undefined);
  assert.equal(unknown.schoolRouteReview?.startNode,4185879887);
  assert.equal(unknown.schoolRouteReview?.possibleCrossings,undefined);
  const divided = review('A10020716',sample('서울석관초등학교'))[5].schoolRouteReview;
  assert.deepEqual(divided?.possibleCrossings,[{node:5284125743,road:518807039}]);
  const single = review('A13071302',sample('서울전농초등학교'))[5].schoolRouteReview;
  assert.deepEqual(single?.possibleCrossings,[{node:12389358364,road:1346115024,lanes:4}]);
});

test('a different destination, a checked walk, and verified crossings take precedence over the model', () => {
  const id = 'A13071302';
  for (const overrides of [
    {pending:undefined}, {pending:'보행경로 미확인'}, {crossings:0}, {crossings:1}, {distanceBasis:'walk'},
    {label:'서울전농초등학교 · 직선거리 88m · 차도 횡단 없음'},
    {label:'서울전농초등학교 · 직선거리 88m · 차도 횡단 1회 확인'},
    {label:'서울전농초등학교 · 등록 출입구 기준 · 최단 보행망 130m',distanceBasis:undefined},
  ] as const) {
    const grades = sample('서울전농초등학교',overrides);
    assert.equal(review(id,grades),grades);
  }
  const other = sample('서울전동초등학교');
  const current = sample('서울전농초등학교');
  assert.equal(review(id,other),other);
  assert.equal(review(id,current,other[5]),current);
  assert.equal(review(id,current,{...current[5],pending:undefined}),current);
  const estimated = sample('서울전농초등학교',{
    distanceBasis:undefined,label:'서울전농초등학교 · 경계 인근 또는 기준점 연결 추정 · 최단 보행망 150m · 횡단 미확인',
  });
  assert.ok(review(id,estimated)[5].schoolRouteReview);
});
