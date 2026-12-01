import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { isKoreanPoint, type AptWorkplace } from './aptWorkplaceRanking';

const endpoint = 'https://photon.komoot.io/api/';
const resultTtlMs = 15 * 60_000;
const minRequestIntervalMs = 1_250;

export function unpackCandidates(body: unknown): AptWorkplace[] {
  const features = (body as { features?: unknown[] })?.features;
  if (!Array.isArray(features)) throw Error('INVALID_GEOCODER_RESPONSE');
  const candidates: AptWorkplace[] = [];
  const seen = new Set<string>();
  for (const entry of features) {
    const feature = entry as { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown[] } };
    const props = feature?.properties;
    const raw = feature?.geometry?.coordinates;
    if (!props || props.countrycode !== 'KR' || !Array.isArray(raw)) continue;
    const coordinates = [raw[1], raw[0]];
    if (!isKoreanPoint(coordinates)) continue;
    const value = (key: string) => typeof props[key] === 'string' ? props[key].trim().slice(0, 120) : '';
    const name = value('name');
    const houseNumber = value('housenumber');
    const street = value('street') || (props.type === 'street' ? name : '');
    const road = [street, houseNumber].filter(Boolean).join(' ');
    const area = [...new Set(['state', 'city', 'district', 'locality'].map(value).filter(Boolean))].join(' ');
    const address = [area, road].filter(Boolean).join(' ');
    const label = name || road || area;
    if (!label) continue;
    // Different road segments can have different coordinates yet look identical in the result list.
    const identity = houseNumber && street ? address : label + '|' + address;
    const key = identity.replace(/\s+/g, ' ').toLocaleLowerCase('ko-KR');
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ label, address, coordinates });
    if (candidates.length === 5) break;
  }
  return candidates;
}

export function createAptWorkplaceHandler(): RequestHandler {
  const cache = new Map<string, { until: number; candidates: AptWorkplace[] }>();
  let nextRequestAt = 0;
  let pending = 0;
  return async (req, res) => {
    const term = typeof req.body?.query === 'string' ? req.body.query.trim().replace(/\s+/g, ' ') : '';
    if (term.length < 2 || term.length > 120) {
      res.status(400).json({ error: 'INVALID_WORKPLACE_QUERY' });
      return;
    }
    const key = createHash('sha256').update(term.toLocaleLowerCase('ko-KR')).digest('hex');
    const now = Date.now();
    const saved = cache.get(key);
    if (saved && saved.until > now) {
      res.json({ candidates: saved.candidates });
      return;
    }
    if (pending >= 4) {
      res.setHeader('Retry-After', '5');
      res.status(429).json({ error: 'WORKPLACE_LOOKUP_BUSY' });
      return;
    }
    const start = Math.max(now, nextRequestAt);
    nextRequestAt = start + minRequestIntervalMs;
    pending++;
    try {
      if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
      const url = new URL(endpoint);
      url.search = new URLSearchParams({ q: term, limit: '8', bbox: '124,33,132,39', lat: '37.5', lon: '127.0' }).toString();
      const response = await fetch(url, {
        signal: AbortSignal.timeout(7_000),
        headers: { 'User-Agent': 'Apt workplace lookup (https://apt.dsoom.com)' },
      });
      if (!response.ok) throw Error('WORKPLACE_LOOKUP_UNAVAILABLE');
      const candidates = unpackCandidates(await response.json());
      for (const [id, item] of cache) if (item.until <= Date.now()) cache.delete(id);
      if (cache.size >= 256) cache.delete(cache.keys().next().value!);
      cache.set(key, { until: Date.now() + resultTtlMs, candidates });
      res.json({ candidates });
    } catch {
      res.status(503).json({ error: 'WORKPLACE_LOOKUP_UNAVAILABLE' });
    } finally {
      pending--;
    }
  };
}
