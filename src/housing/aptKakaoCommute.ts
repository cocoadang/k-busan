import { Firestore } from '@google-cloud/firestore';
import type { RequestHandler } from 'express';
import { compareAptCommutes, isKoreanPoint, straightLineKm, type AptCoordinates } from './aptWorkplaceRanking';
import type { AptCommute } from './aptTransitRouting';

const maxCandidates = 8;
const dailyLimit = 800;
const maxOrigins = 24;
const dateInSeoul = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const noRoute = new Set(['NO_RESULTS', 'STARTNODES_NULL', 'ENDNODES_NULL', 'SAME_POINT', 'START_LINK_NOT_FOUND', 'END_LINK_NOT_FOUND', 'TOO_FAR_AWAY', 'TOO_MANY_SEARCH_LINK', 'ROUTE_RESULT_NOT_FOUND']);
type RouteProperties = { totalDistance?: number; totalTime?: number; type?: string; transfers?: number };
type Leg = { type?: string; time?: number; vehicles?: { name?: string }[] };
type TransitRoute = { properties?: RouteProperties; steps?: { properties?: Leg }[] };
type RouteBody = { status?: string; route?: { properties?: RouteProperties }; routes?: TransitRoute[] };

function fromProperties(value: RouteProperties | undefined, mode: AptCommute['mode']): AptCommute | null {
  const distance = value?.totalDistance;
  const seconds = value?.totalTime;
  if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0 ||
      typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  return { km: distance / 1000, minutes: seconds / 60, mode, source: 'kakao' };
}

export function fromKakaoTransitRoute(route: TransitRoute): AptCommute | null {
  const type = route.properties?.type;
  const mode = type === 'SUBWAY' ? 'rail' : type === 'BUS' ? 'bus' : type === 'BUS_AND_SUBWAY' ? 'mixed' : null;
  const trip = mode ? fromProperties(route.properties, mode) : null;
  if (!trip) return null;
  const transfers = route.properties?.transfers;
  if (typeof transfers === 'number' && Number.isSafeInteger(transfers) && transfers >= 0) trip.transfers = transfers;
  const steps = Array.isArray(route.steps) ? route.steps.map(step => step?.properties) : [];
  const duration = { walking: 0, rail: 0, transfer: 0, waiting: 0 };
  const isRide = (step?: Leg) => step?.type === 'BUS' || step?.type === 'SUBWAY';
  const firstRide = steps.findIndex(isRide);
  const lastRide = steps.reduce((last, step, index) => isRide(step) ? index : last, -1);
  if (firstRide < 0) {
    if (mode === 'rail') trip.railTransfers = trip.transfers;
    return trip;
  }
  const typed = steps.every(step => step && (isRide(step) || step.type === 'WALKING'));
  const hasRail = steps.some(step => step?.type === 'SUBWAY');
  const hasBus = steps.some(step => step?.type === 'BUS');
  if (typed && hasRail === (mode !== 'bus') && hasBus === (mode !== 'rail')) {
    let previous: Leg | undefined;
    let walkedBetween = false;
    const boardings = { rail: 0, bus: 0 };
    let railChanges = 0;
    for (const step of steps) {
      if (!step || step.type === 'WALKING') {
        walkedBetween = true;
        continue;
      }
      const sameVehicle = previous?.type === step.type && !walkedBetween
        && previous?.vehicles?.some(vehicle => vehicle.name
          && step.vehicles?.some(current => current.name === vehicle.name));
      if (!sameVehicle) {
        if (step.type === 'BUS') boardings.bus++;
        else {
          boardings.rail++;
          if (previous?.type === 'SUBWAY') railChanges++;
        }
      }
      previous = step;
      walkedBetween = false;
    }
    trip.boardings = boardings;
    trip.transfers = boardings.rail + boardings.bus - 1;
    if (hasRail) trip.railTransfers = railChanges;
  } else if (mode === 'rail') {
    trip.railTransfers = trip.transfers;
  }
  for (const [index, step] of steps.entries()) {
    const seconds = step?.time;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return trip;
    if (isRide(step)) duration.rail += seconds / 60;
    else if (step?.type !== 'WALKING') return trip;
    else if (index > firstRide && index < lastRide) duration.transfer += seconds / 60;
    else duration.walking += seconds / 60;
  }
  return { ...trip, duration };
}

