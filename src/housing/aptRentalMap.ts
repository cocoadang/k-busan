import { aptOfficialComplexFacts } from './aptOfficialComplexFacts';

type RentalComplex = { id: string; details?: { rentalShare?: number | null } };
export type RentalMapLabel = '공공임대' | '임대단지';

export const aptRentalRecruitments = 'https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcView.do';

export const aptVerifiedPublicRental: Readonly<Partial<Record<string, {
  operator: string;
  buildings: number;
  source: string;
  notices: readonly { label: string; href: string }[];
}>>> = {
  A14276311: {
    operator: 'LH', buildings: 9,
    source: 'https://www.k-apt.go.kr/kaptinfo/kaptSimilarZoneList.do?kapt_code=A13204408&search_date=201501',
    notices: [
      {label:'행복주택 예비입주자 공고 (2026.08.19 · 접수 마감)',href:'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?aisTpCd=10&ccrCnntSysDsCd=03&mi=1026&panId=2015122300020605&uppAisTpCd=06'},
      {label:'영구임대 고령자복지주택 과거 공고',href:'https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcDetailView.do?pblancId=10352'},
    ],
  },
};

export function aptRentalMapLabel(complex: RentalComplex): RentalMapLabel | undefined {
  if ((aptOfficialComplexFacts(complex.id).rentalShare ?? complex.details?.rentalShare) !== 100) return;
  // Full rental tenure does not establish a public operator.
  return Object.hasOwn(aptVerifiedPublicRental,complex.id) ? '공공임대' : '임대단지';
}
