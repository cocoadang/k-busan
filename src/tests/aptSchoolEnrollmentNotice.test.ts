import assert from 'node:assert/strict';
import test from 'node:test';
import { aptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';

const verified = { id: 'A10020620', lawd: '41430', parcel: '683-0', homes: 2633 };

test('2027 Naeson notice covers the exact 20 verified residential buildings', () => {
  const notice = aptSchoolEnrollmentNotice(verified, 2027);
  assert.ok(notice?.coverage === 'residential-buildings');
  assert.equal(notice.academicYear, 2027);
  assert.equal(notice.noticeNumber, '제2026-278호');
  assert.deepEqual(notice.confirmedAcademicYears, [2026, 2027]);
  assert.deepEqual(notice.school, { id: 'B000004064', name: '내손초등학교' });
  assert.deepEqual(notice.buildings, Array.from({ length: 20 }, (_, i) => 101 + i));
  for (const building of notice.buildings) assert.deepEqual(aptSchoolEnrollmentNotice(verified, 2027, building), notice);
  for (const field of ['meters', 'distanceBasis', 'crossings', 'score']) assert.equal(Object.hasOwn(notice, field), false);
  assert.equal(notice.boundaryDistance?.metres, 247.186);
  assert.equal(notice.boundaryDistance?.basis, 'mapped-boundary-to-boundary');
  assert.equal(notice.boundaryDistance?.projection, 'EPSG:5186');
  assert.equal(notice.boundaryDistance?.schoolBoundaryVersion, 6);
  for (const field of ['walk', 'crossings', 'score']) assert.equal(Object.hasOwn(notice.boundaryDistance!, field), false);
});

test('notice is not copied to other years, other buildings, or approximate complex matches', () => {
  for (const year of [2026, 2028]) assert.equal(aptSchoolEnrollmentNotice(verified, year), undefined);
  for (const building of [100, 121, 110.5]) assert.equal(aptSchoolEnrollmentNotice(verified, 2027, building), undefined);
  for (const mismatch of [
    { id: 'A43770703' }, { id: 'A10020038' }, { id: 'a10020620' },
    { lawd: '41173' }, { parcel: '846-0' }, { homes: 2632 },
  ]) assert.equal(aptSchoolEnrollmentNotice({ ...verified, ...mismatch }, 2027), undefined);
});

test('Firsbiel confirms a single compound-level assigned school, never repeats the 21m route detail', () => {
  const firs = { id: 'A10020038', lawd: '41430', parcel: '661-0', homes: 2180 };
  const notice = aptSchoolEnrollmentNotice(firs, 2027);
  assert.ok(notice?.coverage === 'whole-verified-compound');
  assert.deepEqual(notice.confirmedAcademicYears, [2026, 2027]);
  assert.deepEqual(notice.school, { id: 'B000004064', name: '내손초등학교' });
  assert.equal(notice.boundaryDistance, undefined);
  assert.equal(notice.buildings, undefined);
  assert.equal(aptSchoolEnrollmentNotice(firs, 2027, 101), undefined);
});

test('El Centro has two district zones without a whole-estate assignment, building mapping or distance', () => {
  const elCentro = { id: 'A10025188', lawd: '41430', parcel: '487-22', homes: 1774 };
  const notice = aptSchoolEnrollmentNotice(elCentro, 2027);
  assert.ok(notice?.coverage === 'split-zone');
  assert.deepEqual(notice.confirmedAcademicYears, [2026, 2027]);
  assert.deepEqual(notice.zones, [
    { id: 'B000004060', name: '포일초등학교', zoneId: 'Z000102378' },
    { id: 'B000003868', name: '인덕원초등학교', zoneId: 'Z000101979' },
  ]);
  for (const field of ['school', 'buildings', 'boundaryDistance', 'score']) assert.equal(Object.hasOwn(notice, field), false);
  for (const building of [101, 201]) assert.equal(aptSchoolEnrollmentNotice(elCentro, 2027, building), undefined);
  assert.equal(aptSchoolEnrollmentNotice({ ...elCentro, parcel: '487-21' }, 2027), undefined);
});
