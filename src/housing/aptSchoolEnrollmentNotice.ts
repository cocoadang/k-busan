/**
 * Official enrollment evidence and separately verified geometry. Neither is a
 * verified walk or road-crossing record; geometry may support the fallback score.
 */
type NoticeProvenance = {
  academicYear: number;
  confirmedAcademicYears: readonly number[];
  publishedOn: string;
  noticeNumber: string;
  noticeUrl: string;
  addressJoinUrl: string;
};
type School = { id: string; name: string };
type AssignedSchoolNotice = NoticeProvenance & {
  school: School;
  boundaryDistance?: {
    basis: 'mapped-boundary-to-boundary';
    metres: number;
    projection: 'EPSG:5186';
    checkedOn: string;
    apartmentBoundarySource: 'gov24' | 'osm';
    apartmentBoundaryReference?: string;
    schoolBoundarySource: string;
    schoolBoundaryVersion: number;
    schoolIdentitySource: string;
  };
} & ({ coverage: 'residential-buildings'; buildings: readonly number[] } |
     { coverage: 'whole-verified-compound'; buildings?: never });

type SplitSchoolNotice = NoticeProvenance & {
  coverage: 'split-zone';
  zones: readonly (School & { zoneId: string })[];
  zoneGeometrySource: string;
};

export type AptSchoolEnrollmentNotice = AssignedSchoolNotice | SplitSchoolNotice;

const residenceToTong = [
  [18, 102], [19, 101, 103], [20, 104, 105], [21, 106, 107],
  [22, 108, 109, 110], [23, 111, 112], [24, 113, 114],
  [25, 115, 116, 117], [26, 118, 119, 120],
] as const;

const uiwangNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2026, 2027],
  publishedOn: '2026-11-27',
  noticeNumber: '제2026-278호',
  noticeUrl: 'https://www.goegu.kr/goegu/na/ntt/selectNttInfo.do?bbsId=4306&mi=7110&nttSn=525826',
} as const;

const naesonSchoolNotice: AssignedSchoolNotice = {
  ...uiwangNotice,
  school: { id: 'B000004064', name: '내손초등학교' },
  coverage: 'residential-buildings',
  buildings: residenceToTong.flatMap(([, ...buildings]) => buildings).sort((a, b) => a - b),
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

const firsbielSchoolNotice: AssignedSchoolNotice = {
  ...uiwangNotice,
  school: { id: 'B000004064', name: '내손초등학교' },
  coverage: 'whole-verified-compound',
  addressJoinUrl: 'https://www.uiwang.go.kr/naeson2/UWCSCNEWS0101/7004425',
};

const elCentroSchoolNotice: SplitSchoolNotice = {
  ...uiwangNotice,
  coverage: 'split-zone',
  zones: [
    { id: 'B000004060', name: '포일초등학교', zoneId: 'Z000102378' },
    { id: 'B000003868', name: '인덕원초등학교', zoneId: 'Z000101979' },
  ],
  addressJoinUrl: 'https://www.goeay.kr/goeay/na/ntt/selectNttInfo.do?bbsId=5143&mi=10173&nttSn=1337367',
  zoneGeometrySource: 'https://www.data.go.kr/data/15159265/fileData.do',
};

const yangjuNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2027],
  publishedOn: '2026-11-19',
  noticeNumber: '제2026-221호',
  noticeUrl: 'https://www.goedy.kr/goedy/na/ntt/selectNttInfo.do?bbsId=10209&mi=10288&nttSn=1691041',
  addressJoinUrl: 'https://www.goedy.kr/upload/goedy/na/bbs_10209/2026/11/748129a3-d2c0-4a29-aacc-a29f6d9f8121.xlsx',
  coverage: 'residential-buildings',
} as const;

const yangjuSchoolNotices: Readonly<Record<string, {
  parcel: string; homes: number; notice: AssignedSchoolNotice;
}>> = {
  A10023519: { parcel: '946-0', homes: 1859, notice: { ...yangjuNotice,
    school: { id: 'B000027079', name: '천보초등학교' },
    buildings: Array.from({ length: 15 }, (_, index) => 201 + index),
  } },
  A10023160: { parcel: '945-0', homes: 1409, notice: { ...yangjuNotice,
    school: { id: 'B000027078', name: '회암초등학교' },
    buildings: Array.from({ length: 12 }, (_, index) => 401 + index),
  } },
};

const suwonNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2027],
  publishedOn: '2026-11-06',
  noticeNumber: '게시번호 599484',
  noticeUrl: 'https://www.goesw.kr/goesw/na/ntt/selectNttInfo.do?bbsId=11021&mi=18851&nttSn=599484',
  addressJoinUrl: 'https://www.goesw.kr/upload/goesw/na/bbs_11021/2026/12/450d404b-9b90-432b-8cb3-8d61d5c2986c.xlsx',
  coverage: 'residential-buildings',
} as const;

function suwonMappedBoundary(metres: number, apartmentWay: number, schoolWay: number, schoolVersion: number) {
  return {
    basis: 'mapped-boundary-to-boundary',
    metres,
    projection: 'EPSG:5186',
    checkedOn: '2026-12-20',
    apartmentBoundarySource: 'osm',
    apartmentBoundaryReference: 'https://www.openstreetmap.org/way/' + apartmentWay,
    schoolBoundarySource: 'https://www.openstreetmap.org/way/' + schoolWay,
    schoolBoundaryVersion: schoolVersion,
    schoolIdentitySource: 'https://schoolzone.emac.kr/publicData/publicDataList.do',
  } as const;
}

// Final sheet: physical building scopes, not inferred by distance or name alone.
const suwonSchoolNotices: Readonly<Record<string, {
  lawd: string; parcel: string; homes: number; notice: AssignedSchoolNotice;
}>> = {
  A10022987: { lawd: '41111', parcel: '640-0', homes: 1063, notice: { ...suwonNotice,
    school: { id: 'B000003639', name: '수일초등학교' },
    buildings: Array.from({ length: 11 }, (_, index) => 101 + index),
    boundaryDistance: suwonMappedBoundary(439.630, 893128793, 469494748, 10),
  } },
  A44071603: { lawd: '41111', parcel: '861-0', homes: 1586, notice: { ...suwonNotice,
    school: { id: 'B000003619', name: '수성초등학교' },
    buildings: Array.from({ length: 17 }, (_, index) => 201 + index),
    boundaryDistance: suwonMappedBoundary(250.280, 200586424, 200586420, 7),
  } },
  A10022723: { lawd: '41113', parcel: '861-0', homes: 1150, notice: { ...suwonNotice,
    school: { id: 'B000003647', name: '당수초등학교' },
    buildings: Array.from({ length: 6 }, (_, index) => 201 + index),
    boundaryDistance: suwonMappedBoundary(877.212, 1525518368, 1566353793, 1),
  } },
};

type ComplexIdentity = { id: string; lawd: string; parcel: string; homes: number };

export function aptSchoolEnrollmentNotice(
  complex: ComplexIdentity, academicYear: number, building?: number,
): AptSchoolEnrollmentNotice | undefined {
  if (academicYear !== 2027) return undefined;
  const suwon = Object.hasOwn(suwonSchoolNotices, complex.id) ? suwonSchoolNotices[complex.id] : undefined;
  if (suwon) {
    if (complex.lawd !== suwon.lawd || complex.parcel !== suwon.parcel || complex.homes !== suwon.homes
        || (building !== undefined && !suwon.notice.buildings?.includes(building))) return undefined;
    return structuredClone(suwon.notice);
  }
  if (complex.lawd === '41630') {
    const row = Object.hasOwn(yangjuSchoolNotices, complex.id) ? yangjuSchoolNotices[complex.id] : undefined;
    if (!row || complex.parcel !== row.parcel || complex.homes !== row.homes
        || (building !== undefined && !row.notice.buildings?.includes(building))) return undefined;
    return structuredClone(row.notice);
  }
  if (complex.lawd !== '41430') return undefined;
  if (complex.id === 'A10020620' && complex.parcel === '683-0' && complex.homes === 2633 &&
      (building === undefined || naesonSchoolNotice.buildings?.includes(building))) {
    return structuredClone(naesonSchoolNotice);
  }
  if (building !== undefined) return undefined;
  if (complex.id === 'A10020038' && complex.parcel === '661-0' && complex.homes === 2180) {
    return structuredClone(firsbielSchoolNotice);
  }
  if (complex.id === 'A10025188' && complex.parcel === '487-22' && complex.homes === 1774) {
    return structuredClone(elCentroSchoolNotice);
  }
  return undefined;
}
