/**
 * Official enrollment evidence and separately verified geometry. Neither is
 * consumed as a walk/road-crossing or score input.
 */
export type AptSchoolEnrollmentNotice = {
  academicYear: number;
  confirmedAcademicYears: readonly number[];
  school: { id: string; name: string };
  coverage: 'residential-buildings';
  buildings: readonly number[];
  publishedOn: string;
  noticeNumber: string;
  noticeUrl: string;
  addressJoinUrl: string;
  boundaryDistance?: {
    basis: 'mapped-boundary-to-boundary';
    metres: number;
    projection: 'EPSG:5186';
    checkedOn: string;
    apartmentBoundarySource: 'gov24';
    schoolBoundarySource: string;
    schoolBoundaryVersion: number;
    schoolIdentitySource: string;
  };
};

const residenceToTong = [
  [18, 102], [19, 101, 103], [20, 104, 105], [21, 106, 107],
  [22, 108, 109, 110], [23, 111, 112], [24, 113, 114],
  [25, 115, 116, 117], [26, 118, 119, 120],
] as const;

const naesonSchoolNotice: AptSchoolEnrollmentNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2026, 2027],
  school: { id: 'B000004064', name: '내손초등학교' },
  coverage: 'residential-buildings',
  buildings: residenceToTong.flatMap(([, ...buildings]) => buildings).sort((a, b) => a - b),
  publishedOn: '2026-11-27',
  noticeNumber: '제2026-278호',
  noticeUrl: 'https://www.goegu.kr/goegu/na/ntt/selectNttInfo.do?bbsId=4306&mi=7110&nttSn=525826',
  addressJoinUrl: 'https://www.uiwang.go.kr/naeson2/UWCSCNEWS0101/6994509',
  boundaryDistance: {
    basis: 'mapped-boundary-to-boundary',
    metres: 247.186,
    projection: 'EPSG:5186',
    checkedOn: '2026-12-17',
    apartmentBoundarySource: 'gov24',
    schoolBoundarySource: 'https://www.openstreetmap.org/way/379073017',
    schoolBoundaryVersion: 6,
    schoolIdentitySource: 'https://www.data.go.kr/data/15021148/standard.do',
  },
};

type ComplexIdentity = { id: string; lawd: string; parcel: string; homes: number };

export function aptSchoolEnrollmentNotice(
  complex: ComplexIdentity, academicYear: number, building?: number,
): AptSchoolEnrollmentNotice | undefined {
  if (academicYear !== 2027 ||
      complex.id !== 'A10020620' || complex.lawd !== '41430' ||
      complex.parcel !== '683-0' || complex.homes !== 2633 ||
      (building !== undefined && !naesonSchoolNotice.buildings.includes(building))) return undefined;
  return structuredClone(naesonSchoolNotice);
}
