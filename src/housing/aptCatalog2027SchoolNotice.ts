import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

export const suwon2027SchoolEvidence = {
  publishedOn: '2026-11-06',
  noticeNumber: '게시물 599484',
  noticeUrl: 'https://www.goesw.kr/goesw/na/ntt/selectNttInfo.do?bbsId=11021&mi=18851&nttSn=599484',
  addressJoinUrl: 'https://www.goesw.kr/upload/goesw/na/bbs_11021/2026/12/450d404b-9b90-432b-8cb3-8d61d5c2986c.xlsx',
} as const;
export const goyang2027SchoolEvidence = {
  publishedOn: '2026-10-23',
  noticeNumber: '게시물 1236486',
  noticeUrl: 'https://www.goegy.kr/goegy/na/ntt/selectNttInfo.do?bbsId=11647&mi=20250&nttSn=1236486',
  addressJoinUrl: 'https://www.goegy.kr/upload/goegy/na/bbs_11647/2026/10/fb7c440f-d8d1-4c4c-bf1f-cf438d504e1c.xlsx',
} as const;
export const yongin2027SchoolEvidence = {
  publishedOn: '2026-11-26', noticeNumber: '게시물 1586334',
  noticeUrl: 'https://www.goeyi.kr/goeyi/na/ntt/selectNttInfo.do?bbsId=12212&mi=20156&nttSn=1586334',
  addressJoinUrl: 'https://www.goeyi.kr/upload/goeyi/na/bbs_12212/2026/11/df22f076-d957-456a-9565-6168b6a40800.xlsx',
} as const;
export const gwangmyeong2027SchoolEvidence = {
  noticeNumber: '게시물 1263189',
  publishedOn: '2026-11-16',
  noticeUrl: 'https://www.goegm.kr/goegm/na/ntt/selectNttInfo.do?bbsId=4216&mi=5812&nttSn=1263189',
  addressJoinUrl: 'https://www.goegm.kr/upload/goegm/na/bbs_4216/2026/11/bc2e8989-8316-4fd7-b363-07583865d4ab.xlsx',
} as const;
const gwangju = {
  publishedOn: '2026-11-30', noticeNumber: '게시물 1237203',
  noticeUrl: 'https://www.goegh.kr/opo-e/na/ntt/selectNttInfo.do?bbsId=133&mi=221&nttSn=1237203',
  addressJoinUrl: 'https://www.goegh.kr/upload/opo-e/na/bbs_133/2026/11/2f77cc62-6464-4680-8dba-86bf47843d43.xlsx',
} as const;
const coordinatesSource = 'https://schoolzone.emac.kr/publicData/publicDataFileDownload.do?nttId=2967&atchFileId=FILE_000000100002997&fileSn=0';
const assignment = { academicYear: 2027, confirmedAcademicYears: [2027], assignmentOnly: true } as const;

