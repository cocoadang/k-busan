import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';
export const hwaseong2027SchoolNoticeUrl = 'https://www.goehs.kr/goehs/na/ntt/selectNttInfo.do?bbsId=9826&mi=21960&nttSn=1328744';
const registry = 'https://www.hscity.go.kr/www/user/bbs/BD_selectBbs.do?q_bbsCode=1183&q_bbscttSn=20261215150113883';
type Evidence = readonly [name:string,address:string,homes:number,schoolId:string,school:string,registryRow:number,noticeRows:readonly number[],apartmentBuildings:readonly number[]|null,zone:string,addressJoinOverride?:string];
const matches: Readonly<Partial<Record<string,Evidence>>> = {
  "catalog-5e40fc484ca774c66b0e045a": ["솔빛마을신도브래뉴","경기도 화성시 동탄구 동탄반석로 70 (반송동)",584,"B000004167","솔빛초등학교",74,[732],[431,432,433,434,435,436,437,438],"화성시 조례 제2558호 별표1 동탄2동 3통 1~8반 (반송동 134, 431~438동)","https://www.jachilaw.com/common/lawview.asp?group=GG-HS2&FileName=1-08-02-00-101-20260227"],
  "catalog-18c3847a0058ca3b2d195f93": ["시범한빛마을한화꿈에그린","경기도 화성시 동탄구 동탄시범한빛길 10 (반송동)",534,"B000004169","석우초등학교",70,[629],null,"동탄1동 4통"],
  "catalog-a4e53e69ede680c54a207493": ["동탄역 린스트라우스","경기도 화성시 동탄구 동탄역로 102 (여울동)",617,"B000024674","화성청계초등학교",254,[1592],[101,102,103],"동탄6동 여울13통 / C12블록"],
  "catalog-a77e9bb1aa1177f369a66bde": ["시범다은마을우남퍼스트빌","경기도 화성시 동탄구 동탄중앙로 171 (반송동)",610,"B000004171","화성금곡초등학교",69,[1467],null,"동탄1동 11통"],
  "catalog-ccc3bad252e374e230e41690": ["솔빛마을쌍용예가","경기도 화성시 동탄구 동탄반석로 71 (반송동)",938,"B000004167","솔빛초등학교",73,[733,734],[441,442,443,444,445,446,447,448,449,450,451,452,453,454],"동탄2동 4~5통"],
  "catalog-eb4e71791459f42194d2d62e": ["동탄역 반도유보라 아이비파크7.0 아파트","경기도 화성시 동탄구 동탄광역환승로 63 (여울동)",710,"B000024655","치동초등학교",258,[1296],[101,102,103,104],"동탄6동 여울10통 / C5블록 (공고의 주소별 범위는 101~105동)"],
  "catalog-9e4f36d61c3ae69716f8dfd8": ["동탄역 시범 더샵 센트럴시티","경기도 화성시 동탄구 동탄대로시범길 19",874,"B000024674","화성청계초등학교",302,[1586],[1401,1402,1403,1404,1405,1406,1407,1408],"동탄4동 청계10통 / A102블록"],
};

export function aptCatalogHwaseong2027SchoolNotice(id:string,name:string,address:string,homes:number): AptSchoolEnrollmentNotice | undefined {
  const match = Object.hasOwn(matches,id) ? matches[id] : undefined;
  if (!match || match[0]!==name || match[1]!==address || match[2]!==homes) return undefined;
  const buildings=match[7];
  return {
    academicYear:2027, confirmedAcademicYears:[2027], publishedOn:'2026-11-24', noticeNumber:'제2026-494호',
    noticeUrl:hwaseong2027SchoolNoticeUrl, addressJoinUrl:match[9] ?? registry,
    addressJoinReference:`화성시 공동주택 현황(2026.12.1.) 의무관리단지 ${match[5]}행 / 통학구역 붙임4 ${match[6].join('·')}행 / ${match[8]}`,
    assignmentOnly:true, school:{id:match[3],name:match[4]},
    ...(buildings ? {coverage:'residential-buildings',buildings} as const : {coverage:'whole-verified-compound'} as const),
  };
}
