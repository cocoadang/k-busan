import measurements from './aptCatalogSurfaceRelief.20261222.json';
import { aptCatalogTerrainGrade } from './aptCatalogTerrain';
import type { AptLocationGrade } from './aptLocationScores';

// Copernicus GLO-30 COGs and the 2026-11-30 South Korea OpenStreetMap extract.
// Columns are P90–P10 relief, sample count and exclusion buffer around buildings.
const source = 'https://registry.opendata.aws/copernicus-dem/';
const credits = '© OpenStreetMap contributors · Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.';

export function reviewedCatalogTerrainGrade(id: string): AptLocationGrade | undefined {
  if (!Object.hasOwn(measurements, id)) return undefined;
  const [relief, count, buffer] = measurements[id as keyof typeof measurements];
  if (count < 30 || ![0, 3, 6, 9, 12].includes(buffer)) return undefined;
  const grade = aptCatalogTerrainGrade([relief, count], source);
  if (!grade) return undefined;
  const excluded = buffer ? `건물과 그 주변 ${buffer}m를` : '건물 내부와 경계를';
  return {
    ...grade,
    label: `주변 고도차 ${relief}m 추정`,
    summary: `Copernicus GLO-30 표면고도로 추정했습니다. 단지 기준 60~210m에서 ${excluded} 제외한 ${count}개 표본의 10~90백분위 고도차입니다. ${credits}`,
  };
}
