import { scoreAptContractorRank, type AptLocationGrade } from './aptLocationScores';
import verifiedRanks from './aptVerifiedContractorRanks.json';
import seoulContractors from './aptVerifiedSeoulContractors.json';

const source = 'https://www.molit.go.kr/USR/NEWS/dtl.jsp?id=95092271';
const hillstateRenewal = 'https://www.hdec.kr/FileContents/NewsPaperAttach/20201113/119316935765704704.pdf#page=10';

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
  ['호반베르디움', '호반건설', 12, /호반(?:베르디움|써밋|서밋|건설)/],
  ['DL건설', 'DL건설', 13, /dl건설|디엘건설/],
  ['엘리프', '계룡건설산업', 14, /엘리프|계룡건설/],
  ['서희스타힐스', '서희건설', 16, /서희(?:스타힐스|건설)/],
  ['제일풍경채', '제일건설', 17, /풍경채|제일건설/],
  ['우미린', '우미건설', 18, /우미린|우미건설/],
  ['더 플래티넘', '쌍용건설', 19, /쌍용(?:예가)?(?:더)?플래티넘|쌍용건설/],
  ['해링턴플레이스', '효성중공업', 20, /효성해링턴|효성중공업/],
  ['스위첸', 'KCC건설', 21, /스위첸|kcc건설|케이씨씨건설/],
  ['디에트르', '대방건설', 22, /디에트르|대방건설/],
  ['하늘채', '코오롱글로벌', 23, /하늘채|코오롱글로벌/],
  ['데시앙', '태영건설', 24, /데시앙|태영건설/],
  ['센트레빌', '동부건설', 25, /센트레빌|동부건설/],
  ['위브', '두산건설', 26, /위브|두산건설/],
  ['어울림', '금호건설', 27, /어울림|금호건설/],
  ['한라비발디', 'HL디앤아이한라', 28, /한라비발디|hl디앤아이한라|에이치엘디앤아이한라/],
  ['한신더휴', '한신공영', 29, /한신(?:더휴|공영)/],
  ['해모로', 'HJ중공업', 31, /해모로|haemoro|(?:hj|에이치제이|한진)중공업/],
  ['수자인', 'BS한양', 32, /수자인|bs한양|비에스한양/],
  ['펜테리움', '금강주택', 33, /펜테리움|금강주택/],
  ['반도유보라', '반도건설', 39, /유보라|반도건설/],
  ['대광로제비앙', '대광건영', 40, /대광(?:로제비앙|건영)/],
  ['경남아너스빌', '경남기업', 53, /경남아너스빌|경남기업/],
  ['동문굿모닝힐', '동문건설', 55, /동문(?:굿모닝힐|디이스트|건설)/],
  ['에일린의뜰', 'IS동서', 58, /에일린의뜰|아이에스동서|is동서/],
  ['파밀리에', '신동아건설', 62, /파밀리에|신동아건설/],
  ['휴먼빌', '일신건영', 68, /휴먼빌|일신건영/],
  ['중앙하이츠', 'CA이앤씨', 79, /중앙하이츠|(?:ca|씨에이)이앤씨/],
  ['예미지', '금성백조주택', 81, /예미지|금성백조주택/],
  ['협성휴포레', '협성건설', 288, /협성휴포레/],
];

const consortiumAliases: Readonly<Record<string, string>> = {
  sk건설: 'SK에코플랜트', 포스코건설: '포스코이앤씨', 대림산업: 'DL이앤씨',
  삼성건설: '삼성물산', 삼성물산주택부문: '삼성물산', 한화건설: '한화 건설부문',
  계룡건설: '계룡건설산업', 지에스건설: 'GS건설', 현대산업개발: 'HDC현대산업개발',
  에이치제이중공업: 'HJ중공업', 한진중공업: 'HJ중공업',
  한진중공업건설: 'HJ중공업', 한진중공업건설부문: 'HJ중공업',
  씨에이이앤씨: 'CA이앤씨',
};
const contractorNameKey = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/주식회사|\(주\)|^주\)|[\s().-]+/g, '').replace(/건설외(?:\d+개사)?$/, '건설');
const rankedOwners = new Map(patterns.map(([, owner, rank]) => [contractorNameKey(owner), { owner, rank }]));
const kaptSource = 'https://www.k-apt.go.kr/web/board/goKaptBasicExcelDownload.do';
const seoulSource = 'https://data.seoul.go.kr/dataList/OA-15818/S/1/datasetView.do';
const verifiedSeoulBuilders: Readonly<Partial<Record<string, readonly string[]>>> = seoulContractors;
const verifiedRankById = new Map<string, { owner: string; rank: number }>();
// Previously matched K-apt contractor records, cross-checked with the corrected 2026 토건 rankings.
for (const [owner, rank, ids] of verifiedRanks as [string, number, string[]][]) {
  for (const id of ids) {
    verifiedRankById.set(id.startsWith('A') ? id : 'catalog-' + id, { owner, rank });
  }
}