async function fetchRoute(key: string, from: AptCoordinates, to: AptCoordinates, kind: 'walk' | 'publictraffic', signal: AbortSignal) {
  const url = new URL('https://dapi.kakao.com/v2/routing/' + kind);
  url.search = new URLSearchParams({ start_x: String(from[1]), start_y: String(from[0]), end_x: String(to[1]), end_y: String(to[0]) }).toString();
  if (kind === 'walk') url.searchParams.set('route_mode', 'SHORTEST');
  const response = await fetch(url, { headers: { Authorization: 'KakaoAK ' + key }, signal });
  if (!response.ok) throw Error('KAKAO_ROUTE_UNAVAILABLE');
  const body = await response.json() as RouteBody;
  if (noRoute.has(body.status ?? '')) return null;
  if (body.status !== 'OK') throw Error('KAKAO_ROUTE_UNAVAILABLE');
  if (kind === 'walk') {
    const trip = fromProperties(body.route?.properties, 'walk');
    return trip ? { ...trip, duration: { walking: trip.minutes, rail: 0, transfer: 0, waiting: 0 } } : null;
  }
  const routes = Array.isArray(body.routes) ? body.routes : [];
  const trips = routes.flatMap(route => {
    const trip = fromKakaoTransitRoute(route);
    return trip ? [trip] : [];
  });
  return trips.sort(compareAptCommutes)[0] ?? null;
}

export function createAptKakaoCommuteHandler(): RequestHandler {
  let db: Firestore | undefined;
  let active = 0;
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const key = process.env.APT_KAKAO_REST_KEY?.trim();
    if (!key) { res.status(503).json({ error: 'APT_KAKAO_ROUTES_DISABLED' }); return; }
    const { origins, originGroups, offices } = req.body ?? {};
    const groups = originGroups ?? (Array.isArray(origins) ? origins.map(point => [point]) : null);
    if (!Array.isArray(groups) || groups.length < 1 || groups.length > maxCandidates ||
        !groups.every(group => Array.isArray(group) && group.length && group.every(isKoreanPoint)) ||
        groups.reduce((count, group) => count + group.length, 0) > maxOrigins ||
        !Array.isArray(offices) || offices.length < 1 || offices.length > 2 || !offices.every(isKoreanPoint)) {
      res.status(400).json({ error: 'APT_INVALID_COMMUTE_POINTS' });
      return;
    }
    if (active >= 3) { res.status(429).json({ error: 'APT_KAKAO_ROUTES_BUSY' }); return; }
    const pairs = (groups as AptCoordinates[][]).flat().flatMap(from => (offices as AptCoordinates[]).map(to => {
      const distance = straightLineKm(from, to);
      return { from, to, samePoint: distance === 0, walk: distance <= 3 };
    }));
    const walkCalls = pairs.filter(pair => pair.walk && !pair.samePoint).length;
    const transitCalls = pairs.filter(pair => !pair.samePoint).length;
    active++;
    try {
      if (transitCalls) {
        db ??= new Firestore({ databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)' });
        const day = db.collection('apt_route_quota_v1').doc(dateInSeoul.format(new Date()));
        const allowed = await db.runTransaction(async transaction => {
          const previous = (await transaction.get(day)).data();
          const walk = Number(previous?.walk ?? 0) + walkCalls;
          const transit = Number(previous?.transit ?? 0) + transitCalls;
          if (walk > dailyLimit || transit > dailyLimit) return false;
          // Reserve provider calls before issuing them, including calls that may time out.
          transaction.set(day, { walk, transit });
          return true;
        });
        if (!allowed) { res.status(429).json({ error: 'APT_KAKAO_DAILY_LIMIT' }); return; }
      }
      const signal = AbortSignal.timeout(7000);
      let upstreamAnswered = false;
      const routes = await Promise.all(pairs.map(async ({ from, to, samePoint, walk }): Promise<AptCommute | null> => {
        if (samePoint) return { km: 0, minutes: 0, mode: 'walk', source: 'kakao' };
        const results = await Promise.allSettled([
          fetchRoute(key, from, to, 'publictraffic', signal),
          walk ? fetchRoute(key, from, to, 'walk', signal) : Promise.resolve(null),
        ]);
        if (results[0].status === 'fulfilled' || (walk && results[1].status === 'fulfilled')) upstreamAnswered = true;
        const trips = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
        return trips.sort(compareAptCommutes)[0] ?? null;
      }));
      if (transitCalls && !upstreamAnswered && routes.every(route => route?.minutes !== 0)) {
        res.status(503).json({ error: 'APT_KAKAO_ROUTES_UNAVAILABLE' });
        return;
      }
      let offset = 0;
      const byComplex = (groups as AptCoordinates[][]).map(group => {
        const first = offset;
        offset += group.length * offices.length;
        return offices.map((_, office) => {
          const measured = group.flatMap((_, origin) => {
            const route = routes[first + origin * offices.length + office];
            return route ? [route] : [];
          });
          const preferred = measured.sort(compareAptCommutes)[0];
          return preferred && group.length > 1 ? { ...preferred, comparedEntrances: measured.length } : preferred ?? null;
        });
      });
      res.json({ routes: byComplex });
    } catch {
      res.status(503).json({ error: 'APT_KAKAO_ROUTES_UNAVAILABLE' });
    } finally {
      active--;
    }
  };
}