const matches: Readonly<Record<string, {address:string; roadAddress?:string; homes:number; notice:AptSchoolEnrollmentNotice}>> = {
  'catalog-53dad14d0562a4f68b302333': {
    address: '경기도 수원시 영통구 덕영대로1484번길 21 (망포동)', homes: 602,
    notice: { ...suwon2027SchoolEvidence, ...assignment, school: { id: 'B000003688', name: '태장초등학교' },
      coverage:'residential-buildings', buildings: [101,102,103,104,105,106,107,108,109,110],
      addressJoinReference: '통학구역일람표 6728–6732행, 망포동 720',
      displayDistance: { basis: 'mapped-boundaries', metres: 228.628, source: 'https://www.openstreetmap.org/way/551383873/history/4', apartmentSource: 'vworld' },
    },
  },
  'catalog-90b4e8c79f021b82f94d0020': {
    address: '경기도 수원시 영통구 망포로84번길 10 (망포동)', homes: 664,
    notice: { ...suwon2027SchoolEvidence, ...assignment, school: { id: 'B000027583', name: '글빛초등학교' },
      coverage:'residential-buildings', buildings: [301,302,303,304,305,306,307,308,309],
      addressJoinReference: '통학구역일람표 718–722행, 망포동 790',
      displayDistance: { basis: 'mapped-boundaries', metres: 28.862, source: 'https://www.openstreetmap.org/way/1235963097/history/3', apartmentSource: 'vworld' },
    },
  },
  'A41183811': {
    address: '경기도 고양시 일산서구 킨텍스로 340', homes: 1150,
    notice: { ...goyang2027SchoolEvidence, ...assignment, school: { id: 'B000004507', name: '문촌초등학교' },
      coverage:'whole-verified-compound',
      addressJoinReference: '2027학년도 초등학교 통학구역 83행, 주엽2동 문촌마을 4~11단지',
      displayDistance: { basis: 'mapped-boundaries', metres: 229.727, source: 'https://www.openstreetmap.org/way/468709061/history/7', apartmentSource: 'osm' },
    },
  },
  'A41183807': {
    address: '경기도 고양시 일산서구 주엽로 156', homes: 912,
    notice: { ...goyang2027SchoolEvidence, ...assignment, school: { id: 'B000004507', name: '문촌초등학교' },
      coverage:'whole-verified-compound',
      addressJoinReference: '2027학년도 초등학교 통학구역 83행, 주엽2동 문촌마을 4~11단지',
      displayDistance: { basis: 'representative-points', metres: 130, source: coordinatesSource },
    },
  },
  'catalog-88d27fbbb2b56884d16496bb': {
    address: '경기도 용인수지구 신봉동 905', homes: 962,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id: 'B000003985', name: '신리초등학교' }, addressJoinReference: '2027학년도 통학구역 80행, 신봉동 9~10통 서홍마을우남퍼스트빌',
      displayDistance: { basis:'mapped-boundaries', metres:71.278, source:'https://www.openstreetmap.org/way/366614315/history/3', apartmentSource:'vworld' },
    },
  },
  'catalog-be6c807b8e8b78441baccc9b': {
    address: '경기도 용인시 수지구 대지로 49 (죽전동)', homes: 480,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id: 'B000003998', name: '대지초등학교' }, addressJoinReference: '2027학년도 통학구역 25행, 죽전1동 3통 죽전퍼스트하임',
      displayDistance: { basis:'mapped-boundaries', metres:12.117, source:'https://www.openstreetmap.org/way/1206335962/history/2', apartmentSource:'vworld' },
    },
  },
  'catalog-0a1a50b16aa54329d12f0c61': {
    address: '경기도 광주시 태봉로 50 (태전동 228)', homes: 654,
    notice: { ...gwangju, ...assignment, coverage:'whole-verified-compound',
      school: { id: 'B000004288', name: '태전초등학교' }, addressJoinReference: '(광주) 통학구역 291행, 광남2동 태전3~7통 성원아파트',
      displayDistance: { basis:'mapped-boundaries', metres:8.084, source:'https://www.openstreetmap.org/way/469610239/history/6', apartmentSource:'vworld' },
    },
  },
  'catalog-c7544eac20fb20c346187d09': {
    address:'경기도 성남시 분당구 대왕판교로606번길 10 (백현동)', homes:417,
    notice: {
      ...assignment, coverage:'whole-verified-compound', publishedOn:'2026-11-27', noticeNumber:'게시물 1972042',
      noticeUrl:'https://www.goesn.kr/goesn/na/ntt/selectNttInfo.do?bbsId=17768&mi=23444&nttSn=1972042',
      addressJoinUrl:'https://www.data.go.kr/data/15000796/fileData.do',
      addressJoinReference:'성남시 공동주택현황 2026-07-01: 백현동 531, 알파리움1단지 5동 417세대. 확정 분류표 67행(2단지는 172행 별도).',
      school:{ id:'B000003743', name:'보평초등학교' },
      displayDistance:{ basis:'mapped-boundaries', metres:673.481, source:'https://www.openstreetmap.org/way/154830158/history/6', apartmentSource:'vworld' },
    },
  },
  'catalog-79273606ecd64ef93120a810': {
    address: '경기도 용인시 수지구 신수로683번길 19 (풍덕천동)', homes: 845,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000003997', name:'풍덕초등학교' }, addressJoinReference:'2027학년도 통학구역 23행, 풍덕천1동 28~29통 래미안수지 이스트파크A',
      displayDistance: { basis:'mapped-boundaries', metres:231.8, source:'https://www.openstreetmap.org/way/363535208/history/5', apartmentSource:'vworld' },
    },
  },
  'catalog-76fa049172b1fdc2d48cd749': {
    address: '경기도 용인시 수지구 용구대로 2720 (죽전동)', homes: 838,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000003999', name:'죽전초등학교' }, addressJoinReference:'2027학년도 통학구역 47행, 죽전2동 10·15통 현암마을동성2차아파트',
      displayDistance: { basis:'mapped-boundaries', metres:372.044, source:'https://www.openstreetmap.org/way/232374970/history/8', apartmentSource:'vworld' },
    },
  },
  'catalog-5c58251d0b616cf9aba0c1c4': {
    address: '', roadAddress: '경기도 용인시 수지구 진산로34번길 24', homes: 438,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000003991', name:'풍천초등학교' }, addressJoinReference:'2027학년도 통학구역 59행, 풍덕천2동 30통 수지진산마을 푸르지오A',
      displayDistance: { basis:'mapped-boundaries', metres:80.538, source:'https://www.openstreetmap.org/way/181400127/history/4', apartmentSource:'vworld' },
    },
  },
  'catalog-8c25e605e08734a772babf0b': {
    address: '경기도 고양시 덕양구 대덕산로 20 (덕은동)', homes: 620,
    notice: { ...goyang2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000027415', name:'덕은한강초등학교' }, addressJoinReference:'2027학년도 통학구역 70행, 대덕동 13통 A-6블록 DMC한강자이 더 헤리티지',
      displayDistance: { basis:'mapped-boundaries', metres:19.666, source:'https://www.openstreetmap.org/way/1106792322/history/4', apartmentSource:'vworld' },
    },
  },
  'catalog-84e7f30c21c8fae6cfded37d': {
    address: '경기도 고양시 일산동구 백석동 1349', homes: 816,
    notice: { ...goyang2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000004491', name:'백신초등학교' }, addressJoinReference:'2027학년도 통학구역 92행, 백석2동 7~11통 흰돌마을3~5단지',
      displayDistance: { basis:'mapped-boundaries', metres:24.947, source:'https://www.openstreetmap.org/way/471308208/history/8', apartmentSource:'vworld' },
    },
  },
  'catalog-626a2b64642e86b230f8154a': {
    address: '경기도 용인시 수지구 정평로 41 (풍덕천동)', homes: 443,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000003990', name:'정평초등학교' }, addressJoinReference:'2027학년도 통학구역 52행, 풍덕천2동 8통 신정마을6단지 우성A',
      displayDistance: { basis:'mapped-boundaries', metres:75.381, source:'https://www.openstreetmap.org/way/366065307/history/3', apartmentSource:'vworld' },
    },
  },
  'catalog-40839329775509ae6c1f1ae8': {
    address: '경기도 용인시 수지구 대지로15번길 60 (죽전동 1118)', homes: 537,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000003998', name:'대지초등학교' }, addressJoinReference:'2027학년도 통학구역 25행, 죽전1동 5통 현대홈타운 3차2단지A',
      displayDistance: { basis:'mapped-boundaries', metres:152.886, source:'https://www.openstreetmap.org/way/1206335962/history/2', apartmentSource:'vworld' },
    },
  },
  'catalog-d35b52cc764d974aa408cd27': {
    address: '경기도 용인시 수지구 대지로 139 (죽전동)', homes: 536,
    notice: { ...yongin2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000004000', name:'현암초등학교' }, addressJoinReference:'2027학년도 통학구역 88행, 죽전1동 29~30통 내대지마을 동부A',
      displayDistance: { basis:'mapped-boundaries', metres:27.945, source:'https://www.openstreetmap.org/way/422646322/history/5', apartmentSource:'vworld' },
    },
  },
  'catalog-148a6424fcd5684323df9661': {
    address: '경기도 광명시 일직동 519', homes: 640,
    notice: { ...gwangmyeong2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000024196', name:'빛가온초등학교' }, addressJoinReference:'2027학년도 통학구역 55행, 일직동 6~7통 푸르지오',
      displayDistance: { basis:'mapped-boundaries', metres:45.415, source:'https://www.openstreetmap.org/way/604819847/history/4', apartmentSource:'vworld' },
    },
  },
  'catalog-223079372b32ea23086a7d9c': {
    address: '경기도 광명시 일직동 518', homes: 875,
    notice: { ...gwangmyeong2027SchoolEvidence, ...assignment, coverage:'whole-verified-compound',
      school: { id:'B000024196', name:'빛가온초등학교' }, addressJoinReference:'2027학년도 통학구역 55행, 일직동 3~5통 파크자이',
      displayDistance: { basis:'mapped-boundaries', metres:259.5, source:'https://www.openstreetmap.org/way/604819847/history/4', apartmentSource:'vworld' },
    },
  },
};

