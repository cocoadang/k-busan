import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

const suwon = {
  publishedOn: '2026-11-06',
  noticeNumber: '게시물 599484',
  noticeUrl: 'https://www.goesw.kr/goesw/na/ntt/selectNttInfo.do?bbsId=11021&mi=18851&nttSn=599484',
  addressJoinUrl: 'https://www.goesw.kr/upload/goesw/na/bbs_11021/2026/12/450d404b-9b90-432b-8cb3-8d61d5c2986c.xlsx',
} as const;
const goyang = {
  publishedOn: '2026-10-23',
  noticeNumber: '게시물 1236486',
  noticeUrl: 'https://www.goegy.kr/goegy/na/ntt/selectNttInfo.do?bbsId=11647&mi=20250&nttSn=1236486',
  addressJoinUrl: 'https://www.goegy.kr/upload/goegy/na/bbs_11647/2026/10/fb7c440f-d8d1-4c4c-bf1f-cf438d504e1c.xlsx',
} as const;
const coordinatesSource = 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2967&atchFileId=FILE_000000100002997&fileSn=0';
const assignment = { academicYear: 2027, confirmedAcademicYears: [2027], assignmentOnly: true } as const;

const matches: Readonly<Record<string, {address:string; homes:number; notice:AptSchoolEnrollmentNotice}>> = {
  'catalog-53dad14d0562a4f68b302333': {
    address: '경기도 수원시 영통구 덕영대로1484번길 21 (망포동)', homes: 602,
    notice: { ...suwon, ...assignment, school: { id: 'B000003688', name: '태장초등학교' },
      coverage:'residential-buildings', buildings: [101,102,103,104,105,106,107,108,109,110],
      addressJoinReference: '통학구역일람표 6728–6732행, 망포동 720',
      displayDistance: { basis: 'mapped-boundaries', metres: 228.628, source: 'https://www.openstreetmap.org/way/551383873/history/4', apartmentSource: 'vworld' },
    },
  },
  'catalog-90b4e8c79f021b82f94d0020': {
    address: '경기도 수원시 영통구 망포로84번길 10 (망포동)', homes: 664,
    notice: { ...suwon, ...assignment, school: { id: 'B000027583', name: '글빛초등학교' },
      coverage:'residential-buildings', buildings: [301,302,303,304,305,306,307,308,309],
      addressJoinReference: '통학구역일람표 718–722행, 망포동 790',
      displayDistance: { basis: 'mapped-boundaries', metres: 28.862, source: 'https://www.openstreetmap.org/way/1235963097/history/3', apartmentSource: 'vworld' },
    },
  },
  'A41183811': {
    address: '경기도 고양시 일산서구 킨텍스로 340', homes: 1150,
    notice: { ...goyang, ...assignment, school: { id: 'B000004507', name: '문촌초등학교' },
      coverage:'whole-verified-compound',
      addressJoinReference: '2027학년도 초등학교 통학구역 83행, 주엽2동 문촌마을 4~11단지',
      displayDistance: { basis: 'mapped-boundaries', metres: 229.727, source: 'https://www.openstreetmap.org/way/468709061/history/7', apartmentSource: 'osm' },
    },
  },
  'A41183807': {
    address: '경기도 고양시 일산서구 주엽로 156', homes: 912,
    notice: { ...goyang, ...assignment, school: { id: 'B000004507', name: '문촌초등학교' },
      coverage:'whole-verified-compound',
      addressJoinReference: '2027학년도 초등학교 통학구역 83행, 주엽2동 문촌마을 4~11단지',
      displayDistance: { basis: 'representative-points', metres: 130, source: coordinatesSource },
    },
  },
};

export function aptCatalog2027SchoolNotice(id:string, address:string, homes:number) {
  const match = Object.hasOwn(matches,id) ? matches[id] : undefined;
  return match?.address === address && match.homes === homes ? match.notice : undefined;
}
