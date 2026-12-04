import { aptSearchSales, isNewerAptSale, type Sale } from './aptBudgetSales';
import { aptPriorityBreakdown, compareAptCommutes, isKoreanPoint, type AptWorkplace } from './aptWorkplaceRanking';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';

import { aptCommutePlanner, type AptTransitNetwork, type AptCommute } from './aptTransitRouting';

export type SearchQuery = { minimum: number; maximum: number; workplaces: { number: number; place: AptWorkplace }[] };

export type AptUnitType = { area: number; rooms: number };
type SearchableComplex = {
  id: string;
  name: string;
  coordinates?: [number, number];
  grades: Pick<AptLocationGrade, 'grade' | 'score'>[];
};

export type AptSearchFeed<T> = { directory: T[]; prices: Record<string, Sale[]>; fallbackPrices?: Record<string, Sale> };

export function findAptMatches<T extends SearchableComplex>(
  query: SearchQuery,
  feed: AptSearchFeed<T> | null,
  network?: AptTransitNetwork | null,
  measured?: ReadonlyMap<string, (AptCommute | null)[]>,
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
      const route = actual?.[index];
      if (!route) return estimate;
      const usesBus = route.mode === 'bus' || route.mode === 'mixed';
      // A direct train connection can be absent from the provider's returned alternatives.
      if (usesBus && estimate?.mode === 'rail' && estimate.railTransfers === 0
          && compareAptCommutes(estimate, route) < 0) return estimate;
      return route;
    });
    return [{ complex, listing, commutes, price: listing[2], usesOlderSale: Boolean(fallback) }];
  });
  const prices = candidates.map(candidate => candidate.price);
  const range: [number, number] = prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0];
  return candidates.map(candidate => {
    const points = aptPriorityBreakdown(network || measured?.size ? candidate.commutes : [], candidate.price, range,
      candidate.complex.grades.map(readAptLocationScore));
    return { ...candidate, points, priority: points.price + points.location + points.commute };
  }).sort((a, b) => b.priority - a.priority || b.price - a.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
