import data from './aptOfficialAssignedBoundary.20261208.json';
import type { AptLocationGrade } from './aptLocationScores';
import type { AptReviewedSchoolAssignment } from './aptReviewedSchoolRoutes';

type Row = readonly [lawd: string, parcel: string, homes: number, schoolId: string, name: string,
  metres: number, schoolGeometrySource: string, parcelRecordId: string];
const rows = data as unknown as Readonly<Partial<Record<string, Row>>>;

// Live OSM outlines remeasured independently of cadastral candidates; refs bind the displayed shape.
const osmRows: Readonly<Partial<Record<string, { row: Row; schoolVersion: number; zoneId: string }>>> = {
  A10026043: { row: ['41310', '631-0', 1033, 'B000004628', '갈매초등학교', 44.720,
    'https://www.openstreetmap.org/way/679155555', 'https://www.openstreetmap.org/way/679154814'], schoolVersion: 3, zoneId: 'Z000106189' },
  A10026867: { row: ['41310', '651-0', 1018, 'B000004628', '갈매초등학교', 29.999,
    'https://www.openstreetmap.org/way/679155555', 'https://www.openstreetmap.org/way/679155553'], schoolVersion: 3, zoneId: 'Z000106189' },
  A10027267: { row: ['41310', '569-0', 1444, 'B000026779', '산마루초등학교', 176.615,
    'https://www.openstreetmap.org/way/679173492', 'https://www.openstreetmap.org/way/679174581'], schoolVersion: 4, zoneId: 'Z000102423' },
  A10027574: { row: ['41310', '590-0', 1075, 'B000026779', '산마루초등학교', 277.529,
    'https://www.openstreetmap.org/way/679173492', 'https://www.openstreetmap.org/way/679174583'], schoolVersion: 4, zoneId: 'Z000102423' },
};

export const hasAptOsmAssignedBoundary = (id: string) => Object.hasOwn(osmRows, id);

// Dated mapped-distance fallback. It never creates an assignment, walking path or crossing finding.
export function applyAptOfficialAssignedBoundary(
  complex: { id: string; lawd: string; parcel: string; homes: number },
  grade: AptLocationGrade,
  assignment?: AptReviewedSchoolAssignment,
  outlineReference?: string,
): AptLocationGrade {
  if (assignment?.method !== 'full-compound-gis-overlap' || assignment.edition !== '2026-09-20'
      || assignment.coverage !== 'single-zone' || assignment.zones.length !== 1
  ) return grade;
  const osm = hasAptOsmAssignedBoundary(complex.id) ? osmRows[complex.id] : undefined;
  if (osm && (assignment.boundarySource !== 'osm' || assignment.zones[0].zoneId !== osm.zoneId
      || outlineReference !== osm.row[7])) return grade;
  const row = osm?.row ?? (Object.hasOwn(rows, complex.id) ? rows[complex.id] : undefined);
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
