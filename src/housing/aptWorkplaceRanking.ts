import { maxAptLocationScore } from './aptLocationScores';

export type AptCoordinates = [latitude: number, longitude: number];
export type AptWorkplace = { label: string; address: string; coordinates: AptCoordinates; hub?: string };

export function isKoreanPoint(point: unknown): point is AptCoordinates {
  return Array.isArray(point) && point.length === 2
    && typeof point[0] === 'number' && point[0] >= 33 && point[0] <= 39
    && typeof point[1] === 'number' && point[1] >= 124 && point[1] <= 132;
}

export function parseWorkplaceCoordinates(value: string): AptCoordinates | null {
  const match = value.match(/^(\d{2}\.\d+)\s*,\s*(\d{3}\.\d+)$/);
  if (!match) return null;
  const point = [Number(match[1]), Number(match[2])];
  return isKoreanPoint(point) ? point : null;
}

export function straightLineKm(a: AptCoordinates, b: AptCoordinates) {
  const radians = Math.PI / 180;
  const deltaLatitude = (b[0] - a[0]) * radians;
  const deltaLongitude = (b[1] - a[1]) * radians;
  const arc = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(a[0] * radians) * Math.cos(b[0] * radians) * Math.sin(deltaLongitude / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export type AptTransitBoardings = { rail: number; bus: number };

export type AptCommuteModel = { method: 'rail-graph-v1' | 'central-transit-v1'; networkEdition: string };
type CommuteTime = {
  estimate?: AptCommuteModel;
  km?: number;
  duration?: { walking: number; rail: number; transfer: number; waiting: number };
  minutes: number;
  mode?: 'rail' | 'walk' | 'bus' | 'mixed';
  source?: 'kakao';
  centerFallback?: true;
  transfers?: number;
  railTransfers?: number;
  boardings?: AptTransitBoardings;
};

function transitBoardings(route: CommuteTime | number | null): AptTransitBoardings {
  if (!route || typeof route === 'number' || route.mode === 'walk') return { rail: 0, bus: 0 };
  if (route.boardings) return route.boardings;
  const changes = route.transfers ?? route.railTransfers;
  if (route.mode === 'bus') return { rail: 0, bus: (changes ?? 0) + 1 };
  if (route.mode === 'mixed') {
    // At least one ride of each mode is known. Charge any unclassified rides at the lower rate.
    return { rail: Math.max(1, changes ?? 0), bus: 1 };
  }
  return { rail: route.mode === 'rail' || changes !== undefined ? (changes ?? 0) + 1 : 0, bus: 0 };
}

export function aptCommuteScore(route: CommuteTime | number | null) {
  const minutes = typeof route === 'number' ? route : route?.minutes;
  if (minutes === undefined || !Number.isFinite(minutes) || minutes < 0) {
    return { points: 0, railPenalty: 0, busPenalty: 0, deducted: 0 };
  }
  const base = minutes <= 5 ? 100
    : minutes <= 65 ? 100 - (minutes - 5) * 90 / 60
    : minutes < 90 ? 10 - (minutes - 65) * 9 / 25 : 1;
  const { rail, bus } = transitBoardings(route);
  const railPenalty = rail * 10;
  const busPenalty = bus * 20;
  const points = Math.max(1, base - railPenalty - busPenalty);
  return { points, railPenalty, busPenalty, deducted: base - points };
}

export function aptCommutePoints(route: CommuteTime | number | null) {
  return aptCommuteScore(route).points;
}

function rideScore(route: CommuteTime) {
  const counts = route.boardings;
  if (!counts || !Number.isSafeInteger(counts.rail) || !Number.isSafeInteger(counts.bus)
    || counts.rail < 0 || counts.bus < 0) return null;
  const mode = counts.rail && counts.bus ? 'mixed' : counts.rail ? 'rail' : counts.bus ? 'bus' : null;
  if (route.mode !== mode) return null;
  if ((route.transfers !== undefined && route.transfers !== counts.rail + counts.bus - 1)
    || (route.railTransfers !== undefined && (!Number.isSafeInteger(route.railTransfers)
      || route.railTransfers < 0 || route.railTransfers > Math.max(0, counts.rail - 1)))) return null;
  return aptCommuteScore(route);
}

// Exact provider results require real entrance endpoints and consistent boardings.
export function verifiedAptCommuteScore(route: CommuteTime | number | null) {
  if (!route || typeof route === 'number' || route.source !== 'kakao' || route.centerFallback
    || !Number.isFinite(route.minutes) || route.minutes < 0) return null;
  return route.mode === 'walk' ? aptCommuteScore(route) : rideScore(route);
}

// An explicitly versioned, complete network model can fill a missing exact route.
export function rankingAptCommuteScore(route: CommuteTime | number | null) {
  const verified = verifiedAptCommuteScore(route);
  if (verified) return verified;
  if (!route || typeof route === 'number' || route.source || route.centerFallback
    || (route.estimate?.method !== 'rail-graph-v1' && route.estimate?.method !== 'central-transit-v1')
    || !/^\d{4}-\d{2}-\d{2}$/.test(route.estimate.networkEdition)
    || !Number.isFinite(route.minutes) || route.minutes <= 0
    || !Number.isFinite(route.km) || route.km! <= 0) return null;
  const d = route.duration;
  if (!d || ![d.walking, d.rail, d.transfer, d.waiting].every(n => Number.isFinite(n) && n >= 0)
    || Math.abs(d.walking + d.rail + d.transfer + d.waiting - route.minutes) > 1e-6) return null;
  if (route.estimate.method === 'central-transit-v1') {
    if (route.railTransfers !== undefined) return null;
    if (route.mode === 'walk') {
      return route.boardings === undefined && route.transfers === undefined &&
        d.walking > 0 && d.rail === 0 && d.waiting === 0 && d.transfer === 0 ? aptCommuteScore(route) : null;
    }
    if (d.rail <= 0 || d.waiting <= 0 || route.transfers === undefined ||
        route.transfers > 2 || (route.transfers > 0) !== (d.transfer > 0)) return null;
    return rideScore(route);
  }
  if (route.mode === 'walk' && d.walking > 0 && d.rail === 0 && d.waiting === 0 && d.transfer === 0)
    return aptCommuteScore(route);
  if (route.mode !== 'rail' || d.rail <= 0 || d.waiting <= 0
    || !Number.isSafeInteger(route.railTransfers) || route.railTransfers! < 0
    || route.boardings !== undefined || route.transfers !== undefined) return null;
  return aptCommuteScore(route);
}

export function compareAptCommutes(a: CommuteTime & { km: number }, b: CommuteTime & { km: number }) {
  const left = verifiedAptCommuteScore(a);
  const right = verifiedAptCommuteScore(b);
  if (left && !right) return -1;
  if (right && !left) return 1;
  if (left && right) {
    const byScore = right.points - left.points
      || (left.railPenalty + left.busPenalty) - (right.railPenalty + right.busPenalty);
    if (byScore) return byScore;
  }
  return a.minutes - b.minutes || a.km - b.km;
}

export type AptRecommendationTier = { name: string; rank: number; priceBandRank?: number; nearbyMetres?: number; nearbyRepresentative?: string };
export type AptRecommendationTiers = Readonly<Partial<Record<string, AptRecommendationTier>>>;
export const aptSearchWeights = { price: 30, tier: 30, location: 20, commute: 20 } as const;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function aptBudgetPricePoints(price: number, [, maximum]: readonly [number, number]) {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(maximum) || maximum <= 0) return null;
  return aptSearchWeights.price * clamp01(price / maximum);
}

export function aptLivingRankPoints(rank?: number) {
  if (rank === undefined || !Number.isFinite(rank) || rank < 1) return null;
  // Search uses the relative price band on the 1.0 to 5.0 point scale.
  return aptSearchWeights.tier * clamp01((5 - rank) / 4);
}

export const aptRankingHexAxisCount = 6;

export function validAptRankingAxisScore(score: number | null | undefined): score is number {
  return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= maxAptLocationScore;
}

export function aptPriorityBreakdown(
  routes: (CommuteTime | number | null)[],
  price: number,
  priceRange: readonly [number, number],
  locationScores: (number | null)[],
  tierRank?: number,
) {
  const checkedAxes = locationScores.slice(0, aptRankingHexAxisCount).filter(validAptRankingAxisScore);
  const { location: locationWeight, commute: commuteWeight } = aptSearchWeights;
  const axisWeight = locationWeight / aptRankingHexAxisCount;
  const location = checkedAxes.length
    ? axisWeight * checkedAxes.reduce((sum, score) => sum + score, 0) / maxAptLocationScore
    : null;
  const checkedCommutes = routes.flatMap(route => {
    const score = rankingAptCommuteScore(route);
    return score ? [score.points] : [];
  });
  const verifiedCommuteWeight = routes.length ? commuteWeight * checkedCommutes.length / routes.length : 0;
  const commute = checkedCommutes.length ? checkedCommutes.reduce((sum, points) => sum + points, 0)
    * commuteWeight / (100 * routes.length) : null;
  const pricePoints = aptBudgetPricePoints(price, priceRange);
  const tier = aptLivingRankPoints(tierRank);
  return { price: pricePoints, tier, location, commute,
    verifiedWeight: locationWeight * checkedAxes.length / aptRankingHexAxisCount + verifiedCommuteWeight + (tier === null ? 0 : aptSearchWeights.tier) + (pricePoints === null ? 0 : aptSearchWeights.price) };
}

export function aptPriority(...args: Parameters<typeof aptPriorityBreakdown>) {
  const { price, tier, location, commute } = aptPriorityBreakdown(...args);
  return (price ?? 0) + (tier ?? 0) + (location ?? 0) + (commute ?? 0);
}
