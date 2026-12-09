import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptHexAccess, hexAccessGrade, type AptHexAccess } from '../housing/aptHexAccess';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';

function grades(station: AptLocationGrade = {grade:null}, school: AptLocationGrade = {grade:null}) {
  return [{grade:null}, station, {grade:1}, {grade:1}, {grade:null}, school];
}
const data: AptHexAccess = {
  station: ['월곶역 1번 출구', 225, '3408217106', 'boundary', null],
  school: ['청계초등학교', 7.9, 'way/123', 'boundary', null],
};

test('uses mapped boundary as distance fallback, without implying a safe crossing', () => {
  const applied = scoreAptLocation(applyAptHexAccess(grades(), data), 1200, 10);
  assert.equal(applied[1].score, 9);
  assert.equal(applied[1].distanceBasis, 'boundary');
  assert.equal(applied[5].score, 8);
  assert.equal(applied[5].distanceBasis, 'boundary');
  assert.equal(applied[5].crossings, undefined);
});
test('keeps registered route and individually reviewed no-crossing adjacency over straight-line distance', () => {
  const station = {grade:3, label:'월곶역 1번 출구 · 등록 출입구 기준 · 보행망 410m'};
  const school = {grade:5, crossings:0, adjacentSchool:true} as const;
  const applied = scoreAptLocation(applyAptHexAccess(grades(station, school), data), 1200, 10);
  assert.equal(applied[1].score, 6);
  assert.equal(applied[5].score, 10);
});
test('new mapped school route outranks an older polygon-only observation', () => {
  const route: AptHexAccess['school'] = ['청계초등학교', 280, 'way/123', 'walk', 1];
  const updated = applyAptHexAccess(grades(undefined, {grade:4, score:8,label:'청계초등학교 · 경계 8m'}), {school:route});
  assert.equal(updated[5].distanceBasis, 'walk');
  assert.equal(scoreAptLocation(updated, 1200, 10)[5].score, 6);
});
test('rejects unsupported endpoint and keeps unknown blank if no evidence', () => {
  assert.equal(hexAccessGrade('station', ['역',0,'way/99','boundary',null]), undefined);
  assert.equal(hexAccessGrade('school', ['교',200,'way/123','walk',2]), undefined);
  assert.equal(scoreAptLocation(applyAptHexAccess(grades()), 1200, 10)[1].score, null);
});

test('a shared campus boundary earns 10 without claiming a road-free route', () => {
  const access: AptHexAccess = {school:['배정초등학교',0,'way/123','boundary-touch',null]};
  const observedWalk = {grade:4, label:'배정초등학교 · 출입구 기준 · 보행망 280m'};
  const result = scoreAptLocation(applyAptHexAccess(grades(undefined, observedWalk), access), 1200, 10)[5];
  assert.equal(result.score, 10);
  assert.equal(result.crossings, undefined);
  assert.equal(result.distanceBasis, 'boundary-touch');
  assert.equal(hexAccessGrade('school',['학교',0.1,'way/7','boundary-touch',null]),undefined);
  assert.equal(scoreAptLocation(applyAptHexAccess(grades(),{school:['학교',0,'way/7','boundary',null]}),1200,10)[5].score,8);
});

test('released examples retain exact matched records', async () => {
  const { readFileSync } = await import('node:fs');
  const saved = JSON.parse(readFileSync('src/housing/aptHexAccess.20261209.json', 'utf-8')) as Record<string, AptHexAccess>;
  assert.deepEqual(saved.A42983405.station, ['월곶역 1번 출구', 289, '3408217106', 'boundary', null]);
  assert.equal(hexAccessGrade('school', saved.A10020623.school)?.score, 10);
  const cheolsan = hexAccessGrade('school',saved.A42370301.school);
  assert.equal(cheolsan?.score,10);
  assert.equal(cheolsan?.distanceBasis,'boundary-touch');
  assert.equal(cheolsan?.crossings,undefined);
  const cat = JSON.parse(readFileSync('public/apt-hex-access/20261209/5.json','utf-8')) as Record<string,AptHexAccess>;
  assert.equal(cat['538ac89a15676929b9cf4d32'].station?.[3], 'boundary');
  assert.equal(cat['538ac89a15676929b9cf4d32'].school?.[3], 'boundary');
});
