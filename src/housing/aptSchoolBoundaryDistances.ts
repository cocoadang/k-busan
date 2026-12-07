import evidence from './aptSchoolBoundaryDistances.json';
import type { AptLocationGrade } from './aptLocationScores';

type Entry = readonly [string, number, number, string, string, number];
const distances = evidence as unknown as Readonly<Partial<Record<string, Entry>>>;

// An intersection of map polygons does not prove the absence of a road or
// an open passage. The existing scoring function caps distance-only data at 8.
export function aptSchoolBoundaryGrade(current: AptLocationGrade, id: string): AptLocationGrade {
  const fallback = distances[id];
  const label = current.label ?? '';
  if (!fallback || current.adjacentSchool || current.crossings !== undefined
      || current.summary || label.includes('등록 출입구 기준')) return current;
  const [name, distance, oldMeters, campus] = fallback;
  const [school] = label.split(' · ');
  const meters = label.match(/(?:보행망|도보망?)\s+([\d,]+)\s*m/)?.[1];
  if (school.replace(/등학교$/, '') !== name.replace(/등학교$/, '') || meters === undefined
      || Number(meters.replaceAll(',', '')) !== oldMeters) return current;
  const grade = Math.min(4, 1 + [200, 350, 500, 750].filter(limit => distance <= limit).length);
  return {
    grade,
    label: `${name} · 단지 경계→학교 경계 직선거리 ${distance.toLocaleString('ko-KR')}m · 횡단 미확인 · © OpenStreetMap contributors`,
    source: `https://www.openstreetmap.org/${campus}`,
    pending: '통학로 차도 횡단 횟수·차로 수 확인 필요',
  };
}
