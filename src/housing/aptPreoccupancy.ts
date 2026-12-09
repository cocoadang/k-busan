import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';

type Preoccupancy = { moveInMonth: string; asOf: string; source: string };
const confirmed: Readonly<Partial<Record<string, Preoccupancy>>> = {
  'catalog-3eb342de667d836b8744596a': {
    moveInMonth: '2027-02', asOf: '2026-11',
    source: 'https://xi.co.kr/cgr/aptconst?aptSeq=88&type=9',
  },
  'catalog-28d332097b302b33ffd531077': {
    moveInMonth: '2027-10', asOf: '2026-08',
    source: 'https://www.xn--ok1btg31o2se37ef3iiybo89b.kr/data/gongo02.pdf',
  },
  'catalog-a9acbd7896c008a2a0dd54bf': {
    moveInMonth: '2027-10', asOf: '2026-11',
    source: 'https://xi.co.kr/prestier-xi/aptconst?aptSeq=2551&type=9',
  },
};
export function aptKstMonth(now = Date.now()) {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 7);
}
export function aptPreoccupancyGrade(id: string, approvalDate: string | null | undefined,
  asOf = aptKstMonth()): AptLocationGrade | undefined {
  const known = Object.hasOwn(confirmed, id) ? confirmed[id] : undefined;
  if (!known || approvalDate || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(asOf)
    || asOf < known.asOf || asOf >= known.moveInMonth) return undefined;
  const [year, month] = known.moveInMonth.split('-');
  return {
    grade: 5, score: 10,
    label: `입주 전 · ${year}년 ${Number(month)}월 입주 예정`,
    source: known.source,
    summary: '공식 자료의 예정 입주 시기와 사업 현황을 확인해 적용했습니다. 사용승인일이 확정된 것은 아닙니다.',
  };
}
export function applyAptPreoccupancyGrade(grades: AptLocationGrade[], id: string,
  approvalDate: string | null | undefined, asOf?: string): AptLocationGrade[] {
  if (!grades[3] || readAptLocationScore(grades[3]) !== null) return grades;
  const early = aptPreoccupancyGrade(id, approvalDate, asOf);
  return early ? grades.map((g, i) => i === 3 ? early : g) : grades;
}
