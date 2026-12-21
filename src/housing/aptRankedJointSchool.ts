import { createHash } from 'node:crypto';
import type { AptCatalogJointSchool2027 } from './aptCatalog2027SchoolNotice';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import { gradeAptSchoolExterior } from './aptRankedSeongnamSchool';
import confirmedNotices from './aptRankedJointSchoolConfirmed.20261221.odbl.json';

type Site = {id:string; address:string; homes:number; coordinates:readonly number[]; outline:unknown; outlineSource?:string};
type SchoolOption = {id:string; name:string; metres:number; source:string};
export type JointSchoolPoints = {
  address:string; coordinates:readonly number[]; outlineSource:'osm'|'vworld'|'seoul_kras'; outlineHash:string;
  zoneIds:readonly string[]; options:readonly SchoolOption[];
};

const points2026Source = 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2967&atchFileId=FILE_000000100002997&fileSn=0';
const winner = (items:readonly SchoolOption[]) => {
  if (items.length < 2 || new Set(items.map(item=>item.id)).size !== items.length
    || items.some(item=>!/^B[0-9]{9}$/.test(item.id) || !item.name || !Number.isFinite(item.metres) || item.metres<0)) return undefined;
  const [first,second] = [...items].sort((a,b)=>a.metres-b.metres);
  return first.metres===second.metres ? undefined : first;
};
function matchesOutline(site:Site, source:string, hash:string) {
  return site.outlineSource===source && Array.isArray(site.outline) && site.outline.length>0
    && createHash('sha256').update(JSON.stringify(site.outline)).digest('hex')===hash;
}

export function aptRankedJointSchool(
  existing:AptLocationGrade, site:Site, newerSingle:AptSchoolEnrollmentNotice|undefined,
  joint:AptCatalogJointSchool2027|undefined, points:JointSchoolPoints|undefined, asOf:Date,
):AptLocationGrade {
  if (existing.source || existing.distanceBasis || existing.crossings !== undefined ||
      readAptLocationScore(existing)!==null || newerSingle) return existing;
  if (joint) {
    // This existing official two-school notice was matched to a whole compound
    // whose reviewed geometry was used for both of the comparable measurements.
    // A partial cadastral boundary (e.g., Taejeon) does not pass this guard.
    if (site.id!=='catalog-c0c6b388a518471fe27a71d3' || site.homes!==584 ||
        site.address!=='경기도 용인시 수지구 상현로 142 (상현동)' ||
        !matchesOutline(site,'vworld','821d56a4ed5a4a02a3c63257b43ff76c7b898b3f409d7b1e85f2643996efbbd3') ||
        joint.academicYear!==2027 || joint.apartmentSource!=='vworld' || joint.distanceBasis!=='mapped-boundaries' ||
        joint.noticeUrl!=='https://www.goeyi.kr/goeyi/na/ntt/selectNttInfo.do?bbsId=12212&mi=20156&nttSn=1586334') return existing;
    const option=winner(joint.options);
    const ref=option?.source.match(/^https:\/\/www\.openstreetmap\.org\/way\/([1-9]\d*)\/history\/([1-9]\d*)$/);
    if (!option || option.id!==joint.representativeByDistanceId || !ref) return existing;
    return gradeAptSchoolExterior(option.name,option.metres,Number(ref[1]),Number(ref[2]));
  }
  const vetted=confirmedNotices.records as Readonly<Partial<Record<string, {
    address:string; homes:number; coordinates:readonly number[]; outlineSource:string; outlineHash:string;
    source:string; priorSource:string; scope:string;
    options:readonly (SchoolOption & {campusWay?:number; campusVersion?:number; buildings?:readonly number[]})[];
  }>>>;
  const row=Object.hasOwn(vetted,site.id) ? vetted[site.id] : undefined;
  if (row && site.address===row.address && row.homes===site.homes &&
      row.coordinates.length===2 && row.coordinates.every((x,i)=>x===site.coordinates[i]) &&
      matchesOutline(site,row.outlineSource,row.outlineHash) &&
      asOf.getTime()>=Date.parse('2026-12-01T00:00:00+09:00') &&
      asOf.getTime()<Date.parse('2028-03-01T00:00:00+09:00')) {
    const option=winner(row.options) as (typeof row.options)[number]|undefined;
    if (!option) return existing;
    if (row.scope==='whole-compound-joint' && option.campusWay && option.campusVersion)
      return gradeAptSchoolExterior(option.name,option.metres,option.campusWay,option.campusVersion);
    if (row.scope==='separate-building-assignments' &&
        row.options.every(x=>x.buildings?.length && x.source===row.source)) {
      const grade:AptLocationGrade={grade:1,distanceBasis:'center',schoolDistanceMetres:option.metres,
        label:option.name+' · 직선거리 '+Math.round(option.metres).toLocaleString('ko-KR')+'m',
        source:asOf.getTime()>=Date.parse('2027-03-01T00:00:00+09:00') ? row.source : row.priorSource};
      return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},grade],0,null)[5];
    }
    return existing;
  }
  if (!points || site.address!==points.address || points.coordinates.length!==2
    || points.coordinates.some((x,i)=>x!==site.coordinates[i]) || !matchesOutline(site,points.outlineSource,points.outlineHash)
    || !points.zoneIds.length || asOf.getTime()<Date.parse('2026-10-01T00:00:00+09:00')
    || !(asOf.getTime()<Date.parse('2027-03-01T00:00:00+09:00'))
    || points.options.some(x=>x.source!==points2026Source)) return existing;
  const option=winner(points.options);
  if (!option) return existing;
  const grade:AptLocationGrade={grade:1,distanceBasis:'center',schoolDistanceMetres:option.metres,
    label:option.name+' · 직선거리 '+Math.round(option.metres).toLocaleString('ko-KR')+'m',source:option.source};
  return scoreAptLocation([{grade:null},{grade:null},{grade:null},{grade:null},{grade:null},grade],0,null)[5];
}
