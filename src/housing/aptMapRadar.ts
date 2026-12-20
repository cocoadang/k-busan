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
  marketOnly?: boolean; grades: AptLocationGrade[];
};
export function aptMapRadar(complex: RadarComplex, year: number, options: {
  facts?: AptCatalogFacts; terrain?: AptLocationGrade; school?: AptCatalogMapExtras[1]; access?: AptHexAccess; asOf?: Date;
} = {}): AptLocationGrade[] {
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
  const inferred = access ? applyAptHexAccess(grades, access) : grades;
  const reviewed = applyAptSchoolProximity(inferred, complex.id);
  // Re-score only axes actually updated by a new access record. In particular,
  // keep explicit scores from a valid school boundary reference.
  const recalculated = scoreAptLocation(reviewed, complex.homes, null);
  return reviewed.map((grade, i) =>
    (i === 1 || i === 5) && grade !== grades[i] && grade.score === undefined ? recalculated[i] : grade);
}
