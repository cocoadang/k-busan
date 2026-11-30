import { excludeUnusuallyLowSales, type Sale } from './aptBudgetSales';
import { aptPriority, isKoreanPoint, type AptWorkplace } from './aptWorkplaceRanking';

import { aptCommutePlanner, type AptTransitNetwork, type AptCommute } from './aptTransitRouting';

export type SearchQuery = { minimum: number; maximum: number; workplaces: { number: number; place: AptWorkplace }[] };
type SearchableComplex = {
  id: string;
  name: string;
  coordinates?: [number, number];
  grades: { grade: number | null }[];
};

export function findAptMatches<T extends SearchableComplex>(
  query: SearchQuery,
  feed: { directory: T[]; prices: Record<string, Sale[]> } | null,
  network?: AptTransitNetwork | null,
  measured?: ReadonlyMap<string, (AptCommute | null)[]>,
) {
  if (!feed) return [];
  const offices = query.workplaces.map(({ place }) => place.coordinates);
  const plan = offices.length && network ? aptCommutePlanner(network, offices) : null;
  const candidates = feed.directory.flatMap(complex => {
    const byArea = new Map<number, Sale>();
    for (const sale of excludeUnusuallyLowSales(complex.id, feed.prices[complex.id] ?? [])) {
      const area = sale[1];
      if (area <= 0 || area >= 60) continue;
      const prior = byArea.get(area);
      if (!prior || sale[0] > prior[0] || (sale[0] === prior[0] && sale[2] > prior[2])) byArea.set(area, sale);
    }
    const listings = [...byArea.values()].filter(sale => sale[2] >= query.minimum && sale[2] <= query.maximum)
      .sort((a, b) => b[2] - a[2] || a[1] - b[1]).slice(0, 1);
    if (!listings.length) return [];
    const point = complex.coordinates;
    const estimates = plan && isKoreanPoint(point) ? plan(point) : offices.map(() => null);
    const actual = measured?.get(complex.id);
    const commutes = estimates.map((estimate, index) => actual?.[index] ?? estimate);
    return [{ complex, listings, commutes, price: listings[0][2] }];
  });
  const prices = candidates.map(candidate => candidate.price);
  const range: [number, number] = prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0];
  return candidates.map(candidate => ({
    ...candidate,
    priority: aptPriority(network || measured?.size ? candidate.commutes.map(trip => trip?.minutes ?? null) : [], candidate.price, range, candidate.complex.grades.map(metric => metric.grade)),
  })).sort((a, b) => b.priority - a.priority || b.price - a.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
