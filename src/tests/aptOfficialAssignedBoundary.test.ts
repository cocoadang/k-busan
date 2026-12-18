import assert from 'node:assert/strict';
import test from 'node:test';
import type { AptLocationGrade } from '../housing/aptLocationScores';
import { applyAptOfficialAssignedBoundary } from '../housing/aptOfficialAssignedBoundary';
import { aptOfficialSchoolZoneMatch } from '../housing/aptOfficialSchoolZoneMatch';
import boundaryRows from '../housing/aptOfficialAssignedBoundary.20261208.json';

const complex = { id: 'A10020039', lawd: '41370', parcel: '397-0', homes: 1030 };
const estimated = { grade: 4, label: '마루초등학교 · 공식 통학구역 · 경계 인근 또는 기준점 연결 추정 · 최단 보행망 193m · 횡단 미확인 · © OpenStreetMap contributors' } as const;

test('only an exact known parcel and same official school gets one mapped fallback distance', () => {
  assert.equal(Object.keys(boundaryRows).length, 49);
  const current = aptOfficialSchoolZoneMatch(complex);
  const result = applyAptOfficialAssignedBoundary(complex, estimated, current);
  assert.equal(result.distanceBasis, 'boundary');
  assert.equal(result.schoolDistanceMetres, 48.7);
  assert.match(result.label!, /마루초등학교 · 경계 직선거리 49m/);
  assert.doesNotMatch(result.label!, /193m|보행망/);
  assert.equal(result.source, 'https://www.openstreetmap.org/way/1561027288');
  for (const mismatch of [{ ...complex, parcel: '398-0' }, { ...complex, homes: 1031 }]) {
    assert.equal(applyAptOfficialAssignedBoundary(mismatch, estimated, current), estimated);
  }
  assert.equal(applyAptOfficialAssignedBoundary(complex, estimated), estimated);
  assert.equal(applyAptOfficialAssignedBoundary(complex, estimated,
    { ...current!, coverage: 'split-zone' }), estimated);
  assert.equal(applyAptOfficialAssignedBoundary(complex, estimated,
    { ...current!, zones: [{ ...current!.zones[0], schoolId: 'B000000000' }] }), estimated);
});

test('verified walking, user adjacency and existing measured facts cannot be replaced', () => {
  const current = aptOfficialSchoolZoneMatch(complex);
  const facts: AptLocationGrade[] = [
    { grade: 5, label: '마루초등학교 · 등록 출입구 기준 · 최단 보행망 123m · 차도 횡단 없음' },
    { ...estimated, crossings: 1 },
    { ...estimated, adjacentSchool: true },
    { ...estimated, distanceBasis: 'boundary' as const, schoolDistanceMetres: 20 },
  ];
  for (const grade of facts) assert.equal(applyAptOfficialAssignedBoundary(complex, grade, current), grade);
});
