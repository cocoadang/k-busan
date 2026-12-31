import data from './central/access/rows.json';
import schoolData from './central/access/schools.json';
import stopData from './central/access/stops.odbl.json';
import sources from './central/access/sources.json';
import east from './central/30110.json';
import sejong from './central/36110.json';
import type { AptLocationGrade } from './aptLocationScores';

export type AptBuildingSchoolNotice = {
  schoolYear: number; source: string; publishedOn?: string;
  byBuilding: { schoolId: string; schoolName: string; buildingNumbers: number[]; zoneId: string; scope: string }[];
  oneWayChoice?: { schoolId: string; schoolName: string; eligibleFrom: string[]; condition: string; defaultAssignment: false };
};

// Use the same official notices for direct lookups and directory projections.
const noticeRows = {...east,...sejong} as unknown as Record<string, {schoolByBuilding?: AptBuildingSchoolNotice}>;

const schoolMethods = {
  'center-point':'단지와 학교 대표점 간',
  'center-boundary':'단지 대표점에서 학교 경계까지',
  'school-point':'주거지 외곽에서 학교 대표점까지',
  boundary:'주거지 외곽에서 학교 경계까지',
  gate:'단지 출입구에서 교문까지',
  walk:'단지와 학교 사이',
} as const;
type Option = [id:string, metres:number, method:keyof typeof schoolMethods, start?:number, end?:number, quality?:number];
type Transport = [stop:string, metres:number, method:'center'|'boundary'|'walk', node?:number, quality?:number];
type RecordRow = [zones:string[], candidates:Option[], transit:Transport, residential:string|null];
type Point = [number,number];

export const regionalAccessRows = data as unknown as Readonly<Record<string,RecordRow>>;
const schools = schoolData as unknown as Record<string,[string,Point,string|null]>;
const stops = stopData as unknown as Record<string,[string,Point,string]>;
const split = new Set<string>(sources.split);
const credit = ' © OpenStreetMap contributors';
const format = (m:number) => m.toLocaleString('ko-KR',{maximumFractionDigits:m<1?3:m<10?1:0})+'m';

// These are measured approaches only. Neither a residential reference nor a projected
// point is sufficient evidence of a shared school boundary or of zero road crossings.
export function regionalAccess(id:string, city:string, year=new Date(Date.now()+32400000).getUTCFullYear(),
  notice=noticeRows[id]?.schoolByBuilding) {
  const [zones, options, [stop,distance,basis], site] = regionalAccessRows[id];
  const [station,,owner] = stops[stop];
  const [schoolId,metres,method] = options[0];
  const [school,,campus] = schools[schoolId];
  const walk = method==='walk';
  const point = method==='center-point' || method==='school-point';
  if (owner!==city || !zones.length || !station || !school || (!point && !campus)
      || ![distance,metres].every(m=>Number.isFinite(m)&&m>0)
      || (!site && (basis!=='center' || !method.startsWith('center-')))) {
    throw Error('APT_REGIONAL_ACCESS_MISMATCH '+id);
  }
  const schoolGrade:AptLocationGrade = {
    grade:1, schoolDistanceMetres:metres,schoolMeasurement:method,
    distanceBasis: walk?'walk':point?'center':'boundary',
    schoolDistanceReference:notice ? undefined : options.length>1?'nearest-in-zone-options':undefined,
    // Keep the measured school for distance scoring. A transfer option is
    // never a default assignment, even after the reviewed school year expires.
    schoolAssignment:notice ? (year===notice.schoolYear ? {
      kind:'confirmed', schools:notice.byBuilding.map(row=>row.schoolName),
      title:notice.schoolYear+'학년도 주거동별 통학구역', asOf:notice.publishedOn??sources.asOf, source:notice.source,
    } : undefined) : {
      kind:split.has(id)||options.length===1?'current_zone':'joint',
      schools:options.map(([key])=>schools[key][0]),
      title:split.has(id)?'주거동별 통학구역':options.length>1?'공동통학구역':'통학구역',
      asOf:sources.asOf,source:sources.source,
    },
    label:school+' · '+(walk?'보행망 ':'직선거리 ')+format(metres),
    source:campus?'https://www.openstreetmap.org/'+campus:sources.source,
    summary:schoolMethods[method]+(walk?' 보행망 거리입니다.':' 직선거리입니다.')+
      (notice ? ' 거리 비교용 학교입니다. 배정은 동별 통학구역에 따릅니다.' : ' 통학구역 내 대표 학교이며 실제 동별 배정과 다를 수 있습니다.')+(campus||site?credit:''),
  };
  const travel = basis==='walk'?'보행망 ':'직선거리 ';
  const label = (city==='세종'?'BRT · ':city==='포항'?'버스 · ':'')+station+' · '+travel+format(distance);
  const destination = city==='세종'?'BRT 정류장':city==='포항'?'시내버스 정류장':'철도역 출입구';
  const origin = basis==='center'?'단지 대표점':basis==='boundary'?'주거지 외곽':'단지 보행 연결점';
  const summary = origin+'에서 '+destination+'까지의 '+(basis==='walk'?'보행망 거리':'직선거리')+'입니다.'+credit;
  return {schoolGrade,stop,station,transit:{grade:1,distanceBasis:basis,stationDistanceMetres:distance,label,summary}};
}
