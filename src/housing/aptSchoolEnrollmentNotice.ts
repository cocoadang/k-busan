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
  currentAssignmentSource?: string;
  addressJoinEffectiveOn?: string;
  addressJoinReference?: string;
};
type School = { id: string; name: string };
type AssignedSchoolNotice = NoticeProvenance & {
  school: School;
  /** Assignment evidence only; retain the pre-existing distance/grade path. */
  assignmentOnly?: true;
  /** Non-ranking evidence for catalog display only. Never supplies a school score. */
  displayDistance?: { basis:'mapped-boundaries'; metres:number; source:string; apartmentSource:'vworld'|'osm' }
    | { basis:'representative-points'; metres:number; source:string };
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

const gwangmyeongNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2027],
  publishedOn: '2026-11-16',
  noticeNumber: '게시번호 1263189',
  noticeUrl: 'https://www.goegm.kr/goegm/na/ntt/selectNttInfo.do?bbsId=4216&mi=5812&nttSn=1263189',
  addressJoinUrl: 'https://www.goegm.kr/upload/goegm/na/bbs_4216/2026/11/bc2e8989-8316-4fd7-b363-07583865d4ab.xlsx',
  coverage: 'whole-verified-compound',
  assignmentOnly: true,
} as const;

// Final XLSX worksheet 1. Split compounds and nonmatching catalog IDs are intentionally absent.
const gwangmyeongSchoolNotices: Readonly<Partial<Record<string, readonly [string, number, string, string]>>> = {
  A10020862: ['790-2', 3344, 'B000004268', '광명초등학교'], // D5
  A10020377: ['88-14', 1957, 'B000004268', '광명초등학교'], // D6
  A10022961: ['42-42', 1187, 'B000004270', '광명남초등학교'], // D9
  A10021702: ['789-1', 1051, 'B000004271', '광일초등학교'], // D11
  A10020260: ['105-0', 1490, 'B000004275', '광명북초등학교'], // D27
  A10020623: ['235-0', 3804, 'B000004258', '도덕초등학교'], // D28
  A10023884: ['639-1', 1313, 'B000004258', '도덕초등학교'], // D29
  A42370302: ['637-0', 1264, 'B000004262', '안현초등학교'], // D37
  A10023536: ['322-0', 1335, 'B000004272', '광문초등학교'], // D43
  A42371502: ['1373-0', 1354, 'B000004259', '충현초등학교'], // D53
  A10026455: ['513-0', 1430, 'B000024196', '빛가온초등학교'], // D55
  A10025825: ['517-0', 1005, 'B000024196', '빛가온초등학교'], // D55
  A10025038: ['512-0', 1500, 'B000024196', '빛가온초등학교'], // D55
};


// Enrollment is the district's final 2027 table (PDF p. 2); the building join is
// the separately dated city ordinance annex, not a claim of a newer enactment.
const guriNotice = {
  academicYear: 2027,
  confirmedAcademicYears: [2027],
  publishedOn: '2026-12-04',
  noticeNumber: '게시번호 1423174',
  noticeUrl: 'https://www.goegn.kr/goegn/na/ntt/selectNttInfo.do?bbsId=9410&mi=15907&nttSn=1423174',
  addressJoinUrl: 'https://www.law.go.kr/LSW/flDownload.do?gubun=ELIS&flSeq=148801197',
  addressJoinEffectiveOn: '2024-12-26',
  addressJoinReference: '구리시 조례 제2304호 별표',
  coverage: 'residential-buildings',
} as const;

const galmaeElementary = { id: 'B000004628', name: '갈매초등학교' };
const sanmaruElementary = { id: 'B000026779', name: '산마루초등학교' };
function guriNoticeFor(school: School, first: number, count: number, distance: NonNullable<AssignedSchoolNotice['boundaryDistance']>): AssignedSchoolNotice {
  return { ...guriNotice, school, buildings: Array.from({ length: count }, (_, index) => first + index),
    boundaryDistance: { ...distance, schoolIdentitySource: 'https://www.data.go.kr/data/15021148/standard.do' } };
}

