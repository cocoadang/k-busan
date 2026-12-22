import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptApprovedPlanAccess } from '../housing/aptApprovedPlanAccess';
import { reviewedCatalogSchoolGrade } from '../housing/aptCatalogSchoolCoverage';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
import { applyAptSchoolAssignmentReview as review } from '../housing/aptSchoolAssignmentReview';
import { applyAptShortestWalks } from '../housing/aptShortestWalks';
import evidence from '../housing/aptSchoolAssignmentReview.20261222.odbl.json';

const river = 'catalog-3eb342de667d836b8744596a';
const prestier = 'catalog-a9acbd7896c008a2a0dd54bf';

function previous(id:string): AptLocationGrade[] {
  const grades: AptLocationGrade[] = Array.from({length:6}, () => ({grade:null}));
  if (id === river || id === prestier) {
    return applyAptApprovedPlanAccess(grades,id,id === river ? 'housing_plan' : 'sales_plan');
  }
  if (id.startsWith('A')) return scoreAptLocation(applyAptShortestWalks(id,grades),0,null);
  const school = reviewedCatalogSchoolGrade(id);
  assert.ok(school,id);
  grades[5] = school;
  return grades;
}

test('all reviewed destinations keep their source, period and distance policy, including four unresolved estimates', () => {
  let holds = 0, replacements = 0, walks = 0;
  assert.equal(Object.keys(evidence.rows).length,28);
  for (const [id,row] of Object.entries(evidence.rows)) {
    const before = previous(id);
    const after = review(id,before);
    for (const axis of [0,2,3,4]) assert.equal(after[axis],before[axis],id);
    if (row.status !== 'current_zone') assert.equal(after[1],before[1],id);
    assert.deepEqual(review(id,after),after,id);
    const school = after[5];
    if (row.status === 'hold') {
      holds++;
      assert.equal(school,before[5]);
      assert.match(school.label!,/인근 학교 추정/);
      assert.equal(school.schoolAssignment,undefined);
      continue;
    }
    const assignment = school.schoolAssignment;
    assert.ok(assignment,id);
    assert.equal(assignment.kind,row.status,id);
    assert.match(assignment.asOf,/^2026-\d\d-\d\d$/);
    assert.match(assignment.source,/^https:\/\//);
    assert.equal(school.label!.split(' · ')[0],row.schools.find(s => s.name === row.originalSchool)?.name ?? row.schools[0].name,id);
    assert.doesNotMatch(school.label!,/인근 학교 추정|인근 국공립초/);
    assert.notEqual(school.schoolDistanceReference,'nearby-school');
    if (!assignment.schools.includes(row.originalSchool)) {
      replacements++;
      assert.equal(school.schoolDistanceMetres,row.schools[0].metres);
      assert.equal(school.source,row.schools[0].source);
      assert.ok(school.score! <= 8);
      assert.doesNotMatch(school.label!,/보행망/);
      assert.equal(school.crossings,undefined);
    } else if (id.startsWith('A')) {
      walks++;
      assert.equal(school.label!.split('최단 보행망 ')[1],before[5].label!.split('최단 보행망 ')[1]);
      assert.equal(school.score,before[5].score);
      assert.equal(school.source,before[5].source);
    } else if (row.status !== 'current_zone') {
      assert.equal(school.schoolDistanceMetres,before[5].schoolDistanceMetres);
      assert.equal(school.score,before[5].score);
    }
  }
  assert.deepEqual([holds,replacements,walks],[4,6,7]);
});

test('directional, shared and temporary zones remain distinct', () => {
  const school = (id:string) => review(id,previous(id))[5];
  assert.match(school('A10026603').label!,/^호매실초등학교 · 2027학년도 일방향 공동통학구역 수원금호초등학교 → 호매실초등학교/);
  assert.match(school('A10028092').label!,/^수원금호초등학교 · 2027학년도 일방향/);
  assert.match(school('catalog-ca533808ee1025cfd1a77cca').label!,/공동학구 중일초등학교 · 언동초등학교/);
  assert.match(school('catalog-aa3f24e82b7aecdf11de14cd').label!,/^산의초등학교 .*임시 통학구역 .*개교 전까지/);
  assert.equal(school('catalog-1a47d8f81060ac372da2bf7f').distanceBasis,'center');
});

test('school change drops the old route, preserves subsequent reviews and leaves arbitrary zero scores alone', () => {
  const id = 'A10019966';
  const before = previous(id);
  before[5] = {...before[5],crossings:0,adjacentSchool:true,score:10};
  const school = review(id,before)[5];
  assert.equal(school.schoolAssignment?.asOf,'2026-09-01');
  assert.match(school.label!,/^서울반포초등학교/);
  assert.equal(school.schoolDistanceMetres,32.753);
  assert.equal(school.score,8);
  assert.equal(school.crossings,undefined);
  assert.equal(school.adjacentSchool,undefined);
  const newer = {...school,schoolAssignment:undefined,label:'서울반포초등학교 · 최단 보행망 179m',crossings:1};
  before[5] = newer;
  assert.equal(review(id,before)[5],newer);
  const zeros = Array.from({length:6},()=>({grade:null,score:0}));
  for (const key of Object.keys(evidence.rows)) assert.deepEqual(review(key,zeros),zeros);
});

test('pre-occupancy school and station plan distances never imply a verified walk or a future assignment', () => {
  for (const [id,metres,exit,stationScore,schoolMetres,points] of [
    [river,68.580501,'답십리역 8번',10,567.65,3], [prestier,172.310509,'정부과천청사역 2번',9,83.981,8],
  ] as const) {
    const result = review(id,previous(id));
    const station = result[1], school = result[5];
    assert.equal(station.stationDistanceMetres,metres);
    assert.equal(station.score,stationScore);
    assert.ok(station.label?.startsWith(exit));
    assert.match(station.source!,/openstreetmap\.org\/node\/\d+\/history\/4$/);
    assert.equal(station.pending,'보행경로 미확인');
    assert.equal(school.schoolDistanceMetres,schoolMetres);
    assert.equal(school.score,points);
    assert.equal(school.schoolAssignment?.asOf,'2026-09-20');
    assert.equal(school.pending,'보행경로·입주 시 배정 미확인');
    assert.equal(school.crossings,undefined);
  }
});
