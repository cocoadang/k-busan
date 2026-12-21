import { createHash } from 'node:crypto';
import { readAptLocationScore, scoreAptStationDistance, type AptLocationGrade } from './aptLocationScores';
import { aptMarketStationOfficialEvidence, type ReviewedMarketStationExit } from './aptReviewedMarketStationExits';
import evidence from './aptReviewedMarketStationExits.20261220.odbl.json';
import distances from './aptRankedStationExterior.20261221.odbl.json';
import supplemental from './aptSupplementalStationExits.20261221.odbl.json';

type Site = {
  id: string;
  address: string;
  coordinates: readonly number[];
  outline?: unknown;
  outlineSource?: string;
};

const verified: Readonly<Partial<Record<string, ReviewedMarketStationExit>>> = evidence.records as Record<string, ReviewedMarketStationExit>;
const exteriorMetres: Readonly<Partial<Record<string, number>>> = distances;

/** Vacancy only. Officially identified exits matched to public mapped coordinates
 * and existing whole-complex exteriors. Distances are not pedestrian routes. */
export function aptRankedStationExterior(existing: AptLocationGrade, site: Site): AptLocationGrade {
  if (existing.source || readAptLocationScore(existing) !== null) return existing;
  const reviewed = supplemental.records as Readonly<Partial<Record<string, ReviewedMarketStationExit>>>;
  const added = Object.hasOwn(reviewed, site.id) ? reviewed[site.id] : undefined;
  const exit = added ?? (Object.hasOwn(exteriorMetres, site.id) ? verified[site.id] : undefined);
  const metres = added?.metres ?? exteriorMetres[site.id];
  if (!exit || exit.basis !== 'boundary' || exit.outlineSource !== 'osm' && exit.outlineSource !== 'vworld'
    || site.address !== exit.address || site.outlineSource !== exit.outlineSource
    || site.coordinates.length !== 2 || site.coordinates[0] !== exit.coordinates[0] || site.coordinates[1] !== exit.coordinates[1]
    || !Array.isArray(site.outline) || !site.outline.length
    || createHash('sha256').update(JSON.stringify(site.outline)).digest('hex') !== exit.outlineDigest
    || metres === undefined || !Number.isFinite(metres) || metres <= 0 || Math.abs(metres - exit.metres) > .051) return existing;
  const score = scoreAptStationDistance(metres);
  const ref = aptMarketStationOfficialEvidence(exit);
  return {
    grade: 1, score, distanceBasis:'boundary', stationDistanceMetres: metres,
    label: exit.station + '역 ' + exit.ref + '번 출입구 · 단지 외곽선 직선거리 '
      + Math.round(metres).toLocaleString('ko-KR') + 'm · © OpenStreetMap contributors',
    source:'https://www.openstreetmap.org/node/' + exit.node,
    summary:'확인된 출입구 중 단지 외곽선에서 가장 가까운 곳입니다. 실제 보행거리는 아닙니다.',
    stationOfficialReference:ref.url,
  };
}
