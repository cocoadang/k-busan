import data from './aptOfficialAssignedBoundary.20261208.json';
import type { AptLocationGrade } from './aptLocationScores';
import type { AptReviewedSchoolAssignment } from './aptReviewedSchoolRoutes';

type Row = readonly [lawd: string, parcel: string, homes: number, schoolId: string, name: string,
  metres: number, schoolGeometrySource: string, parcelRecordId: string];
const rows = data as unknown as Readonly<Partial<Record<string, Row>>>;

// Dated mapped-distance fallback. It never creates an assignment, walking path or crossing finding.
export function applyAptOfficialAssignedBoundary(
  complex: { id: string; lawd: string; parcel: string; homes: number },
  grade: AptLocationGrade,
  assignment?: AptReviewedSchoolAssignment,
): AptLocationGrade {
  if (assignment?.method !== 'full-compound-gis-overlap' || assignment.edition !== '2026-09-20'
      || assignment.coverage !== 'single-zone' || assignment.zones.length !== 1
      || !Object.hasOwn(rows, complex.id)) return grade;
  const row = rows[complex.id];
  if (!row) return grade;
  const [lawd, parcel, homes, schoolId, name, metres, source] = row;
  if (complex.lawd !== lawd || complex.parcel !== parcel || complex.homes !== homes
      || assignment.zones[0].schoolId !== schoolId || assignment.zones[0].name !== name
      || grade.grade === null || grade.schoolProximity || grade.adjacentSchool || grade.crossings !== undefined
      || grade.distanceBasis === 'boundary-touch' || grade.distanceBasis === 'boundary'
      || !grade.label?.startsWith(name + ' · 공식 통학구역 · ')
      || !/(?:경계 인근 또는 기준점 연결 추정|공개 보행망 연결부 추정) · 최단 보행망 [\d,]+m · 횡단 미확인/.test(grade.label)) return grade;
  return {
    grade: grade.grade,
    distanceBasis: 'boundary',
    schoolDistanceMetres: metres,
    label: name + ' · 경계 직선거리 ' + Math.round(metres).toLocaleString('ko-KR') + 'm · © OpenStreetMap contributors',
    source,
    pending: '통학로 차도 횡단 횟수·차로 수 확인 필요',
    summary: '공식 학구도의 배정 학교와 확인된 단지 경계 사이에서 잰 거리입니다. 보행거리나 횡단 여부가 아닙니다.',
  };
}
