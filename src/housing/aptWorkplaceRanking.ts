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
  grades: (number | null)[],
) {
  const [lowest, highest] = priceRange;
  const priceScore = highest > lowest ? (price - lowest) / (highest - lowest) : 1;
  const locationScore = grades.reduce<number>((sum, grade) => sum + ((grade ?? 3) - 1) / 4, 0) / 6;
  if (!routeDistances.length) return 100 * (0.75 * priceScore + 0.25 * locationScore);
  if (routeDistances.length === 1) {
    const commuteScore = singleWorkplaceMinutes == null ? 0 : Math.max(0, Math.min(1, (65 - singleWorkplaceMinutes) / 60));
    return 100 * (0.6 * commuteScore + 0.25 * priceScore + 0.15 * locationScore);
  }
  const commuteScore = routeDistances.reduce<number>((sum, km) => sum + (km === null ? 0 : 10 / (10 + km)), 0) / routeDistances.length;
  return 100 * (0.2 * commuteScore + 0.6 * priceScore + 0.2 * locationScore);
}
