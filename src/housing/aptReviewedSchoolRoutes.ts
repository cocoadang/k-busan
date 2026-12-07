import evidence from './aptReviewedSchoolRoutes.json';
import { adjacentSchoolMeters, type AptLocationGrade } from './aptLocationScores';

type RouteEvidence = { name: string; approach: string; reference: string };
type DistanceRoute = RouteEvidence & { meters: number; adjacent?: false } & (
  { distanceKind?: 'walk'; crossings?: number } | { distanceKind: 'straight'; crossings?: never }
);
type AdjacentRoute = RouteEvidence & { meters?: number; crossings: 0; adjacent: true };
type Review = { routes: (DistanceRoute | AdjacentRoute)[]; note: string };
const reviews = evidence.complexes as Readonly<Partial<Record<string, Review>>>;

function measuredDistance(route: DistanceRoute | AdjacentRoute) {
  if (route.meters === undefined) return '';
  return 'distanceKind' in route && route.distanceKind === 'straight'
    ? ' · 직선거리 ' + route.meters + 'm'
    : ' · 보행망 ' + route.meters + 'm 추정';
}

export function reviewedAptSchoolGrade(id: string): AptLocationGrade | undefined {
  const review = reviews[id];
  if (!review?.routes.length) return undefined;

  // Repeated source rows should not repeat the evidence shown to the user.
  const routes = [...new Map(review.routes.map(route => [
    JSON.stringify([route.name, route.approach, route.reference, route.meters, route.crossings, route.adjacent, 'distanceKind' in route ? route.distanceKind : undefined]),
    route,
  ] as const)).values()];
  const note = [...new Set(review.note.trim().split(/(?<=[.!?])\s+/))].join(' ');
  const attached = routes.filter((route): route is AdjacentRoute =>
    route.adjacent === true && route.crossings === 0)
    .sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity))[0];
  const summary = [...routes.map(route =>
    route.name + ' ' + route.approach + (route.meters === undefined ? '' : ' 약 ' + route.meters + 'm')),
    note].join(' · ');
  if (attached) {
    return {
      grade: 5,
      label: attached.name + measuredDistance(attached) + ' · 단지 인접 · 차도 횡단 없음',
      crossings: 0,
      adjacentSchool: true,
      summary,
      source: attached.reference,
    };
  }

  const byDistance = routes.filter((route): route is DistanceRoute => !route.adjacent)
    .sort((a, b) => a.meters - b.meters);
  const route = byDistance.find(candidate => candidate.crossings === 1 && candidate.meters <= adjacentSchoolMeters)
    ?? byDistance.find(candidate => candidate.distanceKind !== 'straight') ?? byDistance[0];
  if (!route) return undefined;
  const distance = route.meters;
  const oneRoad = route.crossings === 1;
  const grade = Math.min(4, 5 - [200, 350, 500, 750].filter(limit => distance > limit).length);
  const schools = routes.map(candidate => candidate.name).join(' / ');
  return {
    grade,
    label: schools + measuredDistance(route) + ' · ' + (oneRoad ? '차도 횡단 1회 확인' : '횡단 차로 미확인'),
    ...(oneRoad && { crossings: 1 }),
    summary,
    source: route.distanceKind === 'straight' ? route.reference : evidence.schoolZones,
  };
}
