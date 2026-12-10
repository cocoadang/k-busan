// Labels from the supplied comparison map. These are Apt search areas, not legal assets or
// copied scores. Cross-district scopes describe only identifiable neighborhoods; they do not
// pull in every complex in the surrounding city.
export const aptReferenceExpansion = [
  ['우면','서초구', [['서초구',['우면동']]]],
  // The supplied 청계 label is north of Cheonggyesan, by the Naegok housing district.
  ['청계','서초구', [['서초구',['신원동','내곡동']]]],
  ['독산','금천구', [['금천구',['독산동']]]],
  ['광명','광명시', [['광명시',['광명동']]]],
  ['철산','광명시', [['광명시',['철산동']]]],
  ['하안','광명시', [['광명시',['하안동']]]],
  ['일직','광명시', [['광명시',['일직동']]]],
  ['산본','군포시', [['군포시',['산본동']]]],
  ['고등','성남시 수정구', [['성남시 수정구',['고등동']]]],
  ['구성남','성남시 수정·중원구', [
    ['성남시 수정구',['신흥동','태평동','수진동','단대동','산성동','양지동','복정동']],
    ['성남시 중원구',['성남동','금광동','은행동','상대원동','하대원동','중앙동']],
  ]],
  ['태전','광주시', [['광주시',['태전동']]]],
  ['야탑','성남시 분당구', [['성남시 분당구',['야탑동']]]],
  ['이매','성남시 분당구', [['성남시 분당구',['이매동']]]],
  ['동판교','성남시 분당구', [['성남시 분당구',['백현동','삼평동']]]],
  ['서판교','성남시 분당구', [['성남시 분당구',['판교동','운중동']]]],
  ['서현','성남시 분당구', [['성남시 분당구',['서현동']]]],
  ['수내','성남시 분당구', [['성남시 분당구',['수내동']]]],
  ['분당','성남시 분당구', [['성남시 분당구',['분당동']]]],
  ['정자','성남시 분당구', [['성남시 분당구',['정자동']]]],
  ['미금','성남시 분당구', [['성남시 분당구',['금곡동']]]],
  ['오리','성남시 분당구', [['성남시 분당구',['구미동']]]],
  ['성복','용인시 수지구', [['용인시 수지구',['동천동','신봉동','성복동','상현동']]]],
  ['수지','용인시 수지구', [['용인시 수지구',['풍덕천동']]]],
  ['죽전','용인시 수지구', [['용인시 수지구',['죽전동']]]],
  ['광교','수원·용인', [['수원시 영통구',['이의동','하동']]]],
  ['영통','수원시 영통구', [['수원시 영통구',['영통동','망포동']]]],
  ['구동탄','화성시 동탄구', [['화성시 동탄구',['반송동','석우동','능동']]]],
  ['신동탄','화성시 동탄구', [['화성시 동탄구',['청계동','오산동','여울동','영천동','목동','산척동','송동','장지동','신동','방교동']]]],
  ['비산','안양시 동안구', [['안양시 동안구',['비산동']]]],
  ['평촌','안양시 동안구', [['안양시 동안구',['평촌동','호계동']]]],
  ['인덕원','안양·의왕', [['안양시 동안구',['관양동']],['의왕시',['포일동']]]],
  ['오전','의왕시·안양', [['의왕시',['오전동']]]],
  // Exact reviewed complex IDs only: keep unrelated 호계동 addresses in 평촌.
  ['호계','안양시 동안구', []],
  ['내손','의왕시', [['의왕시',['내손동']]]],
  ['의왕시청','의왕시', [['의왕시',['고천동']]]],
] as const;

const areaByAddress = new Map<string,string>();
for (const [name,,scopes] of aptReferenceExpansion) {
  for (const [district,dongs] of scopes) for (const dong of dongs) {
    const key = district+'/'+dong;
    if (areaByAddress.has(key)) throw Error('DUPLICATE_APT_LIVING_SCOPE: '+key);
    areaByAddress.set(key,name);
  }
}
const labels = new Set<string>(aptReferenceExpansion.map(([name])=>name));
export const isAptReferenceExpansion = (name:string) => labels.has(name);

export function aptExpansionLivingArea(district:string, dong:string, name?:string) {
  // Guanggyo spans municipal boundaries. In mixed neighborhoods, only verified
  // directory names with the new-town identity are assigned on this pass.
  if (name && name.startsWith('광교') && (
    (district==='수원시 영통구' && dong==='원천동') ||
    (district==='용인시 수지구' && dong==='상현동')
  )) return '광교';
  // The two neighboring Shinbundang stations are distinct living areas:
  // https://cppr.koti.re.kr/site/stnDetail?railwyId=RID241201000003&stnId=ST000024
  // https://cppr.koti.re.kr/site/stnDetail?railwyId=RID241201000003&stnId=ST000023
  // These verified southwest complexes sit by 성복역 despite the 풍덕천동 address.
  // Along with e편한세상 수지, the two 태영데시앙 sites are parcels 1183 and 1186.
  if (district==='용인시 수지구' && dong==='풍덕천동' &&
      /^(?:e편한세상수지|이편한세상수지|정자뜰마을태영데시앙[12]차|수지태영데시앙1차|태영데시앙2차)(?:아파트)?$/i.test(name?.replace(/\s+/g,'') ?? '')) return '성복';
  return areaByAddress.get(district+'/'+dong);
}
