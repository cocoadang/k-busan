import { createHash } from 'node:crypto';
import { goyang2027SchoolEvidence, suwon2027SchoolEvidence, yongin2027SchoolEvidence } from './aptCatalog2027SchoolNotice';
import { hwaseong2027SchoolNoticeUrl } from './aptCatalogHwaseong2027SchoolNotice';
import { seongnam2027SchoolNoticeUrl } from './aptCatalogSeongnam2027SchoolNotice';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';
import { gradeAptSchoolExterior } from './aptRankedSeongnamSchool';
import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

type RecordEvidence = readonly [
  noticeUrl: string, school: string, metres: number, campusWay: number, version: number,
  outlineHash: string, outlineSource: 'osm' | 'vworld', allResidentialBuildings?: readonly number[],
];
const geometry: Readonly<Partial<Record<string, RecordEvidence>>> = {
  'catalog-53dad14d0562a4f68b302333': [suwon2027SchoolEvidence.noticeUrl,'B000003688',228.628,551383873,4,'848c3cb0f557170fd2e8b1dd64c692752bc602d8039c8de3a8525199e2ceb122','vworld',[101,102,103,104,105,106,107,108,109,110]],
  'catalog-90b4e8c79f021b82f94d0020': [suwon2027SchoolEvidence.noticeUrl,'B000027583',28.862,1235963097,3,'87ed6bcedb717a05354789d38ae055b531c0547835d06600438309b795dcac64','vworld',[301,302,303,304,305,306,307,308,309]],
  'catalog-88d27fbbb2b56884d16496bb': [yongin2027SchoolEvidence.noticeUrl,'B000003985',71.278,366614315,3,'3151833ae7290396a7ba8f21fb69c1965b144918534bd903b820cecfef7a9ba4','vworld'],
  'catalog-be6c807b8e8b78441baccc9b': [yongin2027SchoolEvidence.noticeUrl,'B000003998',12.117,1206335962,2,'f4ba8dee22e48760ab71e9c3a31467f4ee607d70b92eeec85724d8da3376d2ee','vworld'],
  'catalog-c7544eac20fb20c346187d09': [seongnam2027SchoolNoticeUrl,'B000003743',673.481,154830158,6,'9c57221f914165e374d31b6724b1e68691accb52f6c0db1ad433573a7e0aab99','vworld'],
  'A41183811': [goyang2027SchoolEvidence.noticeUrl,'B000004507',229.727,468709061,7,'9285621d7f99cf6084ef3db724d399561d29974387248da56e84f8fb543debfa','osm'],
  'A41183807': [goyang2027SchoolEvidence.noticeUrl,'B000004507',0,468709061,7,'bc272c5e8308ce5052723770736309ef485884e6a9dae81e65763bcfef34850f','osm'],
  'catalog-f7b5c9ec64a3b81a954c0996': [seongnam2027SchoolNoticeUrl,'B000003738',0,469094547,2,'887dc2a2f9827179c7bcb38ffaa4c66b71615f34fb46e598e301d5f495fe9371','osm'],
  'catalog-ccc3bad252e374e230e41690': [hwaseong2027SchoolNoticeUrl,'B000004167',29.955,588992087,7,'93e75ded664e792e919323c32496b9f6d1e55a2f457825c024ce60be847c96f4','vworld',[441,442,443,444,445,446,447,448,449,450,451,452,453,454]],
  'catalog-18c3847a0058ca3b2d195f93': [hwaseong2027SchoolNoticeUrl,'B000004169',1.632,469455262,1,'1e06f44a85c0b5ea2a538f6241e669e22db90c698bcc3e4d8a7ada64cacb974e','vworld'],
  'catalog-a77e9bb1aa1177f369a66bde': [hwaseong2027SchoolNoticeUrl,'B000004171',6.367,455258967,2,'dfcaae1900197574b3c5516bfe71c34a3d52c86360285b24ec1a6e02bc7cd9c0','vworld'],
};

/** Least distance between validated exterior rings, not an observed walk. A
 * coincident exterior does not establish the absence of a road or a usable gate. */
export function aptRankedOfficialSchoolExterior(existing: AptLocationGrade, id: string,
  notice: AptSchoolEnrollmentNotice | undefined, outline: unknown, source: string | undefined): AptLocationGrade {
  if (existing.source || existing.distanceBasis || existing.crossings !== undefined || readAptLocationScore(existing) !== null
    || !notice || notice.academicYear !== 2027 || notice.coverage === 'split-zone'
    || !Object.hasOwn(geometry, id) || !Array.isArray(outline) || !outline.length) return existing;
  const evidence = geometry[id];
  if (!evidence) return existing;
  const [noticeUrl, school, metres, way, version, hash, expectedSource, buildings] = evidence;
  if (notice.noticeUrl !== noticeUrl || notice.school.id !== school || source !== expectedSource
    || createHash('sha256').update(JSON.stringify(outline)).digest('hex') !== hash) return existing;
  if (buildings
    ? notice.coverage !== 'residential-buildings' || notice.buildings.length !== buildings.length ||
      buildings.some((building, i) => notice.buildings[i] !== building)
    : notice.coverage !== 'whole-verified-compound') return existing;
  return gradeAptSchoolExterior(notice.school.name, metres, way, version);
}
