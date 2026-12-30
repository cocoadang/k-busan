import coverage from './apt-map-outlines/map-coverage-20261222.json';
import chowol from './apt-map-outlines/chowol-20261222.json';
import type { AptOutline } from './aptComplexOutline';
import type { AptMapDisplay, AptMapReference } from './aptMapDisplay';

type Review = {
  point: [number, number];
  identity?: { name: string; homes: number };
  source: 'seoul_kras' | 'gg_kras' | 'seoul_parcel' | 'gg_parcel' | 'osm' | AptMapReference['source'];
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
  // The original OSM site covered only 1BL. This exception expires on any
  // upstream change, including a correction to that exact ring. Keep both
  // cadastral rings separate and never feed them back into scoring.
  if (row.id === 'A10020544' && row.id === chowol.id &&
      row.name === chowol.name && row.homes === chowol.homes &&
      row.coordinates?.[0] === chowol.point[0] && row.coordinates[1] === chowol.point[1] &&
      !current.mapReference && current.outlineSource === 'osm' &&
      current.outlineReference === chowol.previous.reference &&
      JSON.stringify(current.outline) === JSON.stringify(chowol.previous.polygons)) {
    return { ...row, outline: chowol.blocks.map(block => block.polygon) as AptOutline,
      outlineSource: 'gg_kras', outlineReference: chowol.reference, keepMapPoint: true };
  }
  if (!record || current.outline?.length || current.mapReference ||
      (record.identity && (record.identity.homes !== row.homes || record.identity.name !== row.name)) ||
      row.coordinates?.[0] !== record.point[0] || row.coordinates[1] !== record.point[1]) return current;
  const { source, polygons, reference } = record;
  if (source === 'kras_parcel' || source === 'building_footprints' || source === 'osm_residential') {
    return { ...row, mapReference: { source, polygons, reference } };
  }
  return { ...row, outline: polygons, outlineSource: source, outlineReference: reference, keepMapPoint: true };
}
