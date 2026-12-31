import type { AptSearchFeed } from '../../../src/housing/aptSearchMatches';
import type { AptRecommendationTiers } from '../../../src/housing/aptWorkplaceRanking';

export type TierFeed = { revision: string; centralTiers?: AptRecommendationTiers; tiers: AptRecommendationTiers };
type Connection = { saveData?: boolean; effectiveType?: string };

function sharedRequest<T>(load: () => Promise<T>, now: () => number) {
  let current: { promise: Promise<T>; expires: number } | undefined;
  const fresh = () => !!current && now() < current.expires;
  function read() {
    if (current && fresh()) return current.promise;
    const promise = load();
    current = { promise, expires: now() + 60_000 };
    // A failed prefetch is silent. A submit still observes rejection or starts a new request.
    void promise.catch(() => {
      if (current?.promise === promise) current = undefined;
    });
    return promise;
  }
  return { read, fresh, clear: () => { current = undefined; } };
}

/** Per form instance. Budget and workplace text never leave the form for these requests. */
export function createAptSearchLoader<T extends AptSearchFeed<unknown>>(now = Date.now) {
  const sales = sharedRequest(async () => {
    const response = await fetch('/api/apt/search', { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw Error('APT_SEARCH_UNAVAILABLE');
    const data = await response.json() as T;
    if (!Array.isArray(data?.directory) || !data.prices || typeof data.prices !== 'object' || Array.isArray(data.prices)) throw Error('APT_SEARCH_INVALID');
    return data;
  }, now);
  const tiers = sharedRequest(async () => {
    const response = await fetch('/api/apt/living-prices?view=recommendation', { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw Error('APT_TIER_UNAVAILABLE');
    const payload = await response.json() as TierFeed;
    if (typeof payload?.revision !== 'string' || !payload.tiers || typeof payload.tiers !== 'object' || Array.isArray(payload.tiers)) throw Error('APT_TIER_INVALID');
    if (payload.centralTiers) payload.tiers = {...payload.tiers, ...payload.centralTiers};
    return payload;
  }, now);
  let started = false;
  function prepare(text: string, connection = (globalThis.navigator as (Navigator & {connection?: Connection}) | undefined)?.connection) {
    if (started || !text.trim() || connection?.saveData || ['slow-2g','2g'].includes(connection?.effectiveType ?? '')) return;
    // Try once, even on failure. A later keystroke should never trigger a retry loop.
    started = true;
    void sales.read();
    void tiers.read();
  }
  return { prepare, sales, tiers };
}
