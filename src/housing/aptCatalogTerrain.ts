import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

type Survey = [reliefMeters: number, observations: number];
const dataSource = 'https://data.seoul.go.kr/dataList/OA-22241/F/1/datasetView.do';
let surveys: Promise<Record<string, Survey>> | undefined;

/** Official surrounding terrain samples are not an observed walking slope. */
export function aptCatalogTerrainGrade(raw: unknown): AptLocationGrade | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [metres, count] = raw;
  if (!Number.isFinite(metres) || metres < 0 || metres > 200 || !Number.isSafeInteger(count) || count < 10) return undefined;
  const metrics: AptLocationGrade[] = Array.from({length: 6}, () => ({grade: null}));
  metrics[4] = {grade: 1, label: '주변 고도차 ' + metres + 'm', source: dataSource,
    summary: '서울시 공개 표고점 중 단지 기준 60~210m의 10~90백분위 고도차입니다. 실제 보행로 경사는 아닙니다.'};
  return scoreAptLocation(metrics, 0, null)[4];
}

export async function fetchAptMapTerrain(id: string): Promise<AptLocationGrade | undefined> {
  if (!/^(?:catalog-[a-f0-9]{24}|A\d{8})$/.test(id)) return undefined;
  surveys ??= fetch('/apt-catalog-terrain/seoul-survey-v1.json', {signal: AbortSignal.timeout(8_000)})
    .then(response => {
      if (!response.ok) throw Error('APT_TERRAIN_UNAVAILABLE');
      return response.json() as Promise<Record<string, Survey>>;
    }).catch((error: unknown) => {surveys = undefined; throw error;});
  const data = await surveys;
  return aptCatalogTerrainGrade(data[id]);
}

export function useSupplementalAptTerrain(existing: AptLocationGrade, supplemental?: AptLocationGrade): AptLocationGrade {
  return supplemental && existing.grade === null && existing.score == null ? supplemental : existing;
}
