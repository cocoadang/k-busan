import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAptApprovedPlanAccess } from '../housing/aptApprovedPlanAccess';
import type { AptLocationGrade } from '../housing/aptLocationScores';
const id = 'catalog-3eb342de667d836b8744596a';
test('approved apartment plan distances remain distinct from an actual route or school boundary', () => {
  const grades: AptLocationGrade[] = Array.from({ length: 6 }, () => ({grade: null}));
  const added = applyAptApprovedPlanAccess(grades, id, 'housing_plan');
  assert.equal(added[1].score, 10);
  assert.match(added[1].label!, /고시 도면 경계 직선거리 약 70m/);
  assert.equal(added[5].score, 3);
  assert.match(added[5].label!, /학교 공식 위치.*570m/);
  assert.match(added[5].pending!, /배정 미확인/);
  assert.equal(added[5].adjacentSchool, undefined);
  assert.equal(added[5].crossings, undefined);
  assert.equal(applyAptApprovedPlanAccess(grades, id, 'project_area'), grades);
  assert.equal(applyAptApprovedPlanAccess(grades, 'catalog-a9acbd7896c008a2a0dd54bf', 'housing_plan'), grades);
  assert.equal(applyAptApprovedPlanAccess(grades, id, undefined), grades);
  const already = grades.map((g,i)=> i===1||i===5 ? {grade:3,score:7} : g);
  const original = applyAptApprovedPlanAccess(already, id, 'housing_plan');
  assert.equal(original[1], already[1]);
  assert.equal(original[5], already[5]);
});

test('Prestier scores only its identified development plan and keeps the unverified-crossing cap',()=>{
  const id='catalog-a9acbd7896c008a2a0dd54bf';
  const grades:AptLocationGrade[]=Array.from({length:6},()=>({grade:null}));
  assert.equal(applyAptApprovedPlanAccess(grades,id,'project_area'),grades);
  const applied=applyAptApprovedPlanAccess(grades,id,'sales_plan');
  assert.match(applied[1].label!,/정부과천청사역.*170m/);
  assert.equal(applied[1].score,9);
  assert.match(applied[5].label!,/문원초등학교.*80m/);
  assert.equal(applied[5].score,8);
  assert.equal(applied[5].crossings,undefined);
});