const guriSchoolNotices: Readonly<Partial<Record<string, {
  parcel: string; homes: number; notice: AssignedSchoolNotice;
}>>> = {
  // 갈매동 631, 601–610동, 30–32통.
  A10026043: { parcel: '631-0', homes: 1033,
    notice: guriNoticeFor(galmaeElementary, 601, 10, suwonMappedBoundary(44.720, 679154814, 679155555, 3)) },
  // 갈매동 651, 401–412동, 26–28통.
  A10026867: { parcel: '651-0', homes: 1018,
    notice: guriNoticeFor(galmaeElementary, 401, 12, suwonMappedBoundary(29.999, 679155553, 679155555, 3)) },
  // 갈매동 569, 201–214동, 19–22통.
  A10027267: { parcel: '569-0', homes: 1444,
    notice: guriNoticeFor(sanmaruElementary, 201, 14, suwonMappedBoundary(176.615, 679174581, 679173492, 4)) },
  // 갈매동 590, 301–314동, 11–14통.
  A10027574: { parcel: '590-0', homes: 1075,
    notice: guriNoticeFor(sanmaruElementary, 301, 14, suwonMappedBoundary(277.529, 679174583, 679173492, 4)) },
};

type ComplexIdentity = { id: string; lawd: string; parcel: string; homes: number };


// Source-dated official annual attendance lists; the two years agree for these
// exact complexes. The OSM distance is an independent measurement, not a walk.
const newOutlineSchoolSources = {
  anseong: { noticeNumber: '게시번호 1109981', publishedOn: '2026-11-30',
    noticeUrl: 'https://www.goean.kr/goean/na/ntt/selectNttInfo.do?bbsId=2721&mi=4447&nttSn=1109981',
    addressJoinUrl: 'https://www.goean.kr/upload/goean/na/bbs_2721/2026/11/5944b37a-47fb-4507-af72-57967e651d04.xlsx',
    currentAssignmentSource: 'https://www.goean.kr/upload/goean/ba/2025/10/CFA7812B-21D2-23D7-F1BE-A0491AE88788.xlsx' },
  gwangju: { noticeNumber: '게시번호 1236246', publishedOn: '2026-11-24',
    noticeUrl: 'https://www.goegh.kr/goegh/na/ntt/selectNttInfo.do?bbsId=5030&mi=8667&nttSn=1236246',
    addressJoinUrl: 'https://www.goegh.kr/upload/goegh/na/bbs_5030/2026/11/2de069d7-217d-4d42-acb3-330f3b0d147c.xlsx',
    currentAssignmentSource: 'https://www.goegh.kr/upload/goegh/na/bbs_5030/2025/11/D851FDE8-FAB2-CE20-CED3-5A649F9DB5C5.xlsx' },
  paju: { noticeNumber: '게시번호 1361934', publishedOn: '2026-12-01',
    noticeUrl: 'https://www.goepj.kr/ujhaeoleum-e/na/ntt/selectNttInfo.do?mi=12565&nttSn=1361934',
    addressJoinUrl: 'https://www.goepj.kr/upload/ujhaeoleum-e/na/bbs_8172/2026/12/bd1fbd0f-ee66-460e-b143-cd56145e7ec7.xlsx',
    currentAssignmentSource: 'https://www.goepj.kr/upload/paju-e/ba/2025/11/d5dec560-a5d0-466e-8a88-64cd594a349b.xlsx' },
  goyang: { noticeNumber: '게시번호 1236486', publishedOn: '2026-10-23',
    noticeUrl: 'https://www.goegy.kr/goegy/na/ntt/selectNttInfo.do?bbsId=11647&mi=20250&nttSn=1236486',
    addressJoinUrl: 'https://www.goegy.kr/upload/goegy/na/bbs_11647/2026/10/fb7c440f-d8d1-4c4c-bf1f-cf438d504e1c.xlsx',
    currentAssignmentSource: 'https://www.goegy.kr/upload/wonheung-e/na/bbs_5492/2025/12/92772c26-6bae-49d8-bc21-fe5c67aadc9f.xlsx' },
  hwaseong: { noticeNumber: '제2026-494호', publishedOn: '2026-11-24',
    noticeUrl: 'https://www.goehs.kr/goehs/na/ntt/selectNttInfo.do?bbsId=9826&mi=21960&nttSn=1328744',
    addressJoinUrl: 'https://www.goehs.kr/upload/goehs/ba/2026/11/da42ef33-9cb5-48b7-b43b-b959b59e220f.xlsx',
    currentAssignmentSource: 'https://www.goehs.kr/upload/goehs/ba/2026/11/da42ef33-9cb5-48b7-b43b-b959b59e220f.xlsx' },
} as const;

