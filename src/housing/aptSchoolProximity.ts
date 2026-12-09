import geometry from './aptSchoolProximity.20261209.json';
import roadGeometry from './aptSchoolRoadEvidence.20261209.json';
import nearEightGeometry from './aptSchoolNearEightEvidence.20261209.json';
import type { AptLocationGrade } from './aptLocationScores';

type Evidence = [name: string, metres: number, campus: string, kind: 'touch' | 'near-five' | 'near'];
const measured = geometry as unknown as Readonly<Partial<Record<string, Evidence>>>;

type RoadEvidence = { campus: string; metres: number; road: string; streetView: string; aerial: string };
const roads: Readonly<Partial<Record<string, RoadEvidence>>> = roadGeometry;
type NearEightEvidence = { name:string; metres:number; campus:string; assigned:boolean; aerial:string; footway?:string; naver?:string; mappedRoad?:boolean };
const nearEight: Readonly<Partial<Record<string, NearEightEvidence>>> = nearEightGeometry;

export function reviewedAptNearEightGrade(id:string): AptLocationGrade | undefined {
  const entry = Object.hasOwn(nearEight,id) ? nearEight[id] : undefined;
  if (!entry || !entry.name || !Number.isFinite(entry.metres) || entry.metres<=5 || entry.metres>8 ||
      !/^(?:way|relation)\/\d+$/.test(entry.campus) ||
      !(entry.aerial.startsWith('https://server.arcgisonline.com/') ||
        (entry.naver && entry.aerial.startsWith('https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/')))) return;
  const { footway, naver } = entry;
  if (naver && (footway || naver !== 'https://navermaps.github.io/maps.js.ncp/docs/tutorial-1-Layers.html')) return;
  if (footway && !/^https:\/\/www\.openstreetmap\.org\/way\/\d+$/.test(footway)) return;
  const existing = Object.hasOwn(measured,id) ? measured[id] : undefined;
  if (existing && (existing[3]!=='near' || existing[1]!==entry.metres || existing[2]!==entry.campus)) return;
  if (Object.hasOwn(roads,id)) return;
  return {
    grade:5,score:10,distanceBasis:'boundary',schoolProximity:'near-eight-reviewed',
    label:entry.name + ' · 초품아 · 경계 직선거리 ' + entry.metres.toLocaleString('ko-KR',{maximumFractionDigits:2}) + 'm · ' + (naver ? '네이버 거리뷰 표시 없음 · 우선 반영' : footway ? '차도 미확인 · 우선 반영' : '항공사진 기준'),
    source:naver ?? footway ?? entry.aerial,
    summary:(naver
      ? '단지와 학교 사이에 네이버 거리뷰 촬영 표시가 없습니다. 차도가 없다는 뜻은 아니며, 요청에 따라 10점으로 표시합니다.' +
        (entry.mappedRoad ? ' 지도상 차도 표기는 있으나 현장 확인은 되지 않았습니다.' : '')
      : footway
      ? '지도상 보행로가 표시됩니다. 차도 유무가 확인되지 않아 요청에 따라 우선 10점으로 표시합니다. © OpenStreetMap contributors'
      : '항공사진상 두 경계 사이에 차도가 보이지 않습니다.') +
      ' 실제 교문과 통학로는 확인하지 않았습니다.' +
      (entry.assigned ? '' : ' 이 학교의 배정 여부는 미확인입니다.'),
  };
}

export function schoolProximityGrade(evidence: Evidence | undefined, road?: RoadEvidence): AptLocationGrade | undefined {
  if (!evidence) return;
  const [name, metres, campus, kind] = evidence;
  if (!name || !/^(?:way|relation)\/\d+$/.test(campus) || !Number.isFinite(metres)) return;
  const touching = kind === 'touch' && metres === 0;
  const close = kind === 'near-five' && metres > 0 && metres <= 5;
  if (!touching && !close && !(kind === 'near' && metres > 5 && metres < 10)) return;
  const confirmedRoad = close && road?.campus === campus && road.metres === metres ? road : undefined;
  const distance = metres.toLocaleString('ko-KR',{maximumFractionDigits:2});
  return {
    grade: 5,
    score: touching || (close && !confirmedRoad) ? 10 : 9,
    distanceBasis: touching ? 'boundary-touch' : 'boundary',
    schoolProximity: confirmedRoad ? 'near-five-road' : kind,
    label: `${name} · ${touching ? '단지 경계와 맞닿음' : '경계 직선거리 ' + (metres < 0.01 ? '0.01m 미만' : Number(distance) >= 10 ? '10m 미만' : distance + 'm')}${confirmedRoad ? ' · 차도 확인' : ''} · © OpenStreetMap contributors`,
    source: confirmedRoad?.streetView ?? 'https://www.openstreetmap.org/' + campus,
    summary: touching ? '한 곳 이상의 초등학교 경계와 맞닿습니다. 배정 학교나 통학로 확인과는 별개입니다.'
      : confirmedRoad ? `단지와 학교 경계 사이의 차량 통행로(${confirmedRoad.road})를 거리뷰와 위성사진에서 확인했습니다. 실제 통학로 확인과는 별개입니다.`
      : close ? '초등학교 경계와의 직선거리가 5m 이하입니다. 학교 배정이나 통학로 확인과는 별개입니다.'
      : '배정된 초등학교 경계 기준입니다. 실제 통학로나 차도 횡단 여부와는 별개입니다.',
  };
}

export function applyAptSchoolProximity(grades: AptLocationGrade[], id: string): AptLocationGrade[] {
  const school=reviewedAptNearEightGrade(id) ?? schoolProximityGrade(Object.hasOwn(measured,id) ? measured[id] : undefined, Object.hasOwn(roads,id) ? roads[id] : undefined);
  return school ? grades.map((grade,index)=>index===5 ? school : grade) : grades;
}
