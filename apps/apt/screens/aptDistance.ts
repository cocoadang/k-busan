import type { LocationPoint } from './AptMapLocation';

export type Measurement = { points: LocationPoint[]; finished: boolean };
export type MeasureAction = 'toggle' | 'close' | 'undo' | 'reset' | 'finish' | 'resume'
  | { point: LocationPoint };

const rad = Math.PI / 180;

// Both map providers supply latitude/longitude. Measure each leg on the
// earth, independently of the current projection, zoom and screen density.
export function distanceMeters([lat1, lon1]: LocationPoint, [lat2, lon2]: LocationPoint) {
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function formatDistance(meters: number) {
  if (meters > 0 && meters < 1) return '1m 미만';
  if (Math.round(meters) < 1000) return Math.round(meters) + 'm';
  return (meters / 1000).toFixed(2) + 'km';
}

export function measurePath(points: LocationPoint[]) {
  const legs = points.slice(1).map((end, i) => distanceMeters(points[i], end));
  return { points, legs, total: legs.reduce((sum, length) => sum + length, 0) };
}

export function changeMeasurement(state: Measurement | null, action: MeasureAction): Measurement | null {
  if (action === 'toggle') return state ? null : { points: [], finished: false };
  if (!state || action === 'close') return null;
  const { points, finished } = state;
  if (action === 'reset') return { points: [], finished: false };
  if (action === 'resume') return { points, finished: false };
  if (finished) return state;
  if (action === 'finish') return points.length > 1 ? { points, finished: true } : state;
  if (action === 'undo') return { points: points.slice(0, -1), finished: false };
  const [lat, lng] = action.point;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return state;
  const last = points.at(-1);
  if (last && distanceMeters(last, action.point) < 0.1) return state;
  return { points: [...points, action.point], finished: false };
}
