export const aptLivingRankAnchor = '압구정';
export const aptLivingRepresentativeLimit = 5;
export const aptLivingRepresentativeSeparation = 2000;
export const aptLivingRepresentativePriceRatio = 1.75;
export const aptLivingRepresentativeHouseholdRatio = 6.5;

export function largestComparableGroup<T>(ordered: readonly T[], compatible: (a: T, b: T) => boolean, limit: number): T[] {
  // Earlier candidates win ties. Prune a branch as soon as it cannot improve
  // the best group, and stop once the requested number has been filled.
  let best: T[] = [];
  const chosen: T[] = [];
  const search = (remaining: readonly T[]) => {
    if (chosen.length > best.length) best = [...chosen];
    for (let i = 0; best.length < limit && chosen.length + remaining.length - i > best.length; i++) {
      const next = remaining[i];
      chosen.push(next);
      search(remaining.slice(i + 1).filter(row => compatible(next, row)));
      chosen.pop();
    }
  };
  search(ordered);
  return best;
}

export function withinRepresentativeRatio(a: number | undefined, b: number | undefined, ratio?: number) {
  if (ratio === undefined) return true;
  return a !== undefined && b !== undefined && a > 0 && b > 0 && Math.max(a, b) <= Math.min(a, b) * ratio;
}
export const aptLivingMinimumHouseholds = 400;
const aptLivingPriceBandRatio = 1.05;

export function aptLivingPriceRanks(areas: readonly {name:string; price:number | null}[]) {
  const priced = areas.flatMap(({name,price})=>price !== null && Number.isFinite(price) && price > 0 ? [{name,price}] : []);
  const reference = priced.find(area=>area.name===aptLivingRankAnchor)?.price ?? Math.max(0,...priced.map(area=>area.price));
  const priceBands = priced.map(({name, price})=>({
    name,
    band: price >= reference ? 0 : Math.max(1, Math.round(Math.log(reference / price) / Math.log(aptLivingPriceBandRatio))),
  }));
  const occupiedLowerBands = [...new Set(priceBands.map(({band})=>band).filter(band=>band > 0))].sort((a,b)=>a-b);
  const rankByBand = new Map(occupiedLowerBands.map((band,index)=>[band,(11+index)/10]));
  rankByBand.set(0, 1);
  return new Map(priceBands.map(({name,band})=>[name,{rank:rankByBand.get(band)!,priceBandRank:(10+band)/10}]));
}
