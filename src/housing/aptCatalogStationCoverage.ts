import evidence from './aptCatalogStationCoverage.20261222.odbl.json';
import { scoreAptStationDistance, type AptLocationGrade } from './aptLocationScores';

type StationMeasurement = readonly [
  station: string, metres: number, basis: 'boundary' | 'center', lineCode: string,
  stationCode: string, complexCoordinates: number[], targetCoordinates: number[],
  node: number, version: number, exitNumber: string,
];

const records = evidence.records as unknown as Readonly<Partial<Record<string, StationMeasurement>>>;

/** Static catalogue gaps only. Existing verified walks and site reviews take precedence. */
export function reviewedCatalogStationGrade(id: string): AptLocationGrade | undefined {
  const row = Object.hasOwn(records, id) ? records[id] : undefined;
  if (!row) return undefined;
  const [station, metres, basis, line, code, , , node, version, exit] = row;
  if (!station || !line || !code || !Number.isFinite(metres) || metres < 0 ||
    (basis !== 'boundary' && basis !== 'center')) return undefined;
  if (!Number.isSafeInteger(node) || node <= 0 || !Number.isSafeInteger(version) ||
    version <= 0 || (exit && !/^\d+(?:-\d+)?$/.test(exit))) return undefined;

  const depot = line === 'L41U1' && code === 'osm-relation-13389684';
  const reference = depot ? 'https://www.ulrt.co.kr/doc/contents/information/time.php'
    : line === 'GTX-A' ? evidence.gtxSource : evidence.stationSource;
  const destination = exit ? exit + '번 출입구' : '출입구';
  const origin = basis === 'boundary' ? '단지 외곽선' : '단지 기준점';
  return {
    grade: 1 + [300, 500, 750, 1000].filter(limit => metres <= limit).length,
    score: scoreAptStationDistance(metres),
    distanceBasis: basis,
    stationDistanceMetres: metres,
    stationOfficialReference: reference,
    label: station + (depot ? ' ' : '역 ') + destination + ' · ' + origin + ' 직선거리 ' +
      Math.ceil(metres).toLocaleString('ko-KR') + 'm · © OpenStreetMap contributors',
    source: 'https://www.openstreetmap.org/node/' + node + '/history/' + version,
    summary: '확인된 역 출입구까지의 직선거리입니다. 실제 보행거리와 다를 수 있습니다.',
  };
}
