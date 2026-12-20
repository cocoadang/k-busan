import assert from 'node:assert/strict';
import test from 'node:test';
import { aptMapDisplaysSchoolNotice, aptReviewedOutlineSchoolNotice } from '../housing/aptSchoolEnrollmentNotice';
import { applyAptRepresentativeSchoolDistance } from '../housing/aptRepresentativeSchoolDistance';
import { scoreAptLocation } from '../housing/aptLocationScores';

const cases = [
  ['A10022675', '41285', '', 1566, 1292773374, '고양장항초등학교', 305.944, 6],
  ["A10020472", "41285", "1-0", 1242, 1417661071, "고양장항초등학교", 681.751, 2],
  ["A10023371", "41480", "385-0", 1810, 958327941, "청미르초등학교", 58.815, 8],
  ["A10022826", "41550", "73-0", 1696, 884055050, "공도초등학교", 196.025, 8],
  ["A10023699", "41610", "656-0", 1396, 1311199517, "고산하늘초등학교", 20.573, 8],
  ["A10025296", "41281", "462-7", 1372, 609388934, "원흥초등학교", 39.55, 8],
  ["A41222304", "41281", "1096-0", 1046, 475886840, "서정초등학교", 2.091, 8],
  ["A41282606", "41281", "870-0", 2032, 468979003, "화중초등학교", 1.654, 8],
  ['A10023864', '41285', '', 1333, 656168717, '원중초등학교', 247.771, 7],
  ['A10024362', '41480', '', 1000, 890141414, '초롱초등학교', 27.896, 8],
  ['A41383141', '41480', '1023-0', 1564, 641490970, '운정초등학교', 276.135, 6],
  ['A41383137', '41480', '1331-0', 1220, 641948054, '지산초등학교', 143.764, 8],
  ['A41383125', '41480', '1753-0', 1167, 641490965, '운광초등학교', 40.657, 8],
  ['A10026535', '41597', '', 1195, 614136534, '동탄목동초등학교', 190.837, 8],
] as const;

for (const [id, lawd, parcel, homes, way, school, metres, score] of cases) test(id + ' exact official both-year school and fallback measurement', () => {
  const complex = { id, lawd, parcel, homes };
  const reference = 'https://www.openstreetmap.org/way/' + way;
  assert.equal(aptReviewedOutlineSchoolNotice(complex), undefined);
  assert.equal(aptReviewedOutlineSchoolNotice(complex, reference + '0'), undefined);
  assert.equal(aptReviewedOutlineSchoolNotice({ ...complex, homes: homes + 1 }, reference), undefined);
  assert.equal(aptReviewedOutlineSchoolNotice({ ...complex, lawd: '11110' }, reference), undefined);
  assert.equal(aptReviewedOutlineSchoolNotice({ ...complex, parcel: '999-0' }, reference), undefined);
  const notice = aptReviewedOutlineSchoolNotice(complex, reference);
  assert.ok(notice?.currentAssignmentSource);
  assert.equal(aptMapDisplaysSchoolNotice(notice, false), true);
  assert.equal(notice.school.name, school);
  assert.equal(notice.academicYear, 2027);
  assert.deepEqual(notice.confirmedAcademicYears, [2026, 2027]);
  const estimate = { grade: 2, label: school + ' · 공개 보행망 연결부 추정 · 최단 보행망 636m', pending: '차도 횡단 확인 필요' } as const;
  const actual = applyAptRepresentativeSchoolDistance(id, estimate, notice, reference);
  assert.equal(actual.distanceBasis, 'boundary');
  assert.equal(actual.schoolDistanceMetres, metres);
  assert.equal(actual.crossings, undefined);
  assert.equal(actual.adjacentSchool, undefined);
  assert.match(actual.label ?? '', /지도 경계 최단 직선거리 .* 통학로·횡단 미확인/);
  assert.equal(scoreAptLocation([...Array.from({ length: 5 }, () => ({ grade: null })), actual], homes, null)[5].score, score);
  const verifiedWalk = { grade: 4, label: school + ' · 등록 출입구 기준 · 최단 보행망 340m' } as const;
  assert.equal(applyAptRepresentativeSchoolDistance(id, verifiedWalk, notice, reference), verifiedWalk);
});
