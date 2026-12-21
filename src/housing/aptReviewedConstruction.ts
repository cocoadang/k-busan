import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';

type ReviewedConstruction = {
  names: readonly string[];
  homes: number;
  label: string;
  reference: string;
  catalog: readonly [address: string, lat: number, lng: number, boundarySource: string];
  // First day of planned month/quarter (not an inferred move-in or approval date).
  // Suppress the provisional grade at the earliest possible transition pending a new review.
  recheckFromKst: string;
};

const normalize=(name:string)=>name.normalize('NFKC').replace(/[^0-9A-Za-z가-힣]/g,'').toLowerCase();
const records: Readonly<Record<string,ReviewedConstruction>> = {
  'catalog-2cd284bfdb2e5ddac15ab4d4': {
    names:['의왕시청역 SK VIEW IPARK','의왕시청역 SK VIEW I PARK'],
    homes:1912,catalog:['경기도 의왕시 고천동 265번지 일원',37.3481427,126.9767825,'sales_plan'],label:'2030년 1월 입주 예정',reference:'https://uw.skview.co.kr/data/gongo02.pdf#page=1',recheckFromKst:'2030-01-01',
  },
  'catalog-598ce860ac986c697efa8996': {
    names:['서울원 아이파크'],
    // Official recruitment: 1,856 general-sale and 408 public-rental apartments.
    homes:2264,catalog:['서울특별시 노원구 월계동 85-7 일원',37.6192601,127.0653469,'sales_plan'],label:'2028년 7월 입주 예정',reference:'https://www.seoulone-ipark.co.kr/images/seoulone_recruitment_short.pdf?ver=2#page=1',recheckFromKst:'2028-07-01',
  },
  'catalog-1dc98fa28ce385c20c430641': {
    names:['평촌자이 퍼스니티'],
    homes:2737,catalog:['경기도 안양시 동안구 비산동 354-10 일원',37.402427,126.945401,'sales_plan'],label:'2027년 12월 입주 예정',reference:'https://xi.co.kr/Files/cmsPage/20241114_140032_073002.pdf#page=6',recheckFromKst:'2027-12-01',
  },
  'catalog-ac34d79510a8d843bcd11809': {
    names:['푸르지오 라디우스 파크','장위 푸르지오 라디우스 파크'],
    homes:1637,catalog:['서울특별시 성북구 장위동 25-55 일원',37.615806,127.058852,'sales_plan'],label:'2027년 1분기 입주 예정',reference:'https://www.opm.go.kr/opm/news/press-release.do?articleNo=164145&attachNo=157752&mode=download#page=7',recheckFromKst:'2027-01-01',
  },
  'catalog-cf9c5d99f0e9099a8923b3d9': {
    names:['더샵 퍼스트월드'],
    // Approved apartment notice 2024000718: 999 total, 800 general sale. Not the officetel.
    homes:999,catalog:['서울특별시 중랑구 상봉동 83-1',37.5958892,127.0920252,'project_area'],
    label:'2029년 8월 입주 예정',
    reference:'https://image.hogangnono.com/pdf/offer_apt/2024000718/2024000718-72a1d4bf7a87f66e104c3b4d865ac526.pdf#page=5',
    recheckFromKst:'2029-08-01',
  },
};

type Identity={id:string;name:string;homes:number;approvalDate?:string|null};
export function hasAptReviewedConstruction(id:string) {
  return Object.hasOwn(records,id);
}

export function aptReviewedConstruction(complex: Identity, now=new Date()): ReviewedConstruction | undefined {
  if (!hasAptReviewedConstruction(complex.id) || complex.approvalDate) return undefined;
  const row=records[complex.id];
  if (complex.homes!==row.homes || !row.names.some(name=>normalize(name)===normalize(complex.name))) return undefined;
  const today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'}).format(now);
  return today<row.recheckFromKst ? row : undefined;
}

/** Ranking uses only the same exact apartment and georeferenced plan reviewed for the map. */
export function aptRankedConstructionGrade(existing: AptLocationGrade, complex: Identity & {
  address: string; coordinates: readonly number[]; outlineSource?: string;
}, now: Date): AptLocationGrade {
  if (existing.source || readAptLocationScore(existing) !== null) return existing;
  const record = aptReviewedConstruction(complex, now);
  if (!record) return existing;
  const [address, lat, lng, outlineSource] = record.catalog;
  if (complex.address !== address || complex.coordinates.length !== 2
    || complex.coordinates[0] !== lat || complex.coordinates[1] !== lng || complex.outlineSource !== outlineSource) return existing;
  return aptReviewedConstructionGrade(record);
}

export function aptReviewedConstructionGrade(record: ReviewedConstruction): AptLocationGrade {
  return {grade:null, score:10, label:'입주 전 신축 · ' + record.label, source:record.reference};
}
