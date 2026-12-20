import assert from 'node:assert/strict';
import test from 'node:test';
import { aptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';
import { applyAptRepresentativeSchoolDistance } from '../housing/aptRepresentativeSchoolDistance';

const rows = [
  ['A10026043', '631-0', 1033, 601, 610, '갈매초등학교', 44.720, 679154814],
  ['A10026867', '651-0', 1018, 401, 412, '갈매초등학교', 29.999, 679155553],
  ['A10027267', '569-0', 1444, 201, 214, '산마루초등학교', 176.615, 679174581],
  ['A10027574', '590-0', 1075, 301, 314, '산마루초등학교', 277.529, 679174583],
] as const;

test('four Galmae complexes join the final 2027 notice to separately dated exact building lists', () => {
  for (const [id, parcel, homes, first, last, school, metres, way] of rows) {
    const complex = { id, lawd: '41310', parcel, homes };
    const notice = aptSchoolEnrollmentNotice(complex, 2027);
    assert.ok(notice?.coverage === 'residential-buildings');
    assert.equal(notice.publishedOn, '2026-12-04');
    assert.equal(notice.addressJoinEffectiveOn, '2024-12-26');
    assert.equal(notice.school.name, school);
    assert.deepEqual(notice.buildings, Array.from({ length: last - first + 1 }, (_, i) => first + i));
    assert.deepEqual(aptSchoolEnrollmentNotice(complex, 2027, last), notice);
    assert.equal(aptSchoolEnrollmentNotice(complex, 2027, last + 1), undefined);
    assert.equal(aptSchoolEnrollmentNotice({ ...complex, homes: homes + 1 }, 2027), undefined);
    assert.equal(aptSchoolEnrollmentNotice(complex, 2028), undefined);
    const base = { grade: 4 as const, label: school + ' · 보행망 추정' };
    assert.equal(applyAptRepresentativeSchoolDistance(id, base, notice, ''), base);
    const outline = 'https://www.openstreetmap.org/way/' + way;
    const fallback = applyAptRepresentativeSchoolDistance(id, base, notice, outline);
    assert.equal(fallback.distanceBasis, 'boundary');
    assert.equal(fallback.schoolDistanceMetres, metres);
    assert.equal(fallback.crossings, undefined);
    const walked = { grade: 4 as const, label: school + ' · 등록 출입구 기준 · 최단 도보 355m' };
    assert.equal(applyAptRepresentativeSchoolDistance(id, walked, notice, outline), walked);
  }
});
