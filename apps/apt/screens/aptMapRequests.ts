import type { AptMapPin } from '../../../src/housing/aptMapDelivery';
import type { Complex } from './ApartmentBudgetSearch';

const catalog = '/api/apt/catalog-market-directory';
const pending = new Map<string, Promise<unknown>>();

// Start the requests while the lazy map chunk is downloading. Share only pending
// requests (also across a StrictMode remount). HTTP controls freshness after that.
function request<T>(url: string, valid: (data: T) => boolean): Promise<T> {
  const existing = pending.get(url);
  if (existing) return existing as Promise<T>;
  const result = fetch(url, { signal: AbortSignal.timeout(20_000) }).then(async response => {
    if (!response.ok) throw Error('APT_MAP_UNAVAILABLE');
    const data = await response.json() as T;
    if (!valid(data)) throw Error('APT_MAP_INVALID');
    return data;
  }).finally(() => pending.delete(url));
  pending.set(url, result);
  return result;
}

export const loadMapPins = (extra: boolean) =>
  request<{directory: AptMapPin[]}>((extra ? catalog : '/api/apt/directory') + '?view=pins',
    data => Array.isArray(data?.directory));

export const loadMapDetail = (id: string) =>
  request<{complex: Complex | null}>(catalog + '?view=detail&id=' + encodeURIComponent(id),
    data => data?.complex === null || data?.complex?.id === id);

export function startMapRequests(id: string | null) {
  if (id) void loadMapDetail(id).catch(() => {});
  void loadMapPins(false).catch(() => {});
  void loadMapPins(true).catch(() => {});
}
