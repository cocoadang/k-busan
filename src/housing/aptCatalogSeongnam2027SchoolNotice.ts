import type { AptSchoolEnrollmentNotice } from './aptSchoolEnrollmentNotice';

export const seongnam2027SchoolNoticeUrl = 'https://www.goesn.kr/goesn/na/ntt/selectNttInfo.do?bbsId=17768&mi=23444&nttSn=1972042';
const worksheet = 'https://goesn.kr/upload/goesn/na/bbs_17768/2026/11/8f548558-55d9-4c83-82a9-345157e4192f.xlsx';
type Evidence = readonly [name:string, address:string, homes:number, schoolId:string, school:string, worksheetRow:number];

/** Named or explicitly grouped estates in the 2027-03-01 classification sheet
 * independently matched to a full, single-zone official 2026 footprint witness.
 * No distance or score is derived from the zone. Alpha 1's conflict is handled
 * separately; the nearby 푸르지오그랑블 was not found under its exact name here.
 */
const matches: Readonly<Partial<Record<string,Evidence>>> = {
  "catalog-042492df51741fe6c0e7e863": ["봇들마을8단지","경기도 성남시 분당구 동판교로 153 (삼평동 742)",447,"B000003743","보평초등학교",68],
  "catalog-06725136f7db14613c1632ef": ["탑마을대우아파트","경기도 성남시 분당구 판교로 421 (야탑동)",654,"B000003753","성남매송초등학교",98],
  "catalog-1038496135c545adcf57f729": ["산운마을14단지경남아너스빌아파트","경기도 성남시 분당구 판교원로82번길 60 (운중동)",492,"B000003747","산운초등학교",80],
  "catalog-1e919067ebbcf599f1e6c236": ["효자촌(현대)","경기도 성남시 분당구 분당로201번길 17",710,"B000003758","서당초등학교",89],
  "catalog-34ab74455c5a68975a382c54": ["이매촌청구","경기도 성남시 분당구 양현로94번길 29 (이매동)",710,"B000003740","안말초등학교",175],
  "catalog-363f79b7db6549153033b23d": ["산성역자이푸르지오3단지","경기도 성남시 수정구 희망로 531 (신흥동)",840,"B000003713","성남북초등학교",106],
  "catalog-3ef9ad13b11e28dc617bc8b5": ["이매촌삼환","경기도 성남시 분당구 양현로 220 (이매동)",572,"B000003769","하탑초등학교",240],
  "catalog-464a0da1df25049941072417": ["백현마을2단지","경기도 성남시 분당구 동판교로 122 (백현동 545)",772,"B000003743","보평초등학교",67],
  "catalog-485a9785cf22ce370652f5bf": ["이매촌진흥","경기도 성남시 분당구 양현로 138 (이매동)",828,"B000003763","이매초등학교",206],
  "catalog-4f99483ac50b7beee7799446": ["더샵 분당파크리버","경기도 성남시 분당구 돌마로 171",506,"B000003749","청솔초등학교",220],
  "catalog-5bf75a94dc94fc8ea5adffc6": ["산운마을10단지(대광로제비앙)","경기도 성남시 분당구 판교원로81번길 15 (운중동)",257,"B000003747","산운초등학교",80],
  "catalog-64d083b9f93d4a4bf9ed690b": ["까치마을3단지신원","경기도 성남시 분당구 미금로 177",882,"B000003754","성남미금초등학교",101],
  "catalog-76e820cfd14d0dc5a1a9d79e": ["양지마을3단지금호","경기도 성남시 분당구 내정로 151",414,"B000003738","초림초등학교",224],
  "catalog-7f81596b40234136a609a91a": ["판교밸리 호반써밋","경기도 성남시 수정구 고등로 34 (고등동)",768,"B000003711","왕남초등학교",192],
  "catalog-9ed99a8655b7f7606ad150c9": ["백현마을5단지(주공)","경기도 성남시 분당구 판교역로 102 (백현동)",584,"B000003746","신백현초등학교",172],
  "catalog-a366663a8276ef94d810ca74": ["판교밸리 제일풍경채","경기도 성남시 수정구 고등공원로 19 (고등동)",543,"B000003711","왕남초등학교",192],
  "catalog-a3ba7b12c25d82260c2642ca": ["봇들마을9단지","경기도 성남시 분당구 동판교로 156 (삼평동 744)",850,"B000003743","보평초등학교",68],
  "catalog-a8afbd8fbee1fee5b08a5e18": ["판교알파리움2단지","경기도 성남분당구 백현동 530",514,"B000003746","신백현초등학교",172],
  "catalog-aa59aef395c56404a4c6eb7c": ["양지마을2단지청구","경기도 성남시 분당구 내정로 185",768,"B000003738","초림초등학교",224],
  "catalog-b459d74bbad049433d2758a8": ["까치마을1단지대우롯데선경","경기도 성남시 분당구 미금로 184",976,"B000003754","성남미금초등학교",101],
  "catalog-ce233c5cd74b93996561fa71": ["산운마을9단지(대방노블랜드)","경기도 성남시 분당구 산운로 126 (운중동)",266,"B000003748","운중초등학교",195],
  "catalog-d59e00e7dd8baf43e995d59e": ["금곡청솔마을성원","경기도 성남시 분당구 미금로 251 (금곡동 143)",454,"B000003749","청솔초등학교",219],
  "catalog-e15a6d39f857a8318bb46fae": ["까치마을2단지주공아파트","경기도 성남시 분당구 미금일로 22 (구미동)",768,"B000003754","성남미금초등학교",101],
  "catalog-e2ddd16e3b4100c1e81c079a": ["판교밸리포레자이","경기도 성남시 수정구 고등로 33 (고등동)",603,"B000003711","왕남초등학교",192],
  "catalog-e30fda3b1d3b4dc050eceb2f": ["신흥역하늘채랜더스원3단지","경기도 성남시 중원구 광명로 206 (중앙동)",400,"B000003734","성남제일초등학교",146],
  "catalog-eb90c76bb06d03403a07e642": ["금곡청솔마을대원","경기도 성남시 분당구 미금로 215",820,"B000003749","청솔초등학교",219],
  "catalog-ed78c49d69c46d7835adb94c": ["산운마을11단지판교포레라움아파트","경기도 성남시 분당구 판교원로 68 (운중동)",504,"B000003747","산운초등학교",80],
  "catalog-f18b53877dc3747472872049": ["봇들마을7단지","경기도 성남시 분당구 동판교로 155 (삼평동)",585,"B000003743","보평초등학교",68],
  "catalog-f7b5c9ec64a3b81a954c0996": ["양지마을1단지금호","경기도 성남시 분당구 수내로 74",918,"B000003738","초림초등학교",224],
};

export function aptCatalogSeongnam2027SchoolNotice(id:string, name:string, address:string, homes:number): AptSchoolEnrollmentNotice | undefined {
  const entry = Object.hasOwn(matches,id) ? matches[id] : undefined;
  if (!entry || entry[0]!==name || entry[1]!==address || entry[2]!==homes) return undefined;
  return {
    academicYear:2027, confirmedAcademicYears:[2027], publishedOn:'2026-11-27', noticeNumber:'게시물 1972042',
    noticeUrl:seongnam2027SchoolNoticeUrl, addressJoinUrl:worksheet,
    addressJoinReference:`2027학년도 초등학교 통학구역(2027.03.01.) ${entry[5]}행`,
    coverage:'whole-verified-compound', assignmentOnly:true,
    school:{id:entry[3],name:entry[4]},
  };
}