const earlierTrademarks = [
  ['삼성물산', /^삼성종합건설$/, 'https://www.secc.co.kr/ko/company/history'],
  ['HJ중공업', /한진(?:그랑빌|로즈힐)/, 'https://www.hjsc.co.kr/pcenter/press_release.asp?idx=1871&mode=view&serboardsort=1'],
  ['현대건설', /현대(?:\d+차)?홈타운/, 'https://www.hyundaimotorgroup.com/ko/amp/CONT0000000000001802'],
  ['현대엔지니어링', /엠코타운/, 'https://www.yna.co.kr/view/AKR20140917183600003'],
  ['한화 건설부문', /꿈에그린/, 'https://www.hwenc.co.kr/pr/newsroom/view.do?board_id=944&pageIndex=1'],
  ['쌍용건설', /쌍용예가(?!플래티넘)/, 'https://www.yna.co.kr/view/AKR20181017089500003'],
  ['대방건설', /대방노블랜드/, 'https://www.donga.com/news/amp/all/20210330/106149797/1'],
  ['한신공영', /한신(?:휴|休)플러스/, 'https://kind.krx.co.kr/external/2025/03/20/000855/20250320003769/11011.htm'],
] as const;

// World Meridian has been licensed to multiple builders. Its mark establishes
// brand presence without attributing the project to a ranked builder.
const worldMeridianSource = 'https://www.hankyung.com/article/202202039276i';
const reviewedFormerTrademarks: Readonly<Partial<Record<string, string>>> = {
  'catalog-fb0a25a36f966a37ac8ee614': 'https://www.segye.com/newsView/20090812001463',
  'catalog-69814b87d62929be5b925711': 'https://apt.hilite.co.kr/apt/A13406003/',
  'catalog-f5fe1acece67ceed18e9c35b': 'https://kbland.kr/se/c/1778',
  'catalog-c51bdf0e869a3598c9a8002f': 'https://apt.koreacharts.com/apt/A15286806/contents.html',
  'catalog-2d1712769a6cd8421f0c4a91': 'https://view.asiae.co.kr/article/2020061209374312510',
};

// Year bounds distinguish the documented former companies from similarly named registrants.
const closedContractors: Readonly<Partial<Record<string, readonly [lastYear: number, source: string]>>> = {
  벽산건설: [2014, 'https://www.seoul.co.kr/news/society/law/2014/04/16/20140416800161'],
  벽산개발: [2000, 'https://www.klca.or.kr/KLCADownload/eBook/P4032.pdf?Mode=PC#page=5'],
  우성건설: [2000, 'https://www.mk.co.kr/news/all/2427602'],
  동보건설: [2000, 'https://www.mk.co.kr/news/all/2427602'],
  삼익건설: [2000, 'https://www.fnnews.com/news/200011040518284474'],
  신화건설: [2000, 'https://www.khan.co.kr/article/200011171443531'],
};

const rankGrade = (rank: number) => 5 - [3, 10, 20, 50].filter(limit => rank > limit).length;
const earlierBrandScore = (rank: number) => Math.round(scoreAptContractorRank(rank) * 0.7);
const adjustedBrand = (score: number, evidence: string): AptLocationGrade => ({
  grade: 1 + Math.floor(score * 4 / 10), score, source: evidence,
});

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

