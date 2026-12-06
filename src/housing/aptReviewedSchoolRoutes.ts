import evidence from './aptReviewedSchoolRoutes.json';
import { adjacentSchoolMeters, type AptLocationGrade } from './aptLocationScores';

type SchoolRoute = {
  name: string;
  meters: number;
  approach: string;
  reference: string;
  crossings?: number;
  adjacent?: boolean;
};
type Review = { routes: SchoolRoute[]; note: string };
const reviews: Readonly<Partial<Record<string, Review>>> = evidence.complexes;

export function reviewedAptSchoolGrade(id: string): AptLocationGrade | undefined {
  const review = reviews[id];
  if (!review?.routes.length) return undefined;
  const byDistance = [...review.routes].sort((a, b) => a.meters - b.meters);
  const attached = byDistance.find(candidate => candidate.adjacent && candidate.crossings === 0);
  const route = attached ?? byDistance.find(candidate =>
    candidate.crossings === 1 && candidate.meters <= adjacentSchoolMeters) ?? byDistance[0];
  const distance = route.meters;
  const oneRoad = route.crossings === 1;
  const grade = Math.min(4, 5 - [200, 350, 500, 750].filter(limit => distance > limit).length);
  const schools = review.routes.map(route => route.name).join(' / ');
  return {
    grade: attached ? 5 : grade,
    label: schools + ' · 보행망 ' + distance + 'm 추정 · '
      + (attached ? '단지 인접 · 차도 횡단 없음' : oneRoad ? '차도 횡단 1회 확인' : '횡단 차로 미확인'),
    ...(attached && { crossings: 0, adjacentSchool: true as const }),
    ...(oneRoad && { crossings: 1 }),
    summary: [...review.routes.map(route => route.name + ' ' + route.approach + ' 약 ' + route.meters + 'm'), review.note].join(' · '),
    source: attached ? attached.reference : evidence.schoolZones,
  };
}
