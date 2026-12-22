import pinReview from './aptCatalogPinReview.20261222.json';
import evidence from './aptCatalogSchoolCoverage.20261222.odbl.json';
import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

const measurement = {
  gate: '단지와 학교 출입구 사이',
  boundary: '단지와 학교 경계 사이',
  'center-boundary': '단지 기준점에서 학교 경계까지',
  'school-point': '단지 경계에서 학교 기준점까지',
  'center-point': '단지와 학교 기준점 사이',
};
type Candidate = [
  id:string, name:string, metres:number, method:keyof typeof measurement,
  campus:string|null, homeGate?:number, schoolGate?:number,
];
type Row = [zones:string[], candidates:Candidate[]];
const records = evidence.rows as unknown as Readonly<Partial<Record<string,Row>>>;
const pins = pinReview.records as Partial<Record<string, typeof pinReview.records[keyof typeof pinReview.records]>>;
const schoolDirectory = 'https://www.data.go.kr/data/15021148/standard.do';

/** Last resort for unscored catalogue entries. Preserve confirmed assignments and routes first. */
export function reviewedCatalogSchoolGrade(id: string): AptLocationGrade | undefined {
  const row = Object.hasOwn(records,id) ? records[id] : undefined;
  if (!row || !row[1].length) return;
  // The generator sorts all open schools in the applicable zones by measured distance.
  const [zones, options] = row;
  const [schoolId, name, metres, method, campus] = options[0];
  const parcel = campus && /^kras\/11\d{17}$/.test(campus);
  if (!/^B\d{9}$/.test(schoolId) || !name || !Number.isFinite(metres) || metres < 0 ||
      !Object.hasOwn(measurement,method) || (campus && !parcel && !/^(way|relation)\/\d+$/.test(campus))) return;
  const pin = Object.hasOwn(pins, id) ? pins[id] : undefined;
  const addressPoint = method === 'center-point' && pin?.schoolId === schoolId && pin.school === name ? pin : undefined;
  const assumed = !zones.length;
  const label = assumed ? name + ' (인근 학교 추정)' : name;
  const assignment = assumed ? '통학구역을 확인하지 못해 가까운 국공립 초등학교를 사용했습니다. 배정은 미확인입니다.'
    : options.length > 1 ? '통학구역 내 후보 중 거리가 가장 짧은 학교입니다. 실제 동별 배정은 다를 수 있습니다.'
    : '단지 기준점이 속한 통학구역에서 확인한 학교입니다.';
  const reference = assumed ? 'nearby-school' : options.length > 1 ? 'nearest-in-zone-options' : undefined;
  const attribution = parcel ? ' 서울시 부동산정보 통합 열람의 학교 필지 경계를 사용했습니다.'
    : campus ? ' © OpenStreetMap contributors' : '';
  const summary = addressPoint
    ? '배정 학교 자료와 단지 주소를 대조했습니다. 학교 도로명주소 기준점까지의 직선거리이며 실제 통학 경로와 다를 수 있습니다.'
    : assignment + ' ' + measurement[method] + '의 직선거리입니다. 실제 통학로와 차도 횡단은 확인 전입니다.' + attribution;
  // Only two actual outlines can qualify for boundary proximity points.
  const proximity = method === 'boundary' && campus && metres < 10
    ? metres === 0 ? 'touch' : metres <= 5 ? 'near-five' : 'near' : undefined;
  const distance = metres.toLocaleString('ko-KR',{maximumFractionDigits:proximity ? 3 : 0});
  const grade: AptLocationGrade = {
    grade:proximity ? 5 : 1, summary, schoolDistanceMetres:metres, schoolProximity:proximity,
    schoolDistanceReference:reference ?? (proximity === 'touch' ? 'touching-geometry' : undefined),
    distanceBasis:proximity === 'touch' ? 'boundary-touch' : campus ? 'boundary' : 'center',
    source:addressPoint?.assignmentSource ?? (parcel ? evidence.sources.kras : campus ? 'https://www.openstreetmap.org/' + campus : schoolDirectory),
    label:label + ' · ' + (addressPoint ? '단지와 학교 주소 기준점 사이' : measurement[method]) + ' 직선거리 ' + distance + 'm',
  };
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},grade],0,null)[5];
}
