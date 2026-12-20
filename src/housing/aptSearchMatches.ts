import { aptSearchSales, isNewerAptSale, type Sale } from './aptBudgetSales';
import { aptPriorityBreakdown, aptRankingHexAxisCount, validAptRankingAxisScore, isKoreanPoint, rankingAptCommuteScore, verifiedAptCommuteScore, type AptCoordinates, type AptWorkplace, type AptRecommendationTiers } from './aptWorkplaceRanking';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';

import { aptCommutePlanner, type AptTransitNetwork, type AptCommute } from './aptTransitRouting';

export type SearchQuery = { minimum: number; maximum: number; workplaces: { number: number; place: AptWorkplace }[] };

/** 억 원 text to integer 만원; blank means no cap. */
export function parseAptPurchaseCap(input: string): number | null {
  const value = input.trim();
  if (!value) return Infinity;
  if (!/^(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/.test(value)) return null;
  const amount = Math.round(Number(value) * 10_000);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function estimateAptMortgage(principal: number, annualRate: number, years: number) {
  if (!Number.isSafeInteger(principal) || principal <= 0 || !Number.isFinite(annualRate)
    || annualRate < 0 || annualRate > 100 || !Number.isInteger(years) || years < 1 || years > 50) return null;
  const months = years * 12;
  const rate = annualRate / 1200;
  const monthly = rate === 0 ? principal / months : principal * rate / -Math.expm1(-months * Math.log1p(rate));
  return { monthly, totalInterest: Math.max(0, monthly * months - principal) };
}

export type AptUnitType = { area: number; rooms: number };
type SearchableComplex = {
  id: string;
  name: string;
  coordinates?: [number, number];
  grades: Pick<AptLocationGrade, 'grade' | 'score' | 'pending'>[];
};

export type AptSearchFeed<T> = { directory: T[]; prices: Record<string, Sale[]>; fallbackPrices?: Record<string, Sale> };

// Pack the existing provider's origin budget without treating the center as an entrance.
export function aptMeasuredOriginGroups(complexes: { coordinates: AptCoordinates; routeEntrances?: AptCoordinates[] }[]) {
  let extraOrigins = 24 - complexes.length;
  return complexes.map(({ coordinates, routeEntrances }) => {
    if (routeEntrances?.length && routeEntrances.length - 1 <= extraOrigins) {
      extraOrigins -= routeEntrances.length - 1;
      return { points: routeEntrances, centerFallback: false };
    }
    return { points: [coordinates], centerFallback: true };
  });
}

export function findAptMatches<T extends SearchableComplex>(
  query: SearchQuery,
  feed: AptSearchFeed<T> | null,
  network?: AptTransitNetwork | null,
  measured?: ReadonlyMap<string, (AptCommute | null)[]>,
  tiers?: AptRecommendationTiers,
) {
  if (!feed) return [];
  const offices = query.workplaces.map(({ place }) => place.coordinates);
  const plan = offices.length && network ? aptCommutePlanner(network, offices) : null;
  const candidates = feed.directory.flatMap(complex => {
    const byArea = new Map<number, Sale>();
    for (const sale of aptSearchSales(complex.id, feed.prices[complex.id] ?? [])) {
      const area = sale[1];
      const prior = byArea.get(area);
      if (!prior || isNewerAptSale(sale, prior)) byArea.set(area, sale);
    }
    const fallback = byArea.size === 0 ? feed.fallbackPrices?.[complex.id] : undefined;
    const comparable = fallback ? [fallback] : [...byArea.values()];
    const [listing] = comparable
      .filter(sale => sale[2] >= query.minimum && sale[2] <= query.maximum)
      .sort((a, b) => b[2] - a[2] || a[1] - b[1]);
    if (!listing) return [];
    const point = complex.coordinates;
    const estimates = plan && isKoreanPoint(point) ? plan(point) : offices.map(() => null);
    const actual = measured?.get(complex.id);
    const commutes = estimates.map((estimate, index) => {
      const route = query.workplaces[index]?.place.hub ? null : actual?.[index];
      // The graph estimate is a fallback, not a competing verified provider route.
      if (verifiedAptCommuteScore(route ?? null)) return route!;
      if (rankingAptCommuteScore(estimate)) return estimate;
      return route?.source === 'kakao' ? route : estimate;
    });
    const locationScores = Array.from({ length: aptRankingHexAxisCount }, (_, axis) => {
      const metric = complex.grades[axis];
      // A stale station value explicitly withheld from display is not ranking evidence.
      if (!metric || (axis === 1 && metric.pending?.startsWith('경로 재확인 필요'))) return null;
      const value = readAptLocationScore(metric);
      return validAptRankingAxisScore(value) ? value : null;
    });
    return [{ complex, listing, commutes, price: listing[2], usesOlderSale: Boolean(fallback), locationScores }];
  });
  // Everyone competes on the same workplaces, even when only the first candidates
  // were checked by the route provider. Keep the original routes for each card.
  const commuteComparison = offices.map((_, index) => candidates.every(candidate =>
    rankingAptCommuteScore(candidate.commutes[index] ?? null) !== null));
  const completeForEachWorkplace = (routes: (AptCommute | null)[]) => offices.length > 0
    && offices.every((_, i) => rankingAptCommuteScore(routes[i] ?? null) !== null);
  const completeCount = candidates.filter(candidate => completeForEachWorkplace(candidate.commutes)).length;
  const separateCommuteCohorts = completeCount > 0 && completeCount < candidates.length;
  const locationComparison = Array.from({ length: aptRankingHexAxisCount }, (_, axis) =>
    candidates.length > 0 && candidates.every(candidate => candidate.locationScores[axis] !== null));
  const priceUsesResultMaximum = query.maximum === Infinity;
  const priceMaximum = priceUsesResultMaximum
    ? candidates.reduce((highest, { price }) => Math.max(highest, price), 0)
    : query.maximum;
  return candidates.map(({ locationScores, ...candidate }) => {
    const tier = tiers?.[candidate.complex.id];
    const commuteCohort: 'complete' | 'partial' | null = separateCommuteCohorts
      ? (completeForEachWorkplace(candidate.commutes) ? 'complete' : 'partial') : null;
    const rankingComparison = commuteCohort ? offices.map(() => commuteCohort === 'complete') : commuteComparison;
    const rankingCommutes = candidate.commutes.map((route, index) => rankingComparison[index] ? route : null);
    const points = aptPriorityBreakdown(rankingCommutes, candidate.price, [query.minimum, priceMaximum],
      locationScores.map((score, axis) => locationComparison[axis] ? score : null), tier?.rank);
    const priority = (points.price ?? 0) + (points.tier ?? 0) + (points.location ?? 0) + (points.commute ?? 0);
    const coverageMask = offices.length ? [points.price !== null, points.tier !== null,
      ...locationComparison, ...rankingComparison].map(Number).join('') : '';
    return { ...candidate, tier, points, priceUsesResultMaximum, priority, commuteComparison: rankingComparison, locationComparison, commuteCohort, coverageMask };
  }).sort((a, b) => Number(b.commuteCohort === 'complete') - Number(a.commuteCohort === 'complete')
    || (a.coverageMask !== b.coverageMask ? b.points.verifiedWeight - a.points.verifiedWeight || a.coverageMask.localeCompare(b.coverageMask) : 0)
    || b.priority - a.priority || a.price - b.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
