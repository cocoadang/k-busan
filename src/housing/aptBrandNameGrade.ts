import { scoreAptContractorRank, type AptLocationGrade } from './aptLocationScores';

const source = 'https://www.molit.go.kr/USR/NEWS/dtl.jsp?id=95092271';

// Explicit housing trademarks, full company names, and reviewed legacy complexes. Generic names such as
// 현대, 삼성, 한양, 써밋, 센트럴, 리버뷰 or historical brand-owner assumptions do not score.
// Rank is the 2026 토목건축 시공능력평가 rank of the named brand owner, not an assertion
// about the builder in that specific building's register.
type Pattern = readonly [brand: string, owner: string, rank: number, match: RegExp];
const patterns: readonly Pattern[] = [
  ['래미안', '삼성물산', 1, /래미안|삼성물산/],
  ['디에이치', '현대건설', 2, /디에이치|(?:^|[^a-z])theh(?=$|[^a-z])/],
  ['힐스테이트', '현대건설', 2, /힐스테이트|hillstate|현대건설/],
  ['자이르네', '자이에스앤디', 60, /자이르네|자이에스앤디|xirene/],
  ['자이씨앤에이', '자이씨앤에이', 36, /자이씨앤에이/],
  ['자이', 'GS건설', 3, /자이(?!르네|에스앤디|씨앤에이|언트|로스?|유)|gs건설|지에스건설|(?:^|[^a-z])xi(?=$|[^a-z])/],
  ['현대엔지니어링', '현대엔지니어링', 4, /현대엔지니어링/],
  ['푸르지오 써밋', '대우건설', 5, /푸르지오(?:써|서)밋|prugio(?:summit|써밋)/],
  ['푸르지오', '대우건설', 5, /푸르지오|prugio|대우건설/],
  ['아크로', 'DL이앤씨', 6, /아크로|(?:^|[^a-z])acro(?=$|[^a-z])/],
  ['e편한세상', 'DL이앤씨', 6, /(?:e|이)편한세상|dl이앤씨|디엘이앤씨/],
  ['르엘', '롯데건설', 7, /르엘|(?:^|[^a-z])lel(?=$|[^a-z])/],
  ['롯데캐슬', '롯데건설', 7, /롯데캐슬|lottecastle|롯데건설/],
  ['오티에르', '포스코이앤씨', 8, /오티에르|hauterre/],
  ['더샵', '포스코이앤씨', 8, /더[샵샾]|the(?:sharp|#)|포스코(?:이앤씨|건설)/],
  ['드파인', 'SK에코플랜트', 9, /드파인/],
  ['SK뷰', 'SK에코플랜트', 9, /sk(?:뷰|view)|에스케이뷰|sk에코플랜트|에스케이에코플랜트/],
  ['아이파크', 'HDC현대산업개발', 10, /아이파크|(?:^|[^a-z])ipark(?=$|[^a-z])|(?:hdc)?현대산업개발/],
  ['포레나', '한화 건설부문', 11, /포레나|한화건설/],
  ['꿈에그린', '한화 건설부문', 11, /꿈에그린/],
  ['호반베르디움', '호반건설', 12, /호반(?:베르디움|써밋|서밋|건설)/],
  ['DL건설', 'DL건설', 13, /dl건설|디엘건설/],
  ['엘리프', '계룡건설산업', 14, /엘리프|계룡건설/],
  ['서희스타힐스', '서희건설', 16, /서희(?:스타힐스|건설)/],
  ['제일풍경채', '제일건설', 17, /풍경채|제일건설/],
  ['우미린', '우미건설', 18, /우미린|우미건설/],
  ['쌍용예가', '쌍용건설', 19, /쌍용(?:예가|더플래티넘|건설)/],
  ['해링턴플레이스', '효성중공업', 20, /효성해링턴|효성중공업/],
  ['스위첸', 'KCC건설', 21, /스위첸|kcc건설|케이씨씨건설/],
  ['디에트르', '대방건설', 22, /디에트르|대방노블랜드|대방건설/],
  ['하늘채', '코오롱글로벌', 23, /하늘채|코오롱글로벌/],
  ['데시앙', '태영건설', 24, /데시앙|태영건설/],
  ['센트레빌', '동부건설', 25, /센트레빌|동부건설/],
  ['위브', '두산건설', 26, /위브|두산건설/],
  ['어울림', '금호건설', 27, /어울림|금호건설/],
  ['한라비발디', 'HL디앤아이한라', 28, /한라비발디|hl디앤아이한라|에이치엘디앤아이한라/],
  ['한신더휴', '한신공영', 29, /한신(?:더휴|공영)/],
  ['수자인', 'BS한양', 32, /수자인|bs한양|비에스한양/],
  ['펜테리움', '금강주택', 33, /펜테리움|금강주택/],
  ['반도유보라', '반도건설', 39, /유보라|반도건설/],
  ['대광로제비앙', '대광건영', 40, /대광(?:로제비앙|건영)/],
  ['경남아너스빌', '경남기업', 53, /경남아너스빌|경남기업/],
  ['동문굿모닝힐', '동문건설', 55, /동문(?:굿모닝힐|디이스트|건설)/],
  ['에일린의뜰', 'IS동서', 58, /에일린의뜰|아이에스동서|is동서/],
  ['파밀리에', '신동아건설', 62, /파밀리에|신동아건설/],
  ['휴먼빌', '일신건영', 68, /휴먼빌|일신건영/],
  ['예미지', '금성백조주택', 81, /예미지|금성백조주택/],
];

const consortiumAliases: Readonly<Record<string, string>> = {
  sk건설: 'SK에코플랜트', 포스코건설: '포스코이앤씨', 대림산업: 'DL이앤씨',
  삼성건설: '삼성물산', 삼성물산주택부문: '삼성물산', 한화건설: '한화 건설부문',
  계룡건설: '계룡건설산업', 지에스건설: 'GS건설', 현대산업개발: 'HDC현대산업개발',
};
const contractorNameKey = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/주식회사|\(주\)|[\s().-]+/g, '');
const rankedOwners = new Map(patterns.map(([, owner, rank]) => [contractorNameKey(owner), { owner, rank }]));
const kaptSource = 'https://www.k-apt.go.kr/web/board/goKaptBasicExcelDownload.do';

// These older complexes use the contractor name in their registered complex names.
const reviewedLegacyBuilders: Readonly<Record<string, readonly [string, string]>> = {
  돈암삼성: ['삼성물산', 'https://kbland.kr/se/c/1815'],
  종암sk: ['SK에코플랜트', 'https://kbland.kr/se/c/1826'],
};

// Original sale records identify the contractor without changing the displayed
// complex name. Keys are the verified complex IDs, never a partial name match.
const reviewedProjectBuilders: Readonly<Partial<Record<string, readonly [owner: string, evidence: string]>>> = {
  A10020422: ['HL디앤아이한라', 'https://brand.hldni.com/sub/views/work/work_view?aidx=1ec66e01f0e6fb09f8e47baf99c1c3e'],
  A10022907: ['DL이앤씨', 'https://www.khba.or.kr/user/isale/isaleInfo.do?busiResuSeq=26&memSeq=1978-0069'],
  A10025010: ['현대건설', 'https://www.yna.co.kr/view/AKR20170918109400003'],
  A10025039: ['대우건설', 'https://www.ebn.co.kr/news/articleView.html?idxno=877733'],
  'catalog-65fbce84c68c2779a93d7b1d': ['한신공영', 'https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01272646592902008'],
  'catalog-3c52641af5fb62f9ebdca293': ['현대건설', 'https://kbland.kr/se/c/12582'],
};

export function aptBrandNameGrade(name: string, registeredBuilders?: string | null, id?: string): AptLocationGrade {
  const project = id ? reviewedProjectBuilders[id] : undefined;
  if (project) {
    const { rank } = rankedOwners.get(contractorNameKey(project[0]))!;
    return { grade: 5 - [3, 10, 20, 50].filter(limit => rank > limit).length, score: scoreAptContractorRank(rank), source: project[1] };
  }
  const compact = name.normalize('NFKC').toLowerCase().replace(/[\s·_.-]+/g, '');
  const uberfield = /^과천위버필드(?:아파트)?$/.test(compact);
  const builderNames = (uberfield ? 'SK건설,롯데건설' : registeredBuilders ?? '').split(/[,/·&]|\s+및\s+/);
  const consortium = [...new Set(builderNames.map(name => contractorNameKey(name)).filter(Boolean))]
    .map(key => rankedOwners.get(contractorNameKey(consortiumAliases[key] ?? key)))
    .filter(entry => entry !== undefined)
    .filter((entry, index, all) => all.indexOf(entry) === index)
    .sort((a, b) => a.rank - b.rank);
  if (consortium.length > 1) {
    const { rank } = consortium[0];
    return {
      grade: 5 - [3, 10, 20, 50].filter(limit => rank > limit).length,
      score: scoreAptContractorRank(rank),
      label: consortium.map(({ owner }) => owner).join('·') + ` 공동시공 · ${rank}위`,
      source: uberfield
        ? 'https://www.sujeong-gu.go.kr/dong_office/mobile/sub/content.asp?actionMode=view&cIdx=336&fboard=board_dong11&num=23922'
        : kaptSource,
      summary: '공동시공사 중 2026년 시공능력평가 상위 업체 기준',
    };
  }
  // For multiple named brands, use the best ranked one. A more specific
  // trademark takes precedence when two rules identify the same company.
  const matches = [...new Map(patterns.filter(([, , , re]) => re.test(compact))
    .reverse().map(pattern => [pattern[1], pattern])).values()].sort((a, b) => a[2] - b[2]);
  const first = matches[0];
  if (!first) {
    const legacy = reviewedLegacyBuilders[compact.replace(/아파트$/, '')];
    if (legacy) {
      const { owner, rank } = rankedOwners.get(contractorNameKey(legacy[0]))!;
      return {
        grade: 5 - [3, 10, 20, 50].filter(limit => rank > limit).length,
        score: scoreAptContractorRank(rank),
        label: `${owner} 시공 · ${rank}위`,
        source: legacy[1],
      };
    }
    const registered = consortium[0];
    if (registered) {
      const { owner, rank } = registered;
      return {
        grade: 5 - [3, 10, 20, 50].filter(limit => rank > limit).length,
        score: scoreAptContractorRank(rank),
        label: `${owner} 시공 · ${rank}위`,
        source: kaptSource,
        summary: '등록 시공사의 2026년 시공능력평가 기준',
      };
    }
    return { grade: 1, score: 0, label: '단지명·시공사 자료에서 확인된 브랜드 없음' };
  }
  const [brand, owner, rank] = first;
  return { grade: 5 - [3, 10, 20, 50].filter(limit => rank > limit).length,
    score: scoreAptContractorRank(rank), label: `${brand} · ${owner} · ${rank}위`, source,
    ...(matches.length > 1 ? { summary: '단지명에 확인된 여러 브랜드 중 시공능력평가 상위 브랜드 기준' } : {}),
  };
}
