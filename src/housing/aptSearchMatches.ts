import { excludeUnusuallyLowSales, type Sale } from './aptBudgetSales';
import { aptPriority, isKoreanPoint, type AptWorkplace } from './aptWorkplaceRanking';

import { aptCommutePlanner, type AptTransitNetwork, type AptCommute } from './aptTransitRouting';

export type SearchQuery = { minimum: number; maximum: number; workplaces: { number: number; place: AptWorkplace }[] };
export const aptSearchArea = { minimum: 40, maximum: 60 } as const;

export type AptUnitType = { area: number; rooms: number };
type SearchableComplex = {
  id: string;
  name: string;
  coordinates?: [number, number];
  grades: { grade: number | null }[];
  unitTypes?: AptUnitType[];
};

type SearchFeed<T> = { directory: T[]; prices: Record<string, Sale[]> };

function budgetCandidates(query: SearchQuery, complex: SearchableComplex, sales: Sale[] = []) {
  const roomsByArea = new Map<number, number>();
  for (const { area, rooms } of complex.unitTypes ?? []) {
    // A trade identifies the area, so every known layout at that area must qualify.
    const count = Number.isSafeInteger(rooms) && rooms > 0 ? rooms : 0;
    const prior = roomsByArea.get(area);
    roomsByArea.set(area, prior === 1 || count === 1 ? 1 : Math.min(prior ?? count, count));
  }
  const byArea = new Map<number, Sale>();
  for (const sale of excludeUnusuallyLowSales(complex.id, sales)) {
    const area = sale[1];
    if (area < aptSearchArea.minimum || area > aptSearchArea.maximum) continue;
    const prior = byArea.get(area);
    if (!prior || sale[0] > prior[0] || (sale[0] === prior[0] && sale[2] > prior[2])) byArea.set(area, sale);
  }
  const inBudget = [...byArea.values()]
    .filter(sale => sale[2] >= query.minimum && sale[2] <= query.maximum)
    .sort((a, b) => b[2] - a[2] || a[1] - b[1]);
  const confirmed = inBudget.find(sale => (roomsByArea.get(sale[1]) ?? 0) >= 2);
  const unverified = inBudget.find(sale => !roomsByArea.get(sale[1]));
  return { confirmed, unverified, roomsByArea };
}

export function findUnverifiedAptMatches<T extends SearchableComplex>(
  query: SearchQuery,
  feed: SearchFeed<T> | null,
) {
  if (!feed) return [];
  return feed.directory.flatMap(complex => {
    const { confirmed, unverified } = budgetCandidates(query, complex, feed.prices[complex.id]);
    return unverified && !confirmed ? [{ complex, listing: unverified }] : [];
  }).sort((a, b) => b.listing[2] - a.listing[2] || a.complex.name.localeCompare(b.complex.name, 'ko'));
}

export function findAptMatches<T extends SearchableComplex>(
  query: SearchQuery,
  feed: SearchFeed<T> | null,
  network?: AptTransitNetwork | null,
  measured?: ReadonlyMap<string, (AptCommute | null)[]>,
) {
  if (!feed) return [];
  const offices = query.workplaces.map(({ place }) => place.coordinates);
  const plan = offices.length && network ? aptCommutePlanner(network, offices) : null;
  const candidates = feed.directory.flatMap(complex => {
    const match = budgetCandidates(query, complex, feed.prices[complex.id]);
    const listing = match.confirmed;
    if (!listing) return [];
    const point = complex.coordinates;
    const estimates = plan && isKoreanPoint(point) ? plan(point) : offices.map(() => null);
    const actual = measured?.get(complex.id);
    const commutes = estimates.map((estimate, index) => actual?.[index] ?? estimate);
    return [{ complex, listing, rooms: match.roomsByArea.get(listing[1])!, commutes, price: listing[2] }];
  });
  const prices = candidates.map(candidate => candidate.price);
  const range: [number, number] = prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0];
  return candidates.map(candidate => ({
    ...candidate,
    priority: aptPriority(network || measured?.size ? candidate.commutes.map(trip => trip?.minutes ?? null) : [], candidate.price, range, candidate.complex.grades.map(metric => metric.grade)),
  })).sort((a, b) => b.priority - a.priority || b.price - a.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
