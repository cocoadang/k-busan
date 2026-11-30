import { isKoreanPoint } from './aptWorkplaceRanking';

export type WalkPoint = { lat: number; lng: number };
export type BuildingRoute = {
  name: string;
  meters: number;
  gate: { point: WalkPoint; registered: boolean };
  estimated: boolean;
};
export type BuildingWalk = {
  id: string;
  label: string;
  point: WalkPoint;
  station?: BuildingRoute;
  school?: BuildingRoute;
};

export function validBuildingWalks(value: unknown): value is BuildingWalk[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 150) return false;
  const point = (item: WalkPoint | undefined) => !!item && isKoreanPoint([item.lat, item.lng]);
  const route = (item: BuildingRoute | undefined) => !!item && typeof item.name === 'string'
    && item.name.trim().length > 0 && Number.isInteger(item.meters) && item.meters > 0 && item.meters <= 6000
    && typeof item.estimated === 'boolean' && typeof item.gate?.registered === 'boolean' && point(item.gate.point);
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !/^\d{1,18}$/.test(item.id) || ids.has(item.id)
      || typeof item.label !== 'string' || item.label.length > 80 || !point(item.point)
      || (!item.station && !item.school) || (item.station && !route(item.station)) || (item.school && !route(item.school))) return false;
    ids.add(item.id);
  }
  return true;
}

export const buildingLabel = (item: BuildingWalk, index: number) => item.label.trim() || '지도 주거동 ' + (index + 1);

export function highlightGates(block?: BuildingWalk) {
  if (!block) return [];
  const gates = new Map<string, BuildingRoute['gate'] & { label: string }>();
  for (const [label, route] of [['지하철역', block.station], ['초등학교', block.school]] as const) {
    if (!route) continue;
    const { gate } = route;
    const id = gate.point.lat + ',' + gate.point.lng;
    const previous = gates.get(id);
    gates.set(id, { ...gate, label: previous ? '지하철역·초등학교 출입구' : label + ' 출입구' });
  }
  return [...gates.values()];
}

export type BuildingWalkRanges = Partial<Record<'station' | 'school', { min: number; max: number; count: number }>>;

export function buildingWalkRanges(buildings?: BuildingWalk[]): BuildingWalkRanges | undefined {
  if (!buildings?.length) return;
  const ranges: BuildingWalkRanges = {};
  for (const field of ['station', 'school'] as const) {
    const distances = buildings.flatMap(block => block[field] ? [block[field].meters] : []);
    if (distances.length) ranges[field] = { min: Math.min(...distances), max: Math.max(...distances), count: distances.length };
  }
  return ranges;
}

export function formatWalkRange(range: NonNullable<BuildingWalkRanges['station']>) {
  const min = range.min.toLocaleString('ko-KR') + 'm';
  return min + (range.min === range.max ? '' : '–' + range.max.toLocaleString('ko-KR') + 'm') + ' (' + range.count + '개 동)';
}
