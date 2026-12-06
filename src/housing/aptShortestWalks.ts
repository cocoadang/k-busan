import evidence from './aptShortestWalks.json';
import type { AptLocationGrade } from './aptLocationScores';

type Walk = { meters: number; name: string; quality: number; provider?: string; crossings?: number };
type Walks = { station?: Walk; stationMin?: number; school?: Walk & { assigned: boolean } };
const walks: Readonly<Partial<Record<string, Walks>>> = evidence.complexes;

const osm = 'https://www.openstreetmap.org/copyright';
const schoolZones = 'https://www.data.go.kr/data/15159265/fileData.do';
const routeBasis = ['등록 출입구 기준', '단지 경계 연결로 기준', '경계 인근 또는 기준점 연결 추정', '공개 보행망 연결부 추정'];
const credit = '© OpenStreetMap contributors';

function walkGrade({ meters, name, quality, provider, crossings }: Walk, assigned?: boolean): AptLocationGrade {
  const school = assigned !== undefined;
  const thresholds = school ? [200, 350, 500, 750] : [300, 500, 750, 1000];
  const grade = 1 + thresholds.filter(limit => meters <= limit).length;
  const context = school ? assigned ? '공식 통학구역' : '배정 미확인 · 인근 국공립초' : '철도역';
  const attribution = provider === 'kakao' ? '카카오 도보 경로'
    : provider === 'valhalla' ? 'Valhalla · ' + credit : credit;
  const crossingLabel = crossings === 1 ? '차도 횡단 1회 확인' : '횡단 미확인';
  return {
    grade: school ? Math.min(4, grade) : grade,
    label: [name, context, routeBasis[quality], '최단 보행망 ' + meters.toLocaleString('ko-KR') + 'm',
      school && crossingLabel, attribution].filter(Boolean).join(' · '),
    source: assigned ? schoolZones : provider === 'kakao' ? 'https://map.kakao.com/' : osm,
    ...(school && crossings === 1 && { crossings }),
    ...(school && crossings === undefined && { pending: '통학로 차도 횡단 횟수·차로 수 확인 필요' }),
  };
}

function keepCheckedWalk(current: AptLocationGrade, candidate: Walk) {
  if (candidate.quality < 2) return false;
  const label = current.label ?? '';
  const individuallyReviewed = /openstreetmap\.org\/(node|way)\/\d+/.test(current.source ?? '')
    && label.includes('보행망');
  const checkedCrossing = !label.includes('단지 기준 경로 미확인')
    && /차도 (?:횡단|교차) 없음|차도 횡단 \d+회/.test(label);
  return individuallyReviewed || checkedCrossing;
}

// Known endpoint conflicts are review holds, not replacement distances. Match
// the stale evidence, so a later verified route is not downgraded by these holds.
function flagStationRouteForReview(id: string, station: AptLocationGrade): AptLocationGrade {
  const label = station.label ?? '';
  if (id === 'A42983405' && label.startsWith('오이도 2번 출구 ·')
      && label.includes('경계 인근 또는 기준점 연결 추정 · 최단 보행망 4,617m')) {
    return {
      grade: null,
      label: '월곶역 1번 출구 · 경로 재확인 필요',
      source: 'https://www.openstreetmap.org/node/3408217106',
      pending: '경로 재확인 필요: 월곶역 1번 출구와 보행망이 연결되지 않아 기존 오이도역 우회 경로를 제외했습니다. 단지 출입구부터의 도보거리는 미확인입니다.',
    };
  }
  if (id === 'A13611202' && station.source === 'https://www.openstreetmap.org/node/3401490102'
      && label.includes('미아사거리역 4번 출구 · 공개 보행망 776m · 거리 기준 추정')) {
    return {
      ...station,
      pending: '경로 재확인 필요: 길음역 8번 출구와 미아사거리역 4번 출구 후보를 단지의 실제 출입구 기준으로 비교해야 합니다.',
    };
  }
  return station;
}

export function applyAptShortestWalks(id: string, grades: AptLocationGrade[]) {
  const item = walks[id];
  const updated = [...grades];
  if (item?.station && !keepCheckedWalk(grades[1], item.station)) updated[1] = walkGrade(item.station);
  else if (item?.stationMin !== undefined) updated[1] = {
    grade: 1, label: '단지 경계에서 역까지 직선거리 하한 ' + item.stationMin.toLocaleString('ko-KR') + 'm · 보행경로 미확인',
    source: osm,
  };
  updated[1] = flagStationRouteForReview(id, updated[1]);
  if (item?.school && !keepCheckedWalk(grades[5], item.school)) updated[5] = walkGrade(item.school, item.school.assigned);
  return updated;
}
