import { createHash } from 'node:crypto';
import { readAptLocationScore, scoreAptLocation, scoreAptStationDistance, type AptLocationGrade } from './aptLocationScores';
import { gradeAptSchoolExterior } from './aptRankedSeongnamSchool';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

type Site = { address: string; outline?: unknown; outlineSource?: string };
type Center = {
  address: string;
  outlineSource: 'osm' | 'vworld' | 'seoul_kras';
  outlineHash: string;
  metres: number;
  source: string;
};
export type StationCenter = Center & {
  station: string;
  exit?: { ref: string; node: number; version: number; officialReference: string };
  walk?: { label: string; routeReference: string };
};
export type SchoolCenter = Center & {campus?: {way:number; version:number}} & ({
  assignmentYear: 2027;
  noticeUrl: string;
  schoolId: string;
  buildings?: readonly number[];
} | {
  assignmentYear: 2026;
  schoolId: string;
  schoolName: string;
});

function applies(existing: AptLocationGrade, site: Site, evidence: Center | undefined): evidence is Center {
  return !!evidence && !existing.source && !existing.distanceBasis && existing.crossings === undefined
    && readAptLocationScore(existing) === null
    && (evidence.outlineSource === 'osm' || evidence.outlineSource === 'vworld' || evidence.outlineSource === 'seoul_kras')
    && site.outlineSource === evidence.outlineSource && site.address === evidence.address
    && Array.isArray(site.outline) && site.outline.length > 0
    && Number.isFinite(evidence.metres) && evidence.metres >= 0
    && createHash('sha256').update(JSON.stringify(site.outline)).digest('hex') === evidence.outlineHash;
}

function label(name: string, metres: number) {
  return name + ' · 직선거리 ' + Math.round(metres).toLocaleString('ko-KR') + 'm';
}

export function aptRankedStationCenter(existing: AptLocationGrade, site: Site, evidence: StationCenter | undefined) {
  if (!evidence || !applies(existing, site, evidence)) return existing;
  if (evidence.walk) {
    if (!/^https:\/\/map\.kakao\.com\/\?map_type=TYPE_MAP&target=walk&rt=[\d%,]+&/.test(evidence.walk.routeReference)) return existing;
    return {
      grade:1, score:scoreAptStationDistance(evidence.metres), distanceBasis:'walk',
      label:evidence.walk.label+' · 보행망 '+Math.round(evidence.metres).toLocaleString('ko-KR')+'m',
      source:evidence.walk.routeReference,stationDistanceMetres:evidence.metres,
    } satisfies AptLocationGrade;
  }
  if (evidence.exit) {
    const {ref,node,version,officialReference} = evidence.exit;
    if (!/^[0-9]{1,2}(?:[-–][0-9])?$/.test(ref) || !Number.isSafeInteger(node) || node <= 0 || !Number.isSafeInteger(version) || version <= 0 || !officialReference.startsWith('https://')) return existing;
    return {
      grade:1, score:scoreAptStationDistance(evidence.metres), distanceBasis:'boundary',
      label:label(evidence.station+' '+ref+'번 출입구',evidence.metres)+' · © OpenStreetMap contributors',
      source:'https://www.openstreetmap.org/node/'+node+'/history/'+version,stationDistanceMetres:evidence.metres, stationOfficialReference:officialReference,
    } satisfies AptLocationGrade;
  }
  return {
    grade:1, score:scoreAptStationDistance(evidence.metres), distanceBasis:'center',
    label:label(evidence.station,evidence.metres), source:evidence.source, stationDistanceMetres:evidence.metres,
  } satisfies AptLocationGrade;
}

export function aptRankedSchoolCenter(existing: AptLocationGrade, site: Site,
  notice: AptSchoolEnrollmentNotice | undefined, evidence: SchoolCenter | undefined, asOf: Date) {
  if (!evidence || !applies(existing, site, evidence)) return existing;
  let schoolName: string;
  if (evidence.assignmentYear === 2026) {
    // This frozen full-compound 2026 zone match never supersedes a scoped
    // 2027 notice, and must not roll over into the next school year.
    if (notice || !(asOf.getTime() >= Date.parse('2026-10-01T00:00:00+09:00')
      && asOf.getTime() < Date.parse('2027-03-01T00:00:00+09:00'))) return existing;
    schoolName = evidence.schoolName;
  } else {
    if (!notice || notice.coverage === 'split-zone' || notice.academicYear !== 2027
      || notice.noticeUrl !== evidence.noticeUrl || notice.school.id !== evidence.schoolId) return existing;
    if (evidence.buildings
      ? notice.coverage !== 'residential-buildings' || notice.buildings.length !== evidence.buildings.length
        || evidence.buildings.some((building, i) => building !== notice.buildings[i])
      : notice.coverage !== 'whole-verified-compound') return existing;
    schoolName = notice.school.name;
  }
  if (evidence.campus) {
    if (!Number.isSafeInteger(evidence.campus.way) || evidence.campus.way <= 0
      || !Number.isSafeInteger(evidence.campus.version) || evidence.campus.version <= 0) return existing;
    return gradeAptSchoolExterior(schoolName, evidence.metres, evidence.campus.way, evidence.campus.version);
  }
  const grade: AptLocationGrade = {
    grade:1, distanceBasis:'center', schoolDistanceMetres:evidence.metres,
    label:label(schoolName,evidence.metres), source:evidence.source,
  };
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},grade],0,null)[5];
}
