import legacy from './aptMarketSeoulTerrainLegacy.json';
import evidence from './aptMarketSeoulTerrainEvidence.json';
import { aptCatalogTerrainGrade, useSupplementalAptTerrain } from './aptCatalogTerrain';
import type { AptLocationGrade } from './aptLocationScores';

export function applyAptMarketSeoulTerrain(
  existing: AptLocationGrade, id: string, name: string, coordinates: readonly number[], identity?: {address: string; homes: number},
): AptLocationGrade {
  if (existing.source || existing.grade !== null || existing.score != null) return existing;
  if (!Object.hasOwn(evidence.rows, id)) {
    if (!identity || !Object.hasOwn(legacy, id)) return existing;
    const [expectedName, address, homes, anchor, survey] = legacy[id as keyof typeof legacy] as
      [string, string, number, number[], number[]];
    if (name !== expectedName || address !== identity.address || homes !== identity.homes
      || coordinates.length !== 2 || coordinates[0] !== anchor[0] || coordinates[1] !== anchor[1]) return existing;
    return useSupplementalAptTerrain(existing, aptCatalogTerrainGrade(survey, evidence.source));
  }
  const row = evidence.rows[id as keyof typeof evidence.rows];
  const [expectedName, anchor, metres, , latest] = row as [string, number[], number, number[], number[]];
  if (expectedName !== name || coordinates.length !== 2 ||
      coordinates[0] !== anchor[0] || coordinates[1] !== anchor[1]) return existing;
  return useSupplementalAptTerrain(existing, aptCatalogTerrainGrade([metres, latest[2]], evidence.source));
}
