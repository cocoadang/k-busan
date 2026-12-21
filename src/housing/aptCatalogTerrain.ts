import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

type Survey = [reliefMeters: number, observations: number];
const dataSource = 'https://data.seoul.go.kr/dataList/OA-22241/F/1/datasetView.do';
const copernicusSource = 'https://registry.opendata.aws/copernicus-dem/';
const reviewedTerrain: Readonly<Partial<Record<string, Survey>>> = {
  'catalog-538ac89a15676929b9cf4d32': [7.9, 76], // 과천래미안센트럴스위트
  'catalog-616a8a87bb1ef080361b1664': [11.9, 82], // 래미안 원펜타스
};
const surveys = new Map<string, Promise<Record<string, Survey>>>();

/** Official surrounding terrain samples are not an observed walking slope. */
export function aptCatalogTerrainGrade(raw: unknown, source = dataSource): AptLocationGrade | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [metres, count] = raw;
  if (!Number.isFinite(metres) || metres < 0 || metres > 200 || !Number.isSafeInteger(count) || count < 10) return undefined;
  const metrics: AptLocationGrade[] = Array.from({length: 6}, () => ({grade: null}));
  metrics[4] = {grade: 1, label: '주변 고도차 ' + metres + 'm', source,
    summary: source === copernicusSource
      ? 'Copernicus GLO-30 제공 표면고도에서 단지 기준 60~210m의 건물 주변 표본을 제외한 10~90백분위 고도차입니다. © OpenStreetMap contributors'
      : '서울시 공개 표고점 중 단지 기준 60~210m의 10~90백분위 고도차입니다. 실제 보행로 경사는 아닙니다.'};
  return scoreAptLocation(metrics, 0, null)[4];
}

function surveyAsset(file: string) {
  let pending = surveys.get(file);
  if (!pending) {
    pending = fetch('/apt-catalog-terrain/' + file, {signal: AbortSignal.timeout(8_000)})
      .then(response => {
        if (!response.ok) throw Error('APT_TERRAIN_UNAVAILABLE');
        return response.json() as Promise<Record<string, Survey>>;
      }).catch((error: unknown) => {surveys.delete(file); throw error;});
    surveys.set(file, pending);
  }
  return pending;
}

export function aptReviewedTerrainGrade(id: string) {
  return aptCatalogTerrainGrade(reviewedTerrain[id], copernicusSource);
}

export async function fetchAptMapTerrain(id: string): Promise<AptLocationGrade | undefined> {
  if (!/^(?:catalog-[a-f0-9]{24}|A\d{8})$/.test(id)) return undefined;
  const reviewed = aptReviewedTerrainGrade(id);
  if (reviewed) return reviewed;
  const [legacy, additions] = await Promise.allSettled([
    surveyAsset('seoul-survey-v1.json'),
    surveyAsset('seoul-survey-dec09-supplement.json'),
  ]);
  return (legacy.status === 'fulfilled' ? aptCatalogTerrainGrade(legacy.value[id]) : undefined)
    ?? (additions.status === 'fulfilled' ? aptCatalogTerrainGrade(additions.value[id]) : undefined);
}

export function useSupplementalAptTerrain(existing: AptLocationGrade, supplemental?: AptLocationGrade): AptLocationGrade {
  return supplemental && existing.grade === null && existing.score == null ? supplemental : existing;
}
