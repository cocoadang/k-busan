import data from './aptCadastralWalks.json';

type Grade = { grade: number | null; label?: string | null; source?: string; pending?: string; summary?: string };
type Walk = { name: string; meters: number; method: string; reference?: string };
type ComplexWalks = { station?: Walk; school?: Walk; assignedSchool?: string; stationPending?: boolean };
const walks: Readonly<Partial<Record<string, ComplexWalks>>> = data.complexes;

function walkGrade(walk: Walk, thresholds: number[], school = false): Grade {
  const distance = walk.meters.toLocaleString('ko-KR') + 'm';
  const basis = walk.method === 'osm_entrances' ? '출입구 기준 최단 도보'
    : walk.method === 'osm_reference_walk' ? '단지 기준점 도보'
    : walk.method === 'osm_boundary_reference_walk' ? '단지 경계 인근 도보'
    : '단지 경계 기준 최단 도보';
  const score = 5 - thresholds.filter(limit => walk.meters > limit).length;
  return {
    grade: school ? Math.min(4, score) : score,
    label: [basis, walk.name, '공개 보행망 ' + distance, '거리 기준 추정', school && '횡단 미확인', '© OpenStreetMap contributors'].filter(Boolean).join(' · '),
    source: walk.reference ?? data.source,
    ...(school && { pending: '통학로 차도 횡단 횟수·차선 수 확인 필요' }),
  };
}

export function applyAptCadastralWalks(id: string, grades: Grade[]) {
  const item = walks[id];
  if (!item) return grades;
  const updated = [...grades];
  if (item.station) updated[1] = walkGrade(item.station, [300, 500, 750, 1000]);
  else if (item.stationPending) updated[1] = { grade: null, label: '단지 기준 지하철 도보 거리 미확인' };
  if (item.school) updated[5] = walkGrade(item.school, [200, 350, 500, 750], true);
  else if (item.assignedSchool) updated[5] = {
    grade: null,
    label: `${item.assignedSchool} · 배정 확인 · 도보 거리 미확인`,
    source: 'https://www.data.go.kr/data/15159265/fileData.do',
  };
  return updated;
}
