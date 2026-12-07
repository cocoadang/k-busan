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

type CommuteTime = {
  minutes: number;
  mode?: 'rail' | 'walk' | 'bus' | 'mixed';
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

export function compareAptCommutes(a: CommuteTime & { km: number }, b: CommuteTime & { km: number }) {
  const left = aptCommuteScore(a);
  const right = aptCommuteScore(b);
  return right.points - left.points
    || (left.railPenalty + left.busPenalty) - (right.railPenalty + right.busPenalty)
    || a.minutes - b.minutes || a.km - b.km;
}

export type AptRecommendationTier = { name: string; rank: number };
export type AptRecommendationTiers = Readonly<Partial<Record<string, AptRecommendationTier>>>;
const priceSpan = 100_000; // 10억 원, in 만원.
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function aptBudgetPricePoints(price: number, [minimum, maximum]: readonly [number, number]) {
  if (!Number.isFinite(price) || (minimum === 0 && !Number.isFinite(maximum))) return null;
  // When only a ceiling is entered, use its last 10억 as the scoring window.
  const floor = minimum === 0 ? Math.max(0, maximum - priceSpan) : minimum;
  return 20 * clamp01(1 - (price - floor) / priceSpan);
}

export function aptLivingRankPoints(rank?: number) {
  if (rank === undefined || !Number.isFinite(rank) || rank < 1) return null;
  // Fixed interpretation of the Apt living-tier scale (1.0 → 20; 5.0+ → 0).
  return 20 * clamp01((5 - rank) / 4);
}

export function aptPriorityBreakdown(
  routes: (CommuteTime | number | null)[],
  price: number,
  priceRange: readonly [number, number],
  locationScores: (number | null)[],
  tierRank?: number,
) {
  const locationScore = locationScores.reduce<number>((sum, score) => sum + (score ?? maxAptLocationScore / 2), 0)
    / (6 * maxAptLocationScore);
  // Keep 30:30 for two offices, and preserve the previous 1:4 location/commute emphasis for one.
  const [locationWeight, commuteWeight] = routes.length === 0 ? [60, 0]
    : routes.length === 1 ? [12, 48] : [30, 30];
  const checkedCommutes = routes.filter(route => {
    const minutes = typeof route === 'number' ? route : route?.minutes;
    return minutes !== undefined && Number.isFinite(minutes) && minutes >= 0;
  });
  const verifiedCommuteWeight = routes.length ? commuteWeight * checkedCommutes.length / routes.length : 0;
  const commute = checkedCommutes.length ? checkedCommutes.reduce<number>((sum, route) => sum + aptCommutePoints(route), 0)
    * commuteWeight / (100 * routes.length) : null;
  const pricePoints = aptBudgetPricePoints(price, priceRange);
  const tier = aptLivingRankPoints(tierRank);
  return { price: pricePoints, tier, location: locationWeight * locationScore, commute,
    verifiedWeight: locationWeight + verifiedCommuteWeight + (tier === null ? 0 : 20) + (pricePoints === null ? 0 : 20) };
}

export function aptPriority(...args: Parameters<typeof aptPriorityBreakdown>) {
  const { price, tier, location, commute } = aptPriorityBreakdown(...args);
  return (price ?? 0) + (tier ?? 0) + location + (commute ?? 0);
}
