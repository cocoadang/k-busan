import evidence from './aptReviewedSchoolRoutes.json';
import type { AptLocationGrade } from './aptLocationScores';

type SchoolRoute = { name: string; meters: number; approach: string; reference: string };
type Review = { routes: SchoolRoute[]; note: string };
const reviews: Readonly<Partial<Record<string, Review>>> = evidence.complexes;

export function reviewedAptSchoolGrade(id: string): AptLocationGrade | undefined {
  const review = reviews[id];
  if (!review?.routes.length) return undefined;
  // All reviewed routes have unverified lane counts. The applicable route with the greatest
  // distance gives the lower location score when a complex spans more than one school zone.
  const distance = Math.max(...review.routes.map(route => route.meters));
  const grade = Math.min(4, 5 - [200, 350, 500, 750].filter(limit => distance > limit).length);
  const schools = review.routes.map(route => route.name).join(' / ');
  return {
    grade,
    label: schools + ' · 보행망 ' + distance + 'm 추정 · 횡단 차로 미확인',
    summary: [...review.routes.map(route => route.name + ' ' + route.approach + ' 약 ' + route.meters + 'm'), review.note].join(' · '),
    source: evidence.schoolZones,
  };
}