type ReviewedOutlineSchoolRow = readonly [
  lawd: string, parcel: string, homes: number, district: keyof typeof newOutlineSchoolSources,
  schoolId: string, schoolName: string, metres: number, apartmentWay: number, schoolWay: number, version: number,
  officialRows: string,
];

// Empty parcel values for new catalog rows are intentional. Their exact block/
// name is checked in the annex and their identity-bound OSM way must also match.
const newOutlineSchoolRows: Readonly<Partial<Record<string, ReviewedOutlineSchoolRow>>> = {
  A10022675: ['41285', '', 1566, 'goyang', 'NEIS:J10:7621407', '고양장항초등학교', 305.944, 1292773374, 1408524615, 1, '2026·2027 행 34: 장항 A4, 16–18통'],
  A10020472: ["41285", "1-0", 1242, "goyang", "NEIS:J10:7621407", "고양장항초등학교", 681.751, 1417661071, 1408524615, 1, "2026·2027 행 34: 장항 A1 21–22통; 2026 신구대비표 G5 개정 반영"],
  // LH A37 (운정중앙로 200) and city 12·14통 records independently join the legacy catalog address.
  A10023371: ["41480", "385-0", 1810, "paju", "B000030818", "청미르초등학교", 58.815, 958327941, 1530475495, 1, "2026 행 196 · 2027 행 190: A37 물향기마을1단지 12·14통; 2027 별첨 행 3623–3626·3640–3643: 101–108동"],
  A10022826: ["41550", "73-0", 1696, "anseong", "B000004394", "공도초등학교", 196.025, 884055050, 835204618, 2, "2026 행 159–160 · 2027 행 162–163: 승두리 사곡4·5리 쌍용더플래티넘프리미어"],
  A10023699: ["41610", "656-0", 1396, "gwangju", "B000022648", "고산하늘초등학교", 20.573, 1311199517, 1311199518, 1, "2026 행 21–25 · 2027 행 16–20: 오포1동 고산5통 더샵오포센트럴포레"],
  A10025296: ["41281", "462-7", 1372, "goyang", "NEIS:J10:7621372", "원흥초등학교", 39.55, 609388934, 468988141, 6, "2026·2027 행 162: 원흥마을12단지, 19–20통"],
  A41222304: ["41281", "1096-0", 1046, "goyang", "NEIS:J10:7621288", "서정초등학교", 2.091, 475886840, 475600984, 6, "2026·2027 행 107: 서정마을3단지, 15–16통"],
  A41282606: ["41281", "870-0", 2032, "goyang", "B000004543", "화중초등학교", 1.654, 468979003, 468707623, 9, "2026 행 235 · 2027 행 234: 은빛마을5단지, 14–18통"],
  A10023864: ['41285', '', 1333, 'goyang', 'B000004492', '원중초등학교', 247.771, 656168717, 468974814, 8, '2026·2027 행 161: 일산자이더헤리티지, 23–25통'],
  A10024362: ['41480', '', 1000, 'paju', 'B000030318', '초롱초등학교', 27.896, 890141414, 890560591, 4, '2026 행 161 · 2027 행 155: 초롱꽃마을10단지'],
  A41383141: ['41480', '1023-0', 1564, 'paju', 'B000022607', '운정초등학교', 276.135, 641490970, 641490972, 5, '2026 행 109 · 2027 행 107: 한빛마을6단지'],
  A41383137: ['41480', '1331-0', 1220, 'paju', 'NEIS:J10:7681053', '지산초등학교', 143.764, 641948054, 499659321, 5, '2026 행 137 · 2027 행 135: 가람마을6단지'],
  A41383125: ['41480', '1753-0', 1167, 'paju', 'NEIS:J10:7681147', '운광초등학교', 40.657, 641490965, 499659322, 5, '2026 행 107 · 2027 행 105: 한울마을4단지'],
  A10026535: ['41597', '', 1195, 'hwaseong', 'NEIS:J10:7679419', '동탄목동초등학교', 190.837, 614136534, 614136529, 3, '비교표 행 268–269의 2026·2027 열: A46 4차 2121–2138동'],
};

