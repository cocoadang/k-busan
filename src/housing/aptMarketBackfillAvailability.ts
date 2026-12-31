export const aptMarketBackfillAvailabilityPath = '/apt-catalog-market-backfill/20261209.json';
let index: Promise<ReadonlySet<string>> | undefined;

export async function hasVerifiedAptMarketBackfill(id: string): Promise<boolean> {
  if (!/^catalog-[a-f0-9]{24}$/.test(id)) return false;
  index ??= fetch(aptMarketBackfillAvailabilityPath, { signal: AbortSignal.timeout(8000) }).then(async res => {
    if (!res.ok) throw Error('APT_MARKET_BACKFILL_UNAVAILABLE');
    return new Set(await res.json() as string[]);
  }).catch(error => { index = undefined; throw error; });
  return (await index).has(id);
}

// Either source can establish availability. Absence requires two successful reads.
export function catalogMarketStatus(
  point: PromiseSettledResult<import('./aptCatalogBoundaryTiles').CatalogVerifiedPoint | undefined>,
  backfill: PromiseSettledResult<boolean>,
) {
  if ((point.status === 'fulfilled' && point.value?.[4]) ||
      (backfill.status === 'fulfilled' && backfill.value)) return 'available';
  return point.status === 'rejected' || backfill.status === 'rejected' ? 'unavailable' : 'empty';
}
