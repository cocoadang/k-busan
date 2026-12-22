import coverage from './apt-map-outlines/map-coverage-20261222.json';
import type { AptOutline } from './aptComplexOutline';
import type { AptMapDisplay, AptMapReference } from './aptMapDisplay';

type Review = {
  point: [number, number];
  source: 'seoul_kras' | 'gg_kras' | 'osm' | AptMapReference['source'];
  reference: string;
  polygons: AptOutline;
};
const records = coverage as unknown as Partial<Record<string, Review>>;

// Apply only to outgoing map rows, after scoring and identity resolution.
// A relocated point or a newer stored boundary invalidates this review.
export function withAptMapCoverage<T extends { id: string; coordinates?: readonly number[] | null }>(row: T): T & AptMapDisplay {
  const record = Object.hasOwn(records, row.id) ? records[row.id] : undefined;
  const current: T & AptMapDisplay = row;
  if (!record || current.outline?.length || current.mapReference ||
      row.coordinates?.[0] !== record.point[0] || row.coordinates[1] !== record.point[1]) return current;
  const { source, polygons, reference } = record;
  if (source === 'kras_parcel' || source === 'building_footprints') {
    return { ...row, mapReference: { source, polygons, reference } };
  }
  return { ...row, outline: polygons, outlineSource: source, outlineReference: reference, keepMapPoint: true };
}
