type ReviewedConstruction = {
  names: readonly string[];
  homes: number;
  label: string;
  reference: string;
  // First day of planned month/quarter (not an inferred move-in or approval date).
  // Suppress the provisional grade at the earliest possible transition pending a new review.
  recheckFromKst: string;
};

const normalize=(name:string)=>name.normalize('NFKC').replace(/[^0-9A-Za-z가-힣]/g,'').toLowerCase();
const records: Readonly<Record<string,ReviewedConstruction>> = {
  'catalog-2cd284bfdb2e5ddac15ab4d4': {
    names:['의왕시청역 SK VIEW IPARK','의왕시청역 SK VIEW I PARK'],
    homes:1912,label:'2030년 1월 입주 예정',reference:'https://uw.skview.co.kr/data/gongo02.pdf#page=1',recheckFromKst:'2030-01-01',
  },
  'catalog-598ce860ac986c697efa8996': {
    names:['서울원 아이파크'],
    // Official recruitment: 1,856 general-sale and 408 public-rental apartments.
    homes:2264,label:'2028년 7월 입주 예정',reference:'https://www.seoulone-ipark.co.kr/images/seoulone_recruitment_short.pdf?ver=2#page=1',recheckFromKst:'2028-07-01',
  },
  'catalog-1dc98fa28ce385c20c430641': {
    names:['평촌자이 퍼스니티'],
    // First-party business report gives a contractual construction deadline; do not infer occupancy from it.
    homes:2737,label:'2027년 12월 공사기한(계약상)',reference:'https://www.gsenc.com/cms-media/general/1/ir_report_2025_6_1c385c7188.pdf#page=74',recheckFromKst:'2027-12-01',
  },
  'catalog-ac34d79510a8d843bcd11809': {
    names:['푸르지오 라디우스 파크','장위 푸르지오 라디우스 파크'],
    homes:1637,label:'2027년 1분기 입주 예정',reference:'https://www.opm.go.kr/opm/news/press-release.do?articleNo=164145&attachNo=157752&mode=download#page=7',recheckFromKst:'2027-01-01',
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
