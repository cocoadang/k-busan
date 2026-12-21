import { createHash } from 'node:crypto';
import type { AptCatalogJointSchool2027 } from './aptCatalog2027SchoolNotice';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import evidence from './aptRankedSchoolDistanceFallback.20261221.json';

type Input = {
  id:string; name:string; address:string; coordinates:readonly number[]; outline?:unknown; outlineSource?:string;
};
type Candidate = {id:string; name:string; metres:number; source:string};
type Evidence = {
  name:string; address:string; coordinates:readonly number[]; outlineSource:string|null; outlineHash:string;
  mode:'nearest-in-zone-options'|'assumed-complex-outline'|'nearby-school'|'touching-geometry';
  candidateBasis:'school-point'|'school-outline'|'center-to-school-point';
  options:readonly Candidate[]; verifiedSchoolId?:string; assignmentPlanned?:true; assignmentSource?:string; reviewBy:string;
};
const records=evidence.rows as unknown as Readonly<Partial<Record<string,Evidence>>>;

export function aptRankedSchoolDistanceFallback(existing:AptLocationGrade, site:Input, formal:AptSchoolEnrollmentNotice|undefined, joint:AptCatalogJointSchool2027|undefined, today:Date):AptLocationGrade {
  if (existing.source || existing.distanceBasis || existing.crossings !== undefined ||
      readAptLocationScore(existing)!==null || !Object.hasOwn(records,site.id)) return existing;
  const row=records[site.id];
  if (!row || !Number.isFinite(today.getTime()) || today.getTime()<Date.parse('2026-12-21T22:56:10+09:00') ||
      !(today.getTime()<Date.parse(row.reviewBy)) || site.name!==row.name || site.address!==row.address ||
      (site.outlineSource??null)!==row.outlineSource || site.coordinates.length!==2 ||
      row.coordinates.length!==2 || site.coordinates.some((point,i)=>point!==row.coordinates[i]) ||
      createHash('sha256').update(JSON.stringify(site.outline??null)).digest('hex')!==row.outlineHash ||
      (formal && (formal.coverage==='split-zone' || formal.school.id!==row.verifiedSchoolId))) return existing;
  if (joint && (site.id!=='catalog-5b693594d444e85b51194bf1' || row.candidateBasis!=='school-outline' ||
      joint.options.length!==row.options.length || joint.options.some(a=>!row.options.some(b=>a.id===b.id && a.metres===b.metres && a.source===b.source)))) return existing;
  if (row.candidateBasis==='center-to-school-point'
    ? (site.id!=='A14207202' && site.id!=='A13402002') || Boolean(site.outlineSource)
    : !row.outlineSource) return existing;
  if (!row.options.length || new Set(row.options.map(c=>c.id)).size!==row.options.length ||
      row.options.some(c=>!/^B[0-9]{9}$/.test(c.id)||!c.name||!Number.isFinite(c.metres)||c.metres<0||!c.source.startsWith('https://'))) return existing;
  const sorted=[...row.options].sort((a,b)=>a.metres-b.metres || a.id.localeCompare(b.id));
  // A formally assigned school always supersedes a geographically closer candidate.
  const formalSchoolId=formal?.coverage==='split-zone' ? undefined : formal?.school.id;
  const selected=formalSchoolId ? sorted.find(c=>c.id===formalSchoolId) : sorted[0];
  if (!selected || (row.mode==='touching-geometry' && (row.candidateBasis!=='school-outline' || selected.metres!==0))) return existing;
  const name=selected.name;
  const method=row.mode==='nearby-school' ? '인근 학교' : row.mode==='nearest-in-zone-options' ? '통학구역 후보'
    : row.candidateBasis==='center-to-school-point' ? '단지 기준점' : row.mode==='assumed-complex-outline' ? (row.assignmentPlanned?'입주 공고상 예정':'기존 외곽선 기준') : '';
  const description=row.assignmentPlanned?'입주자모집공고상 배정 예정입니다. 기존 단지 외곽선을 기준으로 계산한 직선거리입니다.':row.mode==='nearby-school'
    ? '가장 가까운 학교를 쓴 비교용 값이며 교육지원청 배정을 확인한 것이 아닙니다.'
    : row.mode==='nearest-in-zone-options'
      ? '공개 통학구역 도형으로 찾은 후보 중 대표 거리입니다. 실제 동별 배정은 다를 수 있습니다.'
      : row.mode==='touching-geometry'
        ? '지도상 경계가 닿거나 겹쳐 직선거리 최솟값이 0m입니다. 통학로와 차도 횡단 여부는 확인되지 않았습니다.'
        : row.candidateBasis==='center-to-school-point'
          ? '단지 전체 외곽선을 확보하지 못해 단지 대표 좌표를 사용했습니다.'
          : '현재 지도 도형을 단지 전체 외곽선으로 가정한 직선거리이며 실제 통학로가 아닙니다.';
  const grade:AptLocationGrade={grade:row.mode==='touching-geometry'?5:1, distanceBasis:row.mode==='touching-geometry'?'boundary-touch':row.candidateBasis==='school-outline'?'boundary':'center',
    schoolDistanceMetres:selected.metres, source:selected.source, summary:description, schoolDistanceReference:row.mode,
    label:name+(method?' · '+method:'')+' · 직선거리 '+Math.round(selected.metres).toLocaleString('ko-KR')+'m'};
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},grade],0,null)[5];
}
