import evidence from './aptMarketSeoulTerrainEvidence.json';
import { aptCatalogTerrainGrade, useSupplementalAptTerrain } from './aptCatalogTerrain';
import type { AptLocationGrade } from './aptLocationScores';

export function applyAptMarketSeoulTerrain(
  existing: AptLocationGrade, id: string, name: string, coordinates: readonly number[],
): AptLocationGrade {
  if (existing.source || existing.grade !== null || existing.score != null) return existing;
  if (!Object.hasOwn(evidence.rows, id)) return existing;
  const row = evidence.rows[id as keyof typeof evidence.rows];
  const [expectedName, anchor, metres, , latest] = row as [string, number[], number, number[], number[]];
  if (expectedName !== name || coordinates.length !== 2 ||
      coordinates[0] !== anchor[0] || coordinates[1] !== anchor[1]) return existing;
  return useSupplementalAptTerrain(existing, aptCatalogTerrainGrade([metres, latest[2]], evidence.source));
}
