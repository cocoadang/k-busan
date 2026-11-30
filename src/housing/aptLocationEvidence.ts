import importedEvidence from './aptLocationEvidence.json';

type Grade = { grade: number | null; label?: string | null; source?: string; pending?: string; summary?: string };
type Source = { source: string };
type Evidence = {
  station?: Source & { name: string; meters: number; from: string };
  terrain?: Source & { label: string; relief?: number; attribution?: string };
  school?: Source & { name: string; meters?: number; crossings?: Source & { adjacent: boolean; lanes: number[]; description: string } };
};
const evidence: Readonly<Record<string, Evidence>> = importedEvidence;
const terrainRanks = new Map([['평탄', 5], ['완만', 4], ['일부 경사', 3], ['언덕', 2], ['가파른 언덕', 1]]);
const formatDistance = (distance: number) => distance.toLocaleString('ko-KR') + 'm';

function measuredMeters(label?: string | null) {
  const value = label?.match(/(?:도보(?:망)?|보행망|직선거리)\s+([\d,]+)\s*m\b/)?.[1];
  const meters = value && Number(value.replace(/,/g, ''));
  return typeof meters === 'number' && meters > 0 ? meters : null;
}

function distanceGrade(meters: number, thresholds: number[]) {
  return 5 - thresholds.filter(limit => meters > limit).length;
}

export function applyAptLocationEvidence(id: string, input: Grade[]): Grade[] {
  const { station, terrain, school } = evidence[id] ?? {};
  const grades = [...input];
  // The previous seed assigned grades to these exact non-Naver routes.
  // Reclassify only that provenance and label, not independently verified grades.
  const legacyStation = station && grades[1].source === station.source &&
    grades[1].label === station.from + ' → ' + station.name + ' · 도보 ' + formatDistance(station.meters);
  if (station && !grades[1].label?.endsWith('경로 미확인') && (grades[1].grade === null || legacyStation)) {
    grades[1] = { grade: distanceGrade(station.meters, [300, 500, 750, 1000]),
      label: station.from + ' → ' + station.name + ' · 참고 도보 ' + formatDistance(station.meters) + ' · 거리 기준 추정 · 출입구 미확인',
      source: station.source };
  } else if (grades[1].grade === null && !grades[1].label?.endsWith('경로 미확인')) {
    const { label, source } = grades[1];
    const meters = measuredMeters(label);
    grades[1] = meters !== null && source ? {
      grade: distanceGrade(meters, [300, 500, 750, 1000]),
      label: label + ' · 거리 기준 추정 · 출입구 미확인', source,
    } : { ...grades[1], pending: '단지 기준점에서 역까지 보행 경로 확인 필요' };
  }
  if (terrain && grades[4].grade === null) {
    const label = terrain.relief === undefined ? terrain.label + ' · 공개 지형 자료'
      : '추정 · 주변 보행로 표면고도차 ' + terrain.relief + 'm';
    grades[4] = { grade: terrainRanks.get(terrain.label) ?? null, label, source: terrain.source, summary: terrain.attribution };
  } else if (grades[4].grade === null) {
    grades[4] = { ...grades[4], pending: '단지와 주변 보행로의 높이차 자료 확인 필요' };
  }
  const unsupportedArteonCrossing = id === 'A10025010' && grades[5].grade === 5 &&
    grades[5].source === 'https://www.geummaecatch.com/complex/119341/review' &&
    grades[5].label?.includes('공개 입주민 후기에서 확인한 단지 내 통학로');
  if (school && !grades[5].label?.endsWith('경로 미확인') && (grades[5].grade === null || unsupportedArteonCrossing)) {
    const { crossings } = school;
    const widest = Math.max(0, ...(crossings?.lanes ?? []));
    const count = crossings?.lanes.length ?? 0;
    const grade = !crossings ? null : widest >= 5 || (widest >= 3 && count > 1) ? 1
      : widest >= 3 || count > 1 ? 2 : count === 1 ? 3 : crossings.adjacent ? 5 : 4;
    const label = [school.name, school.meters === undefined ? null : '도보 ' + formatDistance(school.meters),
      crossings && crossings.description].filter(Boolean).join(' · ');
    grades[5] = { grade, label, source: crossings?.source ?? school.source,
      ...(grade === null && { pending: '통학로 차도 횡단 횟수·차선 수 확인 필요' }) };
  }
  if (grades[5].grade === null && !grades[5].label?.endsWith('경로 미확인')) {
    const { label, source } = grades[5];
    const meters = measuredMeters(label);
    if (meters !== null && source) {
      grades[5] = {
        grade: Math.min(4, distanceGrade(meters, [200, 350, 500, 750])),
        label: label + ' · 거리 기준 추정 · 횡단 미확인', source,
      };
    }
  }
  return grades;
}