export function aptCatalog2027SchoolNotice(id:string, address:string, homes:number, roadAddress?:string) {
  const match = Object.hasOwn(matches,id) ? matches[id] : undefined;
  return match?.address === address && match.homes === homes
    && (!match.roadAddress || match.roadAddress === roadAddress) ? match.notice : undefined;
}

type JointSchoolOption = { id:string; name:string; metres:number; source:string };
export type AptCatalogJointSchool2027 = {
  academicYear:2027; publishedOn:string; noticeNumber:string; noticeUrl:string; addressJoinUrl:string; addressJoinReference:string;
  apartmentSource:'vworld'|'lx_parcel'; distanceBasis:'mapped-boundaries';
  options: readonly [JointSchoolOption, JointSchoolOption]; representativeByDistanceId:string;
};

const jointMatches: Readonly<Record<string, {address:string; homes:number; notice:AptCatalogJointSchool2027}>> = {
  'catalog-c0c6b388a518471fe27a71d3': {
    address: '경기도 용인시 수지구 상현로 142 (상현동)', homes: 584,
    notice: { ...yongin2027SchoolEvidence, academicYear:2027, addressJoinReference:'2027학년도 통학구역 49·66행, 상현2동 25~26통 성복역 아이파크',
      apartmentSource:'vworld', distanceBasis:'mapped-boundaries',
      options: [
        { id:'B000004002', name:'상현초등학교', metres:301.815, source:'https://www.openstreetmap.org/way/1322057229/history/2' },
        { id:'B000003978', name:'솔개초등학교', metres:455.65, source:'https://www.openstreetmap.org/way/769109932/history/3' },
      ],
      representativeByDistanceId:'B000004002',
    },
  },
  'catalog-5b693594d444e85b51194bf1': {
    address: '경기도 광주시 회안대로 350-23', homes: 409,
    notice: { ...gwangju, academicYear:2027, addressJoinReference:'(광주) 통학구역 282·292행, 광남2동 태전8~10통 태전 쌍용1~3단지',
      apartmentSource:'lx_parcel', distanceBasis:'mapped-boundaries',
      options: [
        { id:'B000022654', name:'태성초등학교', metres:544.295, source:'https://www.openstreetmap.org/way/1311199530/history/1' },
        { id:'B000004288', name:'태전초등학교', metres:779.1, source:'https://www.openstreetmap.org/way/469610239/history/6' },
      ],
      representativeByDistanceId:'B000022654',
    },
  },
};

export function aptCatalogJointSchoolNotice(id:string, address:string, homes:number) {
  const match = Object.hasOwn(jointMatches,id) ? jointMatches[id] : undefined;
  return match?.address === address && match.homes === homes ? match.notice : undefined;
}
