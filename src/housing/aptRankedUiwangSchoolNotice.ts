import { createHash } from 'node:crypto';
import { gradeAptSchoolExterior } from './aptRankedSeongnamSchool';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';
import evidence from './aptRankedUiwangSchoolNotice.20261221.odbl.json';

type Site={id:string; name:string; address:string; coordinates:readonly number[]; outline:unknown; outlineSource?:string};
const records=evidence.records as Readonly<Partial<Record<string, (typeof evidence.records)[keyof typeof evidence.records]>>>;

export function aptRankedUiwangSchoolNotice(existing:AptLocationGrade, site:Site, override:AptSchoolEnrollmentNotice|undefined, asOf:Date):AptLocationGrade {
  if (override || existing.source || existing.distanceBasis || existing.crossings !== undefined || readAptLocationScore(existing)!==null ||
      !(asOf.getTime()>=Date.parse('2026-12-01T00:00:00+09:00') && asOf.getTime()<Date.parse('2028-03-01T00:00:00+09:00')) ||
      site.outlineSource!=='osm' || !Array.isArray(site.outline) || !site.outline.length || !Object.hasOwn(records,site.id)) return existing;
  const row=records[site.id];
  if (!row || site.name!==row.name || site.address!==row.address || row.coordinates.length!==2 ||
      row.coordinates.some((x,i)=>x!==site.coordinates[i]) ||
      createHash('sha256').update(JSON.stringify(site.outline)).digest('hex')!==row.outlineHash) return existing;
  // The written notice controls the whole compound's assignment. Matching edges
  // prove distance only and do not establish a crossing-free school walk.
  return gradeAptSchoolExterior(row.schoolName,row.metres,row.campusWay,row.campusVersion);
}
