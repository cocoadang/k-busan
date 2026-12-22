import evidence from './aptSchoolCrossingReview.20261222.odbl.json';
import type { AptLocationGrade } from './aptLocationScores';

type Route = [
  school:string, metres:number, startKind:string, endKind:string, flags:string[],
  crossings:[node:number, road:number, lanes:number][], startNode:number, endNode:number, ways:number[],
];
const routes = evidence.records as unknown as Readonly<Partial<Record<string,Route>>>;
const validId = (value:number) => Number.isSafeInteger(value) && value > 0;

function eligible(grade:AptLocationGrade, school:string) {
  const label = grade.label ?? '';
  if (!grade.pending?.includes('횡단') || grade.crossings !== undefined || grade.adjacentSchool ||
    grade.schoolProximity || grade.schoolRouteReview || grade.distanceBasis === 'walk' ||
    /(?:횡단|교차)\s*(?:없음|\d+회)|등록 출입구 기준|단지 경계 연결로 기준/.test(label)) return false;
  if (grade.schoolAssignment && !grade.schoolAssignment.schools.includes(school)) return false;
  const destination = label.match(/(?:^| · )([가-힣]+초(?:등학교)?)(?= |$)/)?.[1];
  if (!destination || destination.replace(/등학교$/,'') !== school.replace(/등학교$/,'')) return false;
  return (grade.distanceBasis === 'boundary' && label.includes('직선거리')) ||
    (!grade.distanceBasis && label.includes('보행망') && label.includes('추정'));
}

/** Keep modelled intersections separate from the scored distance and verified crossing count.
 * Recheck the original destination too, before a later assignment can replace the old school. */
export function applyAptSchoolCrossingReview(
  id:string, grades:AptLocationGrade[], previous:AptLocationGrade = grades[5],
): AptLocationGrade[] {
  const route = Object.hasOwn(routes,id) ? routes[id] : undefined;
  if (!route) return grades;
  const [school, metres, startKind, endKind, flags, crossings, startNode, endNode, ways] = route;
  const grade = grades[5];
  if (!eligible(grade,school) || !eligible(previous,school) ||
    !validId(metres) || !startKind || !endKind || !validId(startNode) || !validId(endNode) ||
    startNode === endNode || !ways.length || !ways.every(validId) ||
    crossings.some(([node,road]) => !validId(node) || !validId(road))) return grades;

  // Nearby carriageways can merge into a single candidate in the graph. A sum of
  // lane values cannot be traced to one way, so suppress it on divided routes.
  const possibleCrossings = crossings.map(([node,road,lanes]) => ({
    node, road, ...(!flags.includes('divided') && validId(lanes) && lanes <= 12 ? {lanes} : {}),
  }));
  const next = grades.slice();
  next[5] = {
    ...grade, schoolRouteReview: {
      school, asOf:evidence.asOf, source:evidence.copyright, startNode, endNode,
      ...(startKind === 'point' ? {fromPoint:true} : {}),
      ...(possibleCrossings.length ? {possibleCrossings} : {}),
    },
  };
  return next;
}
