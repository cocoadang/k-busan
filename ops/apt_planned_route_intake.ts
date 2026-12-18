/** Offline ingestion gate. It intentionally does not emit production AptCommute scores. */
type SourceUse = 'schedule' | 'walk' | 'transfer';
export type ReviewedRouteSource = {
  id: string;
  url: string;
  licenceUrl: string;
  reusable: true;
  uses: readonly SourceUse[];
  observedAt: string;
};
type VerifiedPoint = { id: string; lat: number; lon: number };
type RouteLeg = {
  kind: 'walk' | 'rail' | 'bus' | 'wait';
  from: VerifiedPoint;
  to: VerifiedPoint;
  departed: string;
  arrived: string;
  sourceId: string;
  waitBasis?: 'scheduled-departure' | 'scheduled-transfer';
};
export type PlannedRouteCandidate = {
  evidenceKind: 'dated-timetable-plan';
  origin: VerifiedPoint;
  destination: VerifiedPoint;
  departure: string;
  arrival: string;
  legs: readonly RouteLeg[];
};

const kstTime = /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/;
function time(value: string) {
  if (!kstTime.test(value)) throw new Error('Explicit dated KST time required');
  const stamp = Date.parse(value);
  if (!Number.isFinite(stamp) || new Date(stamp+9*3600_000).toISOString().slice(0,19) !== value.slice(0,19))
    throw new Error('Invalid time');
  return stamp;
}
function samePoint(x: VerifiedPoint, y: VerifiedPoint) {
  return !!x.id && x.id === y.id && Number.isFinite(x.lat) && x.lat === y.lat &&
    Number.isFinite(x.lon) && x.lon === y.lon && x.lat >= 33 && x.lat <= 39 && x.lon >= 124 && x.lon <= 132;
}
function officialLink(url: string) {
  try { const value = new URL(url); return value.protocol === 'https:' && !value.username && !value.password; }
  catch { return false; }
}
export function inspectPlannedRoute(route: PlannedRouteCandidate, reviewedSources: readonly ReviewedRouteSource[]) {
  const records = new Map(reviewedSources.map(source => [source.id, source]));
  if (records.size !== reviewedSources.length || route.evidenceKind !== 'dated-timetable-plan' ||
      route.legs.length < 4 || route.legs[0].kind !== 'walk' || route.legs.at(-1)?.kind !== 'walk')
    throw new Error('Incomplete dated door-to-door planned route');
  const start = time(route.departure), end = time(route.arrival);
  let cursor = start;
  let point = route.origin;
  let hasRide = false;
  for (const [i, leg] of route.legs.entries()) {
    const depart = time(leg.departed), arrive = time(leg.arrived);
    const isRide = leg.kind === 'rail' || leg.kind === 'bus';
    const use = isRide || leg.kind === 'wait' ? 'schedule' : leg.kind === 'walk'
      ? i === 0 || i === route.legs.length-1 ? 'walk' : 'transfer' : null;
    const source = records.get(leg.sourceId);
    if (!use || !source?.reusable || !source.uses.includes(use) ||
        !officialLink(source.url) || !officialLink(source.licenceUrl) || time(source.observedAt) > depart)
      throw new Error('Leg lacks reviewed reusable evidence');
    if (!samePoint(point,leg.from) || !samePoint(leg.to,leg.to) || arrive <= depart || depart !== cursor)
      throw new Error('Endpoints or time chain do not connect');
    if (leg.kind === 'wait') {
      const next = route.legs[i+1];
      if (!next || (next.kind !== 'rail' && next.kind !== 'bus') ||
          leg.waitBasis !== (hasRide ? 'scheduled-transfer' : 'scheduled-departure') ||
          !samePoint(leg.from,leg.to) || next.sourceId !== leg.sourceId)
        throw new Error('Wait must be explicit and supported by the next schedule');
    }
    if (isRide) {
      if (route.legs[i-1]?.kind !== 'wait' || samePoint(leg.from,leg.to)) throw new Error('No explicit wait or ride endpoints');
      hasRide = true;
    }
    if (leg.kind === 'walk' && samePoint(leg.from,leg.to)) throw new Error('Walk must have distinct endpoints');
    point = leg.to;
    cursor = arrive;
  }
  if (!hasRide || cursor !== end || !samePoint(point,route.destination)) throw new Error('Missing actual destination or last leg');
  return { evidenceKind: route.evidenceKind, rankEligible: false as const,
    originId: route.origin.id, destinationId: route.destination.id, departure: route.departure, arrival: route.arrival,
    minutes: (end-start)/60000, sourceIds: [...new Set(route.legs.map(leg => leg.sourceId))] };
}