// Separate parcel and approval records identify these older contractors.
const reviewedHistoricBuilders: Readonly<Partial<Record<string, readonly [owner: string, approval: string, evidence: string]>>> = {
  A15005603: ['삼성종합건설', '1984-04-14', seoulSource],
  A42984208: ['벽산건설,임광토건', '1999-08-30', 'https://www.hankyung.com/article/1997012201391'],
  'catalog-d51dfe7596fc8a2d9c2b8f44': ['삼성종합건설', '1984-04-14', seoulSource],
  'catalog-f7ca9356bb861c72f4bb46be': ['우성건설', '1986-09-25', 'https://apt.koreacharts.com/apt/A15086007/contents.html'],
  'catalog-e27e9a39080b8bef84db75d6': ['벽산건설', '1994-02-12', 'https://kbland.kr/se/c/403'],
  'catalog-309a005c2789235afddf0b67': ['벽산건설', '2000-06-30', 'https://kbland.kr/se/c/3520'],
  'catalog-1e08d374f84863000993c321': ['벽산건설', '1996-02-17', 'https://idsd.co.kr/result/01_view.php?num=12'],
  'catalog-09c83ffb5cd89f71c385f034': ['벽산건설', '1995-12-26', 'https://kbland.kr/se/c/296821'],
  'catalog-59c5b8752b9a98c9def21640': ['벽산건설', '1991-11-20', 'https://idsd.co.kr/result/01_view.php?num=9'],
  'catalog-88a3ca0d1d86b7e6369143d9': ['우성건설', '1992-07-30', 'https://kbland.kr/se/c/4784'],
  'catalog-e83e9856009013104c81772a': ['동보건설', '1995-04-07', 'https://kbland.kr/se/c/4188'],
  'catalog-b753aaddcd297739473df0a5': ['벽산건설', '2003-03-20', 'https://kbland.kr/se/c/855'],
  'catalog-591fa24c277a2f82f70c82ca': ['벽산건설', '2004-12-20', 'https://kbland.kr/se/c/13063'],
  'catalog-5d11af4a7c283e06a33ebbbd': ['벽산건설', '1997-12-12', 'https://kbland.kr/se/c/1270'],
  'catalog-c1bea24a55c72ec78c156d88': ['벽산건설', '1998-10-28', 'https://kbland.kr/se/c/930'],
  'catalog-774ddbbf4af0ff42a3f8b17a': ['벽산건설', '1998-11-05', 'https://www.knowingasset.com/app/land/house/1150010100102900000'],
  'catalog-3655d14a19f0d542a1fb1f39': ['벽산건설', '2003-06-20', 'https://www.knowingasset.com/app/land/house/1141011100104650000'],
  'catalog-cd59444e5d83943be2ce370e': ['벽산건설', '2006-09-25', 'https://kbland.kr/se/c/14549'],
  'catalog-258a642bb1e0d9b53b58ef01': ['벽산건설', '1998-06-01', 'https://kbland.kr/se/c/1143'],
  'catalog-62562a4c846362fe4d292e2a': ['벽산건설', '1999-09-21', 'https://www.aptdamoa.com/apt/A13922103/contents.html'],
  'catalog-b2785cbd79806112f70c646c': ['벽산건설', '1996-12-07', 'https://kbland.kr/se/c/2289'],
  'catalog-b3846059fac59f18bd46a145': ['대림산업,벽산건설', '1993-06-30', 'https://apt.koreacharts.com/apt/A13922903/contents.html'],
  'catalog-1b0e1a690be8d68eb56a769b': ['벽산건설', '2005-09-22', 'https://kbland.kr/se/c/13678'],
  'catalog-b36c06af941b42c9971586db': ['벽산건설,우남건설', '2010-06-24', 'https://apt.hilite.co.kr/apt/A41383130/'],
  'catalog-2596063ec7dd6140530d5f6f': ['벽산건설', '2002-10-31', 'https://kbland.kr/se/c/4228'],
  'catalog-e6d30bded5d24a3c53382e47': ['벽산건설,삼익건설,선경건설', '1994-05-27', 'https://kbland.kr/se/c/36524'],
  'catalog-0be6e5ed77f0fac0c3531f36': ['벽산건설', '1997-12-12', 'https://kbland.kr/se/c/296913'],
  'catalog-115e46f4b8bde45f1d076aa9': ['벽산건설,삼익건설', '1999-08-30', 'https://kbland.kr/se/c/3847'],
  'catalog-fea1cb71183e1a5f7eb5127a': ['벽산건설', '1989-07-18', 'https://kbland.kr/se/c/3475'],
  'catalog-5a6765275fbb05a64c724dff': ['벽산건설', '2007-04-30', 'https://aptsite.kr/apartment/25771'],
  'catalog-56658d0c309b30f285ba6feb': ['벽산건설', '1997-11-05', 'https://kbland.kr/se/c/20971'],
  'catalog-aedfa2dab66b94cc5d41a4de': ['벽산건설', '1994-02-24', 'https://apt.koreacharts.com/apt/A46392716/contents.html'],
  'catalog-2506ad7a44353fafb81fa743': ['벽산건설', '1997-09-27', 'https://kbland.kr/se/c/4176'],
  'catalog-f0297ed34b936f1dffec1d2a': ['벽산건설', '2006-03-29', 'https://kbland.kr/se/c/13982'],
  'catalog-f866654c3597d29dafc32d9d': ['벽산개발', '1997-09-02', 'https://www.knowingasset.com/app/land/house/4146510200108320001'],
  'catalog-17a0504234db7277d83d00b7': ['벽산개발', '1992-05-30', 'https://apt.koreacharts.com/apt/A43173304/contents.html'],
  'catalog-c3c616a0fcdb7cc94dc9edfe': ['벽산개발,이연건설', '2000-05-15', 'https://kbland.kr/se/c/1754'],
};

