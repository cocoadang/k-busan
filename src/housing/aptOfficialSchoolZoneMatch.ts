import evidence from './aptOfficialSchoolZoneMatch.20260920.json';
import type { AptReviewedSchoolAssignment } from './aptReviewedSchoolRoutes';

type BoundarySource = NonNullable<AptReviewedSchoolAssignment['boundarySource']>;
type ZoneRow = readonly [schoolId: string, schoolName: string, zoneId: string];
type EvidenceRow = readonly [lawd: string, parcel: string, homes: number,
  boundarySource: BoundarySource, zones: readonly ZoneRow[]];
const matches = evidence.complexes as unknown as Readonly<Partial<Record<string, EvidenceRow>>>;

type Identity = { id: string; lawd: string; parcel: string; homes: number };

/** Historical official geometry only, never a school distance nor a route input. */
export function aptOfficialSchoolZoneMatch(complex: Identity): AptReviewedSchoolAssignment | undefined {
  const match = Object.hasOwn(matches, complex.id) ? matches[complex.id] : undefined;
  if (!match) return undefined;
  const [lawd, parcel, homes, boundarySource, rows] = match;
  if (complex.lawd !== lawd || complex.parcel !== parcel || complex.homes !== homes) return undefined;
  if (!rows.length || !['gov24', 'osm', 'vworld'].includes(boundarySource)) return undefined;
  const zones = rows.map(([schoolId, name, zoneId]) => ({ schoolId, name, zoneId }));
  return {
    edition: evidence.provenance.edition,
    coverage: new Set(zones.map(zone => zone.schoolId)).size === 1 ? 'single-zone' : 'split-zone',
    zones,
    source: evidence.provenance.source,
    method: 'full-compound-gis-overlap',
    boundarySource,
    schoolIdentityEdition: evidence.provenance.schoolIdentityEdition,
    schoolIdentitySource: evidence.provenance.schoolIdentitySource,
  };
}
