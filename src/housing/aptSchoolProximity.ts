import geometry from './aptSchoolProximity.20261209.json';
import type { AptLocationGrade } from './aptLocationScores';

type Evidence = [name: string, metres: number, campus: string, kind: 'touch' | 'near-five' | 'near'];
const measured = geometry as unknown as Readonly<Partial<Record<string, Evidence>>>;

export function schoolProximityGrade(evidence: Evidence | undefined): AptLocationGrade | undefined {
  if (!evidence) return;
  const [name, metres, campus, kind] = evidence;
  if (!name || !/^(?:way|relation)\/\d+$/.test(campus) || !Number.isFinite(metres)) return;
  const touching = kind === 'touch' && metres === 0;
  const close = kind === 'near-five' && metres > 0 && metres <= 5;
  if (!touching && !close && !(kind === 'near' && metres > 5 && metres < 10)) return;
  const distance = metres.toLocaleString('ko-KR',{maximumFractionDigits:2});
  return {
    grade: 5,
    score: touching || close ? 10 : 9,
    distanceBasis: touching ? 'boundary-touch' : 'boundary',
    schoolProximity: kind,
    label: `${name} · ${touching ? '단지 경계와 맞닿음' : '경계 직선거리 ' + (metres < 0.01 ? '0.01m 미만' : Number(distance) >= 10 ? '10m 미만' : distance + 'm')} · © OpenStreetMap contributors`,
    source: 'https://www.openstreetmap.org/' + campus,
    summary: touching ? '한 곳 이상의 초등학교 경계와 맞닿습니다. 배정 학교나 통학로 확인과는 별개입니다.'
      : close ? '초등학교 경계와의 직선거리가 5m 이하입니다. 학교 배정이나 통학로 확인과는 별개입니다.'
      : '배정된 초등학교 경계 기준입니다. 실제 통학로나 차도 횡단 여부와는 별개입니다.',
  };
}

export function applyAptSchoolProximity(grades: AptLocationGrade[], id: string): AptLocationGrade[] {
  const school=schoolProximityGrade(Object.hasOwn(measured,id) ? measured[id] : undefined);
  return school ? grades.map((grade,index)=>index===5 ? school : grade) : grades;
}
