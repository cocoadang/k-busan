import coverage from './apt-map-outlines/map-coverage-20261222.json';
import type { AptOutline } from './aptComplexOutline';
import type { AptMapDisplay, AptMapReference } from './aptMapDisplay';

type Review = {
  point: [number, number];
  identity?: { name: string; homes: number };
  source: 'seoul_kras' | 'gg_kras' | 'osm' | AptMapReference['source'];
  reference: string;
  polygons: AptOutline;
};
const records = coverage as unknown as Partial<Record<string, Review>>;

// Apply only to outgoing map rows, after scoring and identity resolution.
// Recheck the identity used to match the register. A merged or split complex
// can retain the old marker and ID even though its site has changed.
export function withAptMapCoverage<T extends { id: string; coordinates?: readonly number[] | null; name?: string; homes?: number }>(row: T): T & AptMapDisplay {
  const record = Object.hasOwn(records, row.id) ? records[row.id] : undefined;
  const current: T & AptMapDisplay = row;
  if (!record || current.outline?.length || current.mapReference ||
      (record.identity && (record.identity.homes !== row.homes || record.identity.name !== row.name)) ||
      row.coordinates?.[0] !== record.point[0] || row.coordinates[1] !== record.point[1]) return current;
  const { source, polygons, reference } = record;
  if (source === 'kras_parcel' || source === 'building_footprints') {
    return { ...row, mapReference: { source, polygons, reference } };
  }
  return { ...row, outline: polygons, outlineSource: source, outlineReference: reference, keepMapPoint: true };
}