export function hasAptReviewedOutlineSchoolCandidate(id: string) {
  return Object.hasOwn(newOutlineSchoolRows, id);
}

export function aptReviewedOutlineSchoolNotice(
  complex: ComplexIdentity, outlineReference?: string,
): AssignedSchoolNotice | undefined {
  const row = Object.hasOwn(newOutlineSchoolRows, complex.id) ? newOutlineSchoolRows[complex.id] : undefined;
  if (!row) return undefined;
  const [lawd, parcel, homes, district, id, name, metres, apartmentWay, schoolWay, version, officialRows] = row;
  const distance = suwonMappedBoundary(metres, apartmentWay, schoolWay, version);
  if (complex.lawd !== lawd || complex.parcel !== parcel || complex.homes !== homes ||
      outlineReference !== distance.apartmentBoundaryReference) return undefined;
  return {
    ...newOutlineSchoolSources[district],
    academicYear: 2027, confirmedAcademicYears: [2026, 2027],
    addressJoinReference: officialRows,
    school: { id, name }, coverage: 'whole-verified-compound',
    boundaryDistance: { ...distance, schoolIdentitySource: id.startsWith('NEIS:')
      ? 'https://open.neis.go.kr/hub/schoolInfo?Type=json&ATPT_OFCDC_SC_CODE=J10&SD_SCHUL_CODE=' + id.split(':')[2]
      : distance.schoolIdentitySource },
  };
}

export function aptSchoolEnrollmentNotice(
  complex: ComplexIdentity, academicYear: number, building?: number,
): AptSchoolEnrollmentNotice | undefined {
  if (academicYear !== 2027) return undefined;
  if (complex.lawd === '41310') {
    const row = Object.hasOwn(guriSchoolNotices, complex.id) ? guriSchoolNotices[complex.id] : undefined;
    if (!row || complex.parcel !== row.parcel || complex.homes !== row.homes
        || (building !== undefined && !row.notice.buildings?.includes(building))) return undefined;
    return structuredClone(row.notice);
  }
  if (complex.lawd === '41210') {
    const row = Object.hasOwn(gwangmyeongSchoolNotices, complex.id) ? gwangmyeongSchoolNotices[complex.id] : undefined;
    if (!row || complex.parcel !== row[0] || complex.homes !== row[1] || building !== undefined) return undefined;
    return structuredClone({ ...gwangmyeongNotice, school: { id: row[2], name: row[3] } });
  }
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

/** Catalog-only assignment is visible without a distance, but must not become a grade. */
export function aptMapDisplaysSchoolNotice(notice:AptSchoolEnrollmentNotice|undefined, marketOnly:boolean|undefined) {
  return Boolean(notice && notice.coverage !== 'split-zone' && (notice.displayDistance || notice.currentAssignmentSource || (marketOnly && notice.assignmentOnly)));
}
