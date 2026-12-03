import { maxAptLocationScore } from './aptLocationScores';

export type AptCoordinates = [latitude: number, longitude: number];
export type AptWorkplace = { label: string; address: string; coordinates: AptCoordinates };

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

export function aptCommutePoints(minutes: number | null) {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return 0;
  if (minutes <= 5) return 100;
  if (minutes <= 65) return 100 - (minutes - 5) * 90 / 60;
  if (minutes < 90) return 10 - (minutes - 65) * 9 / 25;
  return 1;
}

export function aptPriority(
  routeMinutes: (number | null)[],
  price: number,
  priceRange: readonly [number, number],
  locationScores: (number | null)[],
) {
  const [lowest, highest] = priceRange;
  const priceScore = highest > lowest ? (price - lowest) / (highest - lowest) : 1;
  const locationScore = locationScores.reduce<number>((sum, score) => sum + (score ?? maxAptLocationScore / 2), 0)
    / (6 * maxAptLocationScore);
  if (!routeMinutes.length) return 100 * (0.75 * priceScore + 0.25 * locationScore);
  const commuteScore = routeMinutes.reduce<number>((sum, minutes) => sum + aptCommutePoints(minutes), 0)
    / (100 * routeMinutes.length);
  if (routeMinutes.length === 1) return 100 * (0.6 * commuteScore + 0.25 * priceScore + 0.15 * locationScore);
  return 100 * (0.4 * priceScore + 0.3 * locationScore + 0.3 * commuteScore);
}
