import type { AptLocationGrade } from './aptLocationScores';

type Access = [name: string, meters: number, osmReference: string, basis: 'walk' | 'boundary' | 'boundary-touch', quality: number | null, routeReference?: string];
export type AptHexAccess = { station?: Access; school?: Access };

export function hexAccessGrade(axis: 'station' | 'school', access?: Access): AptLocationGrade | undefined {
  if (!access) return undefined;
  const [name, meters, reference, basis, quality, routeReference] = access;
  if (!name || !Number.isFinite(meters) || meters < 0 ||
    !(axis === 'station' ? /^\d+$/ : /^(way|relation)\/\d+$/).test(reference) ||
    !(basis === 'walk' ? quality === 0 || quality === 1 :
      quality === null && (basis === 'boundary' || basis === 'boundary-touch' && axis === 'school' && meters === 0))) return undefined;
  // Only a reviewed public Kakao pedestrian result can supplement the existing OSM provenance.
  const kakao = basis === 'walk' && /^https:\/\/map\.kakao\.com\/\?map_type=TYPE_MAP&target=walk&rt=[\d%,]+&/.test(routeReference ?? '');
  const source = kakao ? routeReference! : 'https://www.openstreetmap.org/' + (axis === 'station' ? 'node/' : '') + reference;
  if (basis === 'boundary-touch') return {
    grade: 5,
    score: 10,
    distanceBasis: 'boundary-touch',
    label: name + ' · 단지 경계와 맞닿음 · © OpenStreetMap contributors',
    source, summary: '단지와 배정 학교의 경계가 선으로 이어집니다. 통학로 또는 차도 횡단 여부와는 별개입니다.',
  };
  const distance = Math.ceil(meters).toLocaleString('ko-KR') + 'm';
  const route = basis === 'walk' ? ('보행망 ' + distance) : ('경계 직선거리 ' + distance + ' · 보행경로 미확인');
  const thresholds = axis === 'school' ? [200, 350, 500, 750] : [300, 500, 750, 1000];
  return {
    grade: 1 + thresholds.filter(limit => meters <= limit).length,
    label: name + ' · ' + (kakao ? '카카오 도보 경로 · ' : '') + route + ' · © OpenStreetMap contributors',
    source,
    distanceBasis: basis,
    ...(axis === 'school' && { pending: '차도 횡단 미확인' }),
    ...(basis === 'boundary' && { summary: '단지 경계 기준 최단 직선거리입니다. 실제 보행거리와 다를 수 있습니다.' }),
    ...(kakao && {summary: '단지 경계에 연결된 보행로에서 출구까지 카카오맵으로 확인했습니다. 단지 내 동별 거리와는 다릅니다.'}),
  };
}

function checkStationWalk(metric: AptLocationGrade) {
  const label = metric.label ?? '';
  const measured = /(?:보행망|도보망?|도보거리)\s+[\d,]+\s*m/.test(label);
  return metric.grade !== null && measured && !/재확인 필요|직선거리|경로 미확인|기준점|연결부 추정|경계 인근/.test(label + ' ' + (metric.pending ?? ''))
    && (/카카오 도보 경로/.test(label) || /출입구 기준|경계 연결로|단지 경계 기준 최단 도보/.test(label) &&
    /번 출구|node\/\d+$/.test(label + ' ' + (metric.source ?? '')));
}

function checkSchoolWalk(metric: AptLocationGrade) {
  const label = metric.label ?? '';
  return metric.grade !== null && !/직선거리|단지 기준 경로 미확인|배정 미확인|기준점|연결부 추정|경계 인근/.test(label)
    && (metric.adjacentSchool === true || metric.crossings !== undefined && !metric.pending
      || /보행망\s+[\d,]+\s*m/.test(label) && /학교|초\s*·/.test(label)
      && /출입구 기준|경계 연결로|단지 경계 기준 최단 도보|카카오 도보 경로/.test(label));
}

/** Keep reviewed crossings and grounded routes; next prefer mapped paths, then geometric distance. */
export function applyAptHexAccess(grades: AptLocationGrade[], raw?: AptHexAccess) {
  const next = [...grades];
  if (!checkStationWalk(next[1])) {
    const station = hexAccessGrade('station', raw?.station);
    if (station) next[1] = station;
  }
  const school = hexAccessGrade('school', raw?.school);
  if (school && (!checkSchoolWalk(next[5]) ||
      school.distanceBasis === 'boundary-touch' && !next[5].adjacentSchool)) next[5] = school;
  return next;
}

const cached = new Map<string, Promise<Record<string, AptHexAccess>>>();
let vacantAxisFill: Promise<Record<string, AptHexAccess>> | undefined;
function fetchVacantAxisFill() {
  vacantAxisFill ??= fetch('/apt-hex-access/20261209/vacant-axis-fill.json', { signal: AbortSignal.timeout(8000) })
    .then(response => {
      if (!response.ok) throw Error('APT_HEX_VACANT_AXIS_FILL_UNAVAILABLE');
      return response.json() as Promise<Record<string, AptHexAccess>>;
    })
    .catch(() => { vacantAxisFill = undefined; return {} as Record<string, AptHexAccess>; });
  return vacantAxisFill;
}
let reviewedParcels: Promise<Record<string, AptHexAccess>> | undefined;
function fetchReviewedParcels() {
  reviewedParcels ??= fetch('/apt-hex-access/20261209/parcel-reviewed-fill.json', { signal: AbortSignal.timeout(8000) })
    .then(response => {
      if (!response.ok) throw Error('APT_HEX_PARCEL_REVIEW_UNAVAILABLE');
      return response.json() as Promise<Record<string, AptHexAccess>>;
    }).catch(() => { reviewedParcels = undefined; return {} as Record<string, AptHexAccess>; });
  return reviewedParcels;
}
export function fetchCatalogAptHexAccess(id: string): Promise<AptHexAccess | undefined> {
  const token = /^catalog-([a-f0-9]{24})$/.exec(id)?.[1];
  if (!token) return Promise.resolve(undefined);
  const key = token[0];
  let shard = cached.get(key);
  if (!shard) {
    shard = fetch('/apt-hex-access/20261209/' + key + '.json', { signal: AbortSignal.timeout(8000) })
      .then(response => {
        if (!response.ok) throw Error('APT_HEX_ACCESS_UNAVAILABLE');
        return response.json() as Promise<Record<string, AptHexAccess>>;
      }).catch(error => { cached.delete(key); throw error; });
    cached.set(key, shard);
  }
  return Promise.all([shard, fetchVacantAxisFill(), fetchReviewedParcels()]).then(([rows, fills, parcels]) => {
    const original = rows[token];
    const fill = fills[token];
    // A supplement can never replace a documented route or a prior review.
    const parcel = parcels[token];
    return original || fill || parcel ? { ...parcel, ...fill, ...original } : undefined;
  });
}
