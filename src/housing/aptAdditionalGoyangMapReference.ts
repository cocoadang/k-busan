import reference from './aptAdditionalGoyangMapReference.20261220.odbl.json';
import type { AptOutline } from './aptComplexOutline';

type MapIdentity = { id: string; lawd: string; parcel: string; homes: number; address: string; coordinates?: number[] };
type Reference = Omit<MapIdentity, 'id'> & { outline: AptOutline; source: string };
const references = reference.complexes as unknown as Readonly<Partial<Record<string, Reference>>>;

// Display-only fallback. Do not call from aptPublicComplex or route/school scoring.
export function reviewedAdditionalGoyangMapReference(complex: MapIdentity) {
  const row = Object.hasOwn(references, complex.id) ? references[complex.id] : undefined;
  // Empty/placeholder parcel values are identity guards only, never cadastral claims.
  if (!row || row.lawd !== complex.lawd || row.parcel !== complex.parcel || row.homes !== complex.homes
    || row.address !== complex.address || !complex.coordinates
    || !row.coordinates?.every((coordinate, i) => coordinate === complex.coordinates![i])) return undefined;
  return { outline: row.outline, outlineSource: 'osm' as const, outlineReference: row.source };
}
