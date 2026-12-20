import type { AptLocationGrade } from './aptLocationScores';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

type MappedBoundary = {
  schoolId: string;
  name: string;
  metres: number;
  source: string;
  zoneId?: string;
};

// EPSG:5186 minimum distance from each compound ∩ official school zone
// to THAT zone's assigned school perimeter. Not from the entire compound.
const elCentroBoundaries: readonly MappedBoundary[] = [
  { schoolId: 'B000004060', name: '포일초등학교', zoneId: 'Z000102378', metres: 406.945,
    source: 'https://www.openstreetmap.org/way/381695294' },
  { schoolId: 'B000003868', name: '인덕원초등학교', zoneId: 'Z000101979', metres: 229.369,
    source: 'https://www.openstreetmap.org/way/808258891' },
];

function verifiedWalkForSchool(metric: AptLocationGrade, schoolNames: ReadonlySet<string>) {
  const label = metric.label ?? '';
  const [name] = label.split(' · ');
  return metric.grade !== null && schoolNames.has(name)
    && /(?:보행망|최단 도보)\s+[\d,]+\s*m/.test(label)
    && /등록 출입구 기준|출입구와 교문 확인/.test(label)
    && !/추정|직선거리|경로 미확인|배정 미확인/.test(label + ' ' + (metric.pending ?? ''));
}

export function applyAptRepresentativeSchoolDistance(
  id: string, base: AptLocationGrade, notice?: AptSchoolEnrollmentNotice, outlineReference?: string,
): AptLocationGrade {
  if (!notice) return base;
  const hasVerifiedGeometry = notice.coverage !== 'split-zone' && notice.boundaryDistance?.apartmentBoundarySource === 'osm';
  const explicitlyAssigned = hasVerifiedGeometry && base.label?.split(' · ')[0] === notice.school.name;
  // Do not let proximity to a different school override an exact assigned-school record.
  if ((!hasVerifiedGeometry || explicitlyAssigned) &&
      (base.schoolProximity || base.distanceBasis === 'boundary-touch' ||
        (base.adjacentSchool && base.crossings === 0))) return base;
  let chosen: MappedBoundary | undefined;
  if (notice.coverage === 'split-zone') {
    if (id !== 'A10025188' || notice.zones.length !== elCentroBoundaries.length) return base;
    const candidates = elCentroBoundaries.filter(candidate => notice.zones.some(zone =>
      zone.id === candidate.schoolId && zone.zoneId === candidate.zoneId && zone.name === candidate.name));
    // A whole-compound route does not identify an eligible portion of a split,
    // and incomplete or overlapping geometry is not a numerical substitute.
    if (candidates.length !== notice.zones.length) return base;
    chosen = [...candidates].sort((a, b) => a.metres - b.metres)[0];
  } else {
    if (!notice.boundaryDistance || (id !== 'A10020620' && !hasVerifiedGeometry)) return base;
    if (verifiedWalkForSchool(base, new Set([notice.school.name]))) return base;
    if (hasVerifiedGeometry && notice.boundaryDistance.apartmentBoundaryReference !== outlineReference) return base;
    chosen = { schoolId: notice.school.id, name: notice.school.name, metres: notice.boundaryDistance.metres,
      source: notice.boundaryDistance.schoolBoundarySource };
  }
  if (!chosen || !Number.isFinite(chosen.metres) || chosen.metres <= 0) return base;
  const metres = Math.round(chosen.metres).toLocaleString('ko-KR');
  return {
    grade: base.grade ?? 1,
    distanceBasis: 'boundary',
    schoolDistanceMetres: chosen.metres,
    label: (chosen.zoneId ? chosen.name.replace(/등학교$/, '') + ' 배정구역 기준' : chosen.name)
      + ' · 지도 경계 최단 직선거리 ' + metres + 'm · 통학로·횡단 미확인 · © OpenStreetMap contributors',
    source: chosen.source,
    pending: '통학로 차도 횡단 횟수·차로 수 확인 필요',
    summary: chosen.zoneId ? '해당 학교 배정구역과 단지 경계가 겹치는 부분만 사용했습니다. 주소별 배정은 고시를 확인하세요.'
      : '공식 배정 학교와 확인된 단지의 지도 경계 사이를 잰 거리이며 보행거리가 아닙니다.',
  };
}
