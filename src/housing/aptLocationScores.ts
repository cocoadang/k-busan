export const maxAptLocationScore = 10;

export type AptLocationGrade = {
  grade: number | null;
  score?: number | null;
  label?: string | null;
  source?: string;
  pending?: string;
  summary?: string;
  crossings?: number;
  adjacentSchool?: true;
  schoolProximity?: 'touch' | 'near-five' | 'near-five-road' | 'near-eight-reviewed' | 'near';
  distanceBasis?: "walk" | "boundary" | "boundary-touch" | "center";
  schoolDistanceMetres?: number;
  schoolMeasurement?: 'center-point'|'center-boundary'|'school-point'|'boundary'|'gate'|'walk';
  schoolDistanceReference?: 'nearest-in-zone-options' | 'assumed-complex-outline' | 'nearby-school' | 'touching-geometry';
  schoolAssignment?: {
    kind: 'confirmed' | 'directional' | 'joint' | 'temporary' | 'current_zone';
    schools: string[];
    title: string;
    asOf: string;
    source: string;
  };
  schoolRouteReview?: {
    school: string;
    asOf: string;
    source: string;
    startNode: number;
    endNode: number;
    fromPoint?: true;
    possibleCrossings?: {node: number; road: number; lanes?: number}[];
  };
  stationDistanceMetres?: number;
  stationOfficialReference?: string;
};

const contractorRanks = [1, 3, 5, 10, 15, 20, 30, 50, 75, 100];
const stationMeters = [150, 225, 300, 400, 500, 625, 750, 875, 1000, 1250];
const householdCounts = [300, 500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000];
const buildingYears = [2, 4, 6, 8, 10, 13, 16, 20, 25, 30];
const elevationMeters = [2.5, 5, 7.5, 10, 15, 20, 25, 30, 35, 45];
const schoolMeters = [100, 150, 200, 275, 350, 425, 500, 625, 750, 1000];
const schoolCrossingCeilings = [0, 2, 4, 6, 9, 10];
export const adjacentSchoolMeters = 200;

function scoreAtMost(value: number, thresholds: number[]) {
  return maxAptLocationScore - thresholds.filter(limit => value > limit).length;
}

export const scoreAptStationDistance = (metres: number) => scoreAtMost(metres, stationMeters);

export const scoreAptContractorRank = (rank: number) => scoreAtMost(rank, contractorRanks);

function measuredValue(label: string | null | undefined, pattern: RegExp) {
  const value = label?.match(pattern)?.[1];
  return value === undefined ? null : Number(value.replace(/,/g, ''));
}

const walkDistance = /(?:도보망?|보행망)\s+([\d,]+)\s*m\b/;
const stationDistance = /(?:^|(?:도보망?|보행망|직선거리)\s+)([\d,]+)\s*m\b/;

export function readAptLocationScore(metric: Pick<AptLocationGrade, 'grade' | 'score'>) {
  if (metric.score !== undefined) return metric.score;
  return metric.grade === null ? null : Math.round((metric.grade - 1) * maxAptLocationScore / 4);
}

function schoolScore(metric: AptLocationGrade) {
  if (metric.grade === null) return null;
  if (metric.schoolProximity === 'near-five' || metric.schoolProximity === 'near-eight-reviewed') return 10;
  if ((metric.schoolProximity === 'near' || metric.schoolProximity === 'near-five-road')) return 9;
  if (metric.distanceBasis === 'boundary-touch') return maxAptLocationScore;
  if (metric.adjacentSchool && metric.crossings === 0) return maxAptLocationScore;
  const walk = measuredValue(metric.label, walkDistance);
  const exactBoundary = (metric.distanceBasis === 'boundary' || metric.distanceBasis === 'center') ? metric.schoolDistanceMetres : undefined;
  const distance = exactBoundary !== undefined && Number.isFinite(exactBoundary) && exactBoundary >= 0
    ? exactBoundary : walk ?? measuredValue(metric.label, /직선거리\s+([\d,]+)\s*m\b/);
  const label = metric.label ?? '';
  const reportedCrossing = /차도 횡단 \d+회 확인|차도 (?:횡단|교차) 없음/.test(label);
  const verifiedCrossings = !metric.pending && !label.includes('경로 미확인')
    && (metric.crossings !== undefined || (reportedCrossing && !/추정|미확인/.test(label)));
  // Unknown or map-estimated crossing counts must not penalize a distance-only score.
  // Keep 9–10 available for routes with positive crossing evidence, not inferred proximity.
  if (distance === null) return verifiedCrossings ? readAptLocationScore(metric) : null;
  const score = scoreAtMost(distance, schoolMeters);
  if (!verifiedCrossings) return Math.min(score, 8);
  const oneRoad = metric.crossings === 1 || /차도 횡단 1회(?!\d) 확인/.test(label);
  const walking = walk !== null && !label.includes('단지 기준 경로 미확인');
  if (oneRoad && distance <= adjacentSchoolMeters) return walking ? 9 : Math.min(score, 8);
  const noCrossing = /차도 (?:횡단|교차) 없음/.test(label);
  if (noCrossing && metric.grade === 5 && distance <= 350) return Math.max(9, score);
  const assessedCrossings = noCrossing || /차도 횡단 \d+회|\d+회 횡단/.test(label);
  return Math.min(score, assessedCrossings ? schoolCrossingCeilings[metric.grade] : 8);
}

export function scoreAptLocation(grades: AptLocationGrade[], homes: number, age: number | null) {
  const rank = measuredValue(grades[0].label, /(?:^|·\s*)([\d,]+)위(?:\s|$)/);
  const stationExact = grades[1].stationDistanceMetres;
  const station = stationExact !== undefined && Number.isFinite(stationExact) && stationExact >= 0
    ? stationExact : measuredValue(grades[1].label, stationDistance);
  const elevation = measuredValue(grades[4].label, /고도차\s+([\d.]+)\s*m\b/);
  const scores = [
    grades[0].score !== undefined ? grades[0].score : rank === null
      ? (grades[0].grade === 1 ? 1 : readAptLocationScore(grades[0])) : scoreAptContractorRank(rank),
    grades[1].grade === null || station === null ? readAptLocationScore(grades[1]) : scoreAptStationDistance(station),
    householdCounts.filter(limit => homes >= limit).length,
    age === null ? readAptLocationScore(grades[3]) : scoreAtMost(age, buildingYears),
    elevation === null ? readAptLocationScore(grades[4]) : scoreAtMost(elevation, elevationMeters),
    schoolScore(grades[5]),
  ];
  return grades.map((metric, index) => ({ ...metric, score: scores[index] }));
}

