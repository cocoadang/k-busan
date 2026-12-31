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
  grades: Pick<AptLocationGrade, 'grade' | 'score' | 'pending' | 'source' | 'label'>[];
  details?: { rentalShare?: number };
};

export type AptSearchFeed<T> = { directory: T[]; prices: Record<string, Sale[]>; fallbackPrices?: Record<string, Sale> };


// The search and supplemental candidates share the same prices, area and
// latest-per-precise-size criteria. An older price is never a second try at the cap.
function selectListing(id:string, sales:Sale[]|undefined, older:Sale|undefined, query:SearchQuery) {
  const byArea=new Map<number,Sale>();
  for(const sale of sales?.length ? aptSearchSales(id,sales) : []) {
    const prior=byArea.get(sale[1]);
    if(!prior || isNewerAptSale(sale,prior))byArea.set(sale[1],sale);
  }
  const fallback=byArea.size===0 && older ? aptSearchSales(id,[older])[0] : undefined;
  const comparable=fallback?[fallback]:[...byArea.values()];
  const [listing]=comparable.filter(sale=>sale[2]>=query.minimum && sale[2]<=query.maximum)
    .sort((a,b)=>b[2]-a[2] || a[1]-b[1]);
  return {listing,fallback,hasComparable:comparable.length>0};
}

// Share one selection between the supplemental list, the route shortlist and
// the final ranking. Each response replaces its sale arrays, including corrections.
export function createAptListingSelector(): typeof selectListing {
  const cache = new Map<string, {
    sales?: Sale[]; older?: Sale; minimum: number; maximum: number; selection: ReturnType<typeof selectListing>;
  }>();
  return (id, sales, older, query) => {
    const { minimum, maximum } = query;
    const hit = cache.get(id);
    if (hit && hit.sales === sales && hit.older === older && hit.minimum === minimum && hit.maximum === maximum)
      return hit.selection;
    const selection = selectListing(id, sales, older, query);
    cache.set(id, { sales, older, minimum, maximum, selection });
    return selection;
  };
}

export function aptListingMapUrl(id: string, area?: number) {
  return '/?view=map&complex=' + encodeURIComponent(id) + (area === undefined ? '' : '&area=' + area);
}

export type AptMapSearchFeed<T> = {
  directory:T[];
  prices:Record<string,Sale[]>;
  fallbackPrices:Record<string,Sale>;
  recordedSaleIds:string[];
  identityHolds?:Record<string,{officialHomes:number;catalogHomes:number;source:string}>;
};

type MapCandidateReason = 'identity-hold' | 'rental' | 'no-sale' | 'no-comparable-area' | 'outside-budget' | 'insufficient-metrics';
export type AptMapSearchCandidate<T> = {
  complex:T; reason:MapCandidateReason; listing?:Sale; missingAxes?:number[]; usesOlderSale?:boolean; identityHold?:NonNullable<AptMapSearchFeed<T>['identityHolds']>[string];
};

export function appendAptMapSearchCandidates<T extends SearchableComplex>(
  query:SearchQuery, operating:AptSearchFeed<T>|null, mapFeed:AptMapSearchFeed<T>|undefined,
  choose = selectListing,
) {
  if(!operating || !mapFeed)return {feed:operating,unranked:[] as AptMapSearchCandidate<T>[],matched:0};
  const seen=new Set(operating.directory.map(row=>row.id));
  const recorded=new Set(mapFeed.recordedSaleIds);
  const ranked:T[]=[], unranked:AptMapSearchCandidate<T>[]=[];
  const prices:Record<string,Sale[]>={}, fallbackPrices:Record<string,Sale>={};
  for(const complex of mapFeed.directory) {
    const id=complex.id;
    if(seen.has(id))continue;
    seen.add(id);
    const identityHold=mapFeed.identityHolds?.[id];
    if(identityHold){unranked.push({complex,reason:'identity-hold',identityHold});continue;}
    if(complex.details?.rentalShare===100) { unranked.push({complex,reason:'rental'}); continue; }
    const older=mapFeed.fallbackPrices[id];
    const {listing,fallback,hasComparable}=choose(id,mapFeed.prices[id],older,query);
    if(!listing) {
      unranked.push({complex,reason:hasComparable?'outside-budget':recorded.has(id)?'no-comparable-area':'no-sale'});
      continue;
    }
    // A new row with incomplete location evidence must not eliminate a common
    // scoring axis for the otherwise comparable original search cohort.
    const missingAxes=Array.from({length:aptRankingHexAxisCount},(_,axis)=>axis).filter(axis=>{
      const metric=complex.grades[axis];
      if(!metric || (axis===1 && metric.pending?.startsWith('경로 재확인 필요')))return true;
      const score=readAptLocationScore(metric);
      const unscoredBrand=axis===0 && metric.score===0;
      return !validAptRankingAxisScore(score) || !(metric.source || unscoredBrand);
    });
    if(missingAxes.length) {
      unranked.push({complex,reason:'insufficient-metrics',listing,missingAxes,usesOlderSale:!!fallback});
      continue;
    }
    ranked.push(complex);
    if(mapFeed.prices[id]?.length)prices[id]=mapFeed.prices[id];
    if(fallback)fallbackPrices[id]=fallback;
  }
  return {feed:ranked.length?{
    ...operating,directory:[...operating.directory,...ranked],
    prices:{...operating.prices,...prices},fallbackPrices:{...operating.fallbackPrices,...fallbackPrices},
  }:operating, unranked, matched:ranked.length};
}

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
  choose = selectListing,
) {
  if (!feed) return [];
  const offices = query.workplaces.map(({ place }) => place.coordinates);
  const plan = offices.length && network ? aptCommutePlanner(network, offices) : null;
  const candidates = feed.directory.flatMap(complex => {
    const {listing,fallback}=choose(complex.id,feed.prices[complex.id],feed.fallbackPrices?.[complex.id],query);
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
      locationScores.map((score, axis) => locationComparison[axis] ? score : null), tier?.priceBandRank ?? tier?.rank);
    const priority = (points.price ?? 0) + (points.tier ?? 0) + (points.location ?? 0) + (points.commute ?? 0);
    const coverageMask = [points.price !== null, points.tier !== null,
      ...locationComparison, ...(points.commute === null ? [] : rankingComparison)].map(Number).join('');
    return { ...candidate, tier, points, priceUsesResultMaximum, priority, commuteComparison: rankingComparison, locationComparison, commuteCohort, coverageMask };
  }).sort((a, b) => Number(b.commuteCohort === 'complete') - Number(a.commuteCohort === 'complete')
    || (a.coverageMask !== b.coverageMask ? b.points.verifiedWeight - a.points.verifiedWeight || a.coverageMask.localeCompare(b.coverageMask) : 0)
    || b.priority - a.priority || a.price - b.price || a.complex.name.localeCompare(b.complex.name, 'ko'));
}