export function aptBrandNameGrade(name: string, registeredBuilders?: string | null, id?: string,
  approvalDate?: string | null): AptLocationGrade {
  const compact = name.normalize('NFKC').toLowerCase().replace(/[\s·_.-]+/g, '');
  const year = approvalDate && /^\d{4}-\d{2}-\d{2}$/.test(approvalDate) ? Number(approvalDate.slice(0, 4)) : undefined;
  const earlyHillstate = year !== undefined && year < 2019 && /힐스테이트|hillstate/.test(compact);
  const uberfield = /^과천위버필드(?:아파트)?$/.test(compact);
  const verified = id ? verifiedRankById.get(id) : undefined;
  const historicReview = id ? reviewedHistoricBuilders[id] : undefined;
  const archivedBuilder = historicReview && historicReview[1] === approvalDate ? historicReview : undefined;
  const seoulRecord = id ? verifiedSeoulBuilders[id] : undefined;
  const seoulBuilder = seoulRecord && seoulRecord[1] === approvalDate ? seoulRecord[0] : undefined;
  const suppliedBuilder = registeredBuilders?.trim();
  const builder = archivedBuilder?.[0] || suppliedBuilder || verified?.owner || seoulBuilder || '';
  const builderSource = archivedBuilder?.[2] ?? (suppliedBuilder || verified || !seoulBuilder ? kaptSource : seoulSource);
  const builderNames = (uberfield ? 'SK건설,롯데건설' : builder).split(/[,/·&]|\s+및\s+/);
  const builderKeys = [...new Set(builderNames.map(contractorNameKey).filter(Boolean))];
  const legacyNames = earlierTrademarks.filter(([owner, pattern]) => {
    if (owner === '삼성물산') {
      return year !== undefined && year <= 1995 && builderKeys.some(key => pattern.test(key));
    }
    return pattern.test(compact) || (owner === '현대건설' && builderKeys.includes(owner) && /홈타운/.test(compact));
  });
  const scoreFor = (owner: string, rank: number) => {
    const legacy = legacyNames.find(([legacyOwner]) => owner === legacyOwner);
    if (legacy) return adjustedBrand(earlierBrandScore(rank), legacy[2]);
    if (earlyHillstate && /^(현대건설|현대엔지니어링)$/.test(owner)) {
      return adjustedBrand(scoreAptContractorRank(rank) - 1, hillstateRenewal);
    }
    return undefined;
  };
  const project = id ? reviewedProjectBuilders[id] : undefined;
  if (project) {
    const { rank } = rankedOwners.get(contractorNameKey(project[0]))!;
    return scoreFor(project[0], rank)
      ?? { grade: rankGrade(rank), score: scoreAptContractorRank(rank), source: project[1] };
  }
  const consortium = builderKeys
    .map(key => rankedOwners.get(contractorNameKey(consortiumAliases[key] ?? key)))
    .filter(entry => entry !== undefined)
    .filter((entry, index, all) => all.indexOf(entry) === index)
    .sort((a, b) => a.rank - b.rank);
  if (consortium.length > 1 && legacyNames.length === 0 && !earlyHillstate) {
    const { rank } = consortium[0];
    return {
      grade: rankGrade(rank),
      score: scoreAptContractorRank(rank),
      label: consortium.map(({ owner }) => owner).join('·') + ` 공동시공 · ${rank}위`,
      source: uberfield
        ? 'https://www.sujeong-gu.go.kr/dong_office/mobile/sub/content.asp?actionMode=view&cIdx=336&fboard=board_dong11&num=23922'
        : builderSource,
      summary: '공동시공사 중 2026년 시공능력평가 상위 업체 기준',
    };
  }
  // For multiple named brands, use the best ranked one. A more specific
  // trademark takes precedence when two rules identify the same company.
  const matches = [...new Map(patterns.filter(([, , , re]) => re.test(compact))
    .reverse().map(pattern => [pattern[1], pattern])).values()];
  const namedScores = matches.map(([brand, owner, rank]) => ({
    owner, rank, result: scoreFor(owner, rank) ?? {
      grade: rankGrade(rank), score: scoreAptContractorRank(rank), label: `${brand} · ${owner} · ${rank}위`,
      source: owner === '협성건설' ? 'https://www.cak.or.kr/download.do?uuid=3f3883eb-ff28-498a-b021-73cc2456ff9b.xlsx' : source,
    },
  }));
  for (const [owner] of legacyNames) {
    if (namedScores.some(entry => entry.owner === owner)) continue;
    const { rank } = rankedOwners.get(contractorNameKey(owner))!;
    namedScores.push({ owner, rank, result: scoreFor(owner, rank)! });
  }
  namedScores.sort((a, b) => b.result.score! - a.result.score! || a.rank - b.rank);
  const first = namedScores[0];
  if (!first) {
    const legacy = reviewedLegacyBuilders[compact.replace(/아파트$/, '')];
    if (legacy) {
      const { owner, rank } = rankedOwners.get(contractorNameKey(legacy[0]))!;
      return {
        grade: rankGrade(rank),
        score: scoreAptContractorRank(rank),
        label: `${owner} 시공 · ${rank}위`,
        source: legacy[1],
      };
    }
    const registered = consortium[0];
    if (registered) {
      const { owner, rank } = registered;
      return {
        grade: rankGrade(rank),
        score: scoreAptContractorRank(rank),
        label: `${owner} 시공 · ${rank}위`,
        source: builderSource,
        summary: '등록 시공사의 2026년 시공능력평가 기준',
      };
    }
    const historic = builderKeys.map(key => closedContractors[key]).find(entry =>
      entry !== undefined && year !== undefined && year <= entry[0]);
    if (historic) return adjustedBrand(1, builderSource === kaptSource ? historic[1] : builderSource);
    if (verified && builderKeys.includes(contractorNameKey(verified.owner))) {
      const { owner, rank } = verified;
      return {
        grade: rankGrade(rank), score: scoreAptContractorRank(rank),
        label: `${owner} 시공 · ${rank}위`, source: kaptSource,
        summary: '등록 시공사의 2026년 시공능력평가 기준',
      };
    }
    // Match the former trademark and period, not today's namesake contractors.
    if (year && year <= 2014 && (/성원상떼(?:빌|레이크뷰)/.test(compact) ||
      (id === 'catalog-3b7333936d310ae4273acd33' && year === 2006 && /동작상떼빌/.test(compact)))) {
      return {...adjustedBrand(1,'https://www.bizhankook.com/articles/2391.html'),label:'성원건설 · 옛 상떼 브랜드'};
    }
    const brandEvidence = (id ? reviewedFormerTrademarks[id] : undefined)
      ?? (/월드메르디앙/.test(compact) ? worldMeridianSource : undefined);
    if (brandEvidence) return adjustedBrand(1, brandEvidence);
    return { grade: 1, score: 0, label: '단지명·시공사 자료에서 확인된 브랜드 없음' };
  }
  if (namedScores.length > 1 && first.result.label) {
    return { ...first.result, summary: '단지명에 확인된 여러 브랜드 중 점수가 높은 브랜드 기준' };
  }
  return first.result;
}
