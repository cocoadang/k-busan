import { excludeUnusuallyLowSales, type Sale } from './aptBudgetSales';
import { aptPriority, isKoreanPoint, straightLineKm, type AptWorkplace } from './aptWorkplaceRanking';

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
) {
  if (!feed) return [];
  const budgetSet = query.minimum > 0 || Number.isFinite(query.maximum);
  const candidates = feed.directory.flatMap(complex => {
    const byArea = new Map<number, Sale>();
    for (const sale of excludeUnusuallyLowSales(complex.id, feed.prices[complex.id] ?? [])) {
      const area = sale[1];
      const prior = byArea.get(area);
      if (!prior || sale[0] > prior[0] || (sale[0] === prior[0] && sale[2] > prior[2])) byArea.set(area, sale);
    }
    const listings = [...byArea.values()].filter(sale => sale[2] >= query.minimum && sale[2] <= query.maximum)
      .sort((a, b) => a[2] - b[2] || a[1] - b[1]);
    if (budgetSet && !listings.length) return [];
    const point = complex.coordinates;
    const distances = query.workplaces.map(({ place }) => isKoreanPoint(point) ? straightLineKm(point, place.coordinates) : null);
    return [{ complex, listings, distances, price: listings[0]?.[2] ?? null }];
  });
  const prices = candidates.flatMap(candidate => candidate.price === null ? [] : [candidate.price]);
  const range: [number, number] = prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0];
  return candidates.map(candidate => ({
    ...candidate,
    priority: aptPriority(candidate.distances, candidate.price ?? range[1], range, candidate.complex.grades.map(metric => metric.grade)),
  })).sort((a, b) => Number(a.price === null) - Number(b.price === null) || b.priority - a.priority
    || (a.price ?? 0) - (b.price ?? 0) || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
