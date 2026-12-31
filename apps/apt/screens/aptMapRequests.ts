import type { AptMapPin } from '../../../src/housing/aptMapDelivery';
import type { Complex } from './ApartmentBudgetSearch';

const catalog = '/api/apt/catalog-market-directory';
type Entry = { promise: Promise<unknown>; expires: number; warm: boolean };
const pending = new Map<string, Entry>();

// A prefetch can finish before the lazy screen mounts. Keep only successful
// prefetches for a short handoff, including the StrictMode remount. Normal
// navigations still use HTTP caching and failures are always retryable.
function request<T>(url: string, valid: (data: T) => boolean, warm: boolean): Promise<T> {
  const existing = pending.get(url);
  if (existing && existing.expires > Date.now()) {
    if (warm) existing.warm = true;
    return existing.promise as Promise<T>;
  }
  const release = () => { if (pending.get(url) === entry) pending.delete(url); };
  const result = fetch(url, { signal: AbortSignal.timeout(20_000) }).then(async response => {
    if (!response.ok) throw Error('APT_MAP_UNAVAILABLE');
    const data = await response.json() as T;
    if (!valid(data)) throw Error('APT_MAP_INVALID');
    return data;
  }).finally(() => {
    if (!entry.warm) release();
    else {
      entry.expires = Date.now() + 10_000;
      const timer = setTimeout(release, 10_000);
      if (typeof timer === 'object') timer.unref?.();
    }
  }).catch(error => { release(); throw error; });
  const entry: Entry = { promise: result, expires: Infinity, warm };
  pending.set(url, entry);
  return result;
}

export const loadMapPins = (extra: boolean, warm = false) =>
  request<{directory: AptMapPin[]}>((extra ? catalog : '/api/apt/directory') + '?view=pins',
    data => Array.isArray(data?.directory), warm);

export const loadMapDetail = (id: string, warm = false) =>
  request<{complex: Complex | null}>(catalog + '?view=detail&id=' + encodeURIComponent(id),
    data => data?.complex === null || data?.complex?.id === id, warm);

export function startMapRequests(id: string | null) {
  if (id) void loadMapDetail(id, true).catch(() => {});
  void loadMapPins(false, true).catch(() => {});
  void loadMapPins(true, true).catch(() => {});
}
