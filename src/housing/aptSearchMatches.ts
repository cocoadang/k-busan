import { aptSearchSales, isNewerAptSale, type Sale } from './aptBudgetSales';
import { aptPriorityBreakdown, aptRankingHexAxisCount, validAptRankingAxisScore, isKoreanPoint, verifiedAptCommuteScore, type AptCoordinates, type AptWorkplace, type AptRecommendationTiers } from './aptWorkplaceRanking';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';

import { aptCommutePlanner, type AptTransitNetwork, type AptCommute } from './aptTransitRouting';

export type SearchQuery = { minimum: number; maximum: number; workplaces: { number: number; place: AptWorkplace }[] };

export type AptUnitType = { area: number; rooms: number };
type SearchableComplex = {
  id: string;
  name: string;
  coordinates?: [number, number];
  routeEntrances?: AptCoordinates[];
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
  // Provider route answers for the current request; not observed journey times.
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
    const entrances = complex.routeEntrances?.filter(isKoreanPoint).slice(0, 8) ?? [];
    const entranceEstimates = plan ? entrances.map(entrance => plan(entrance)) : [];
    const center = plan && isKoreanPoint(point) ? plan(point) : offices.map(() => null);
    const estimates = center.map((fallback, office) =>
      entranceEstimates.reduce<AptCommute | null>((best, routes) => {
        const route = routes[office];
        return route && (!best || route.minutes < best.minutes) ? route : best;
      }, null) ?? fallback);
    const actual = measured?.get(complex.id);
    const commutes = estimates.map((estimate, index) => {
      const route = query.workplaces[index]?.place.hub ? null : actual?.[index];
      // Complete provider evidence wins. A partial response is useful only as
      // a labelled reference when the network cannot provide a whole estimate.
      if (route && verifiedAptCommuteScore(route)) return route;
      const reference = route?.source === 'kakao' && Number.isFinite(route.minutes) && route.minutes >= 0
        && Number.isFinite(route.km) && route.km >= 0 ? route : null;
      return estimate ?? reference;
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
    verifiedAptCommuteScore(candidate.commutes[index] ?? null) !== null));
  const locationComparison = Array.from({ length: aptRankingHexAxisCount }, (_, axis) =>
    candidates.length > 0 && candidates.every(candidate => candidate.locationScores[axis] !== null));
  const priceUsesResultMaximum = query.maximum === Infinity;
  const priceMaximum = priceUsesResultMaximum
    ? candidates.reduce((highest, { price }) => Math.max(highest, price), 0)
    : query.maximum;
  return candidates.map(({ locationScores, ...candidate }) => {
    const tier = tiers?.[candidate.complex.id];
    const rankingCommutes = candidate.commutes.map((route, index) => commuteComparison[index] ? route : null);
    const points = aptPriorityBreakdown(rankingCommutes, candidate.price, [query.minimum, priceMaximum],
      locationScores.map((score, axis) => locationComparison[axis] ? score : null), tier?.rank);
    const priority = (points.price ?? 0) + (points.tier ?? 0) + (points.location ?? 0) + (points.commute ?? 0);
    return { ...candidate, tier, points, priceUsesResultMaximum, priority, commuteComparison, locationComparison };
  }).sort((a, b) => b.priority - a.priority || a.price - b.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
