import { aptCatalogLocationGrades, type AptCatalogFacts } from './aptCatalogFacts';
import { aptCatalogSchoolBoundaryGrade, type AptCatalogMapExtras } from './aptCatalogMapDetails';
import { useSupplementalAptTerrain } from './aptCatalogTerrain';
import { applyAptHexAccess, type AptHexAccess } from './aptHexAccess';
import { readAptLocationScore, scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import { mixedTenureHouseholds } from './aptMixedTenure';
import { applyAptSchoolProximity } from './aptSchoolProximity';

import { aptReviewedConstruction } from './aptReviewedConstruction';

type RadarComplex = {
  id: string; name: string; homes: number; approvalDate?: string | null;
  marketOnly?: boolean; unifiedGrades?: boolean; grades: AptLocationGrade[];
};
export function aptMapRadar(complex: RadarComplex, year: number, options: {
  facts?: AptCatalogFacts; terrain?: AptLocationGrade; school?: AptCatalogMapExtras[1]; access?: AptHexAccess; asOf?: Date;
} = {}): AptLocationGrade[] {
  // A late tile or an older browser cache must not override the server's search scores.
  if (complex.unifiedGrades && complex.grades.length === 6) return complex.grades;
  const { facts, terrain, school, access, asOf } = options;
  const base = complex.marketOnly
    ? aptCatalogLocationGrades(
      mixedTenureHouseholds(complex.id)?.homes ?? facts?.[5] ?? null,
      facts?.[6] ?? null, year, facts?.[0] ?? complex.name, complex.id,
    )
    : complex.grades;

  // The market directory also carries already sourced grades for supplemental
  // complexes. A missing facts shard must not erase them during rendering.
  const grades = base.map((grade, i) => {
    const original = complex.grades[i];
    if (i === 0 && original && readAptLocationScore(original) !== null) return original;
    if (i===5 && original?.schoolDistanceReference) return original;
    if (original && readAptLocationScore(grade) === null && readAptLocationScore(original) !== null) return original;
    return grade;
  });
  const construction = complex.marketOnly ? aptReviewedConstruction({
    ...complex, approvalDate:complex.approvalDate || facts?.[6],
  }, asOf) : undefined;
  if (construction && readAptLocationScore(grades[3]) === null) {
    grades[3] = {grade:null, score:10, label:'입주 전 신축 · ' + construction.label, source:construction.reference};
  }
  if (complex.marketOnly && school && readAptLocationScore(grades[5]) === null) {
    grades[5] = aptCatalogSchoolBoundaryGrade(school) ?? grades[5];
  }
  grades[4] = useSupplementalAptTerrain(grades[4], terrain);
  if (!complex.marketOnly) return grades;
  // A server-reviewed assigned school distance must not be replaced by an
  // older map-only boundary seed. A grounded walk remains eligible.
  const rankedSchoolDistance = (grades[5].distanceBasis === 'boundary' || grades[5].distanceBasis === 'center') &&
    grades[5].schoolDistanceMetres !== undefined && grades[5] === complex.grades[5];
  const schoolName = (name?: string | null) => name?.split(' · ')[0].replace(/초등학교$/, '초').replace(/\s/g,'');
  const knownSchoolWalk = access?.school?.[3] === 'walk'
    && (grades[5].distanceBasis !== 'center' || schoolName(access.school[0]) === schoolName(grades[5].label));
  const schoolAccess = grades[5].schoolDistanceReference || (rankedSchoolDistance && !knownSchoolWalk) ? undefined : access?.school;
  const reviewedStationWalk = access?.station?.[3] === 'walk'
    && /^https:\/\/map\.kakao\.com\/\?map_type=TYPE_MAP&target=walk&rt=[\d%,]+&/.test(access.station[5] ?? '');
  const stationAccess = grades[1].stationDistanceMetres !== undefined && grades[1] === complex.grades[1]
    && (grades[1].distanceBasis === 'boundary' || grades[1].distanceBasis === 'center' && !reviewedStationWalk)
    ? undefined : access?.station;
  const inferred = access ? applyAptHexAccess(grades, { ...access, station:stationAccess, school:schoolAccess }) : grades;
  const reviewed = applyAptSchoolProximity(inferred, complex.id);
  if (grades[5].schoolDistanceReference) reviewed[5] = grades[5];
  // Older proximity-only geometry does not establish the assigned school or
  // crossings. Keep explicit user-reviewed or road-verified evidence eligible.
  if (!grades[5].schoolDistanceReference && rankedSchoolDistance && reviewed[5] !== inferred[5] &&
    reviewed[5].schoolProximity !== 'near-eight-reviewed' && reviewed[5].schoolProximity !== 'near-five-road') {
    reviewed[5] = inferred[5];
  }
  // Re-score only axes actually updated by a new access record. In particular,
  // keep explicit scores from a valid school boundary reference.
  const recalculated = scoreAptLocation(reviewed, complex.homes, null);
  return reviewed.map((grade, i) =>
    (i === 1 || i === 5) && grade !== grades[i] && grade.score === undefined ? recalculated[i] : grade);
}
