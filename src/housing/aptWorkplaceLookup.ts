import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { isKoreanPoint, type AptWorkplace } from './aptWorkplaceRanking';

const photonEndpoint = 'https://photon.komoot.io/api/';
const kakaoSearchEndpoint = 'https://dapi.kakao.com/v2/local/search/';
const resultTtlMs = 15 * 60_000;
const minRequestIntervalMs = 1_250;

export function parseNumberedRoad(query: string) {
  const match = query.match(/^(?:(.+?)\s+)?([\p{L}\p{N}.·ㆍ-]+(?:대로|로|길))\s*(지하\s*)?(\d+(?:\s*-\s*\d+)?)(?:\s*\([^()]*\))?$/u);
  if (!match) return null;
  const [, area = '', street, underground = '', building] = match;
  const road = [street, underground.trim(), building.replace(/\s/g, '')].filter(Boolean).join(' ');
  return { area, road, query: [area, road].filter(Boolean).join(' ') };
}

type NumberedRoad = NonNullable<ReturnType<typeof parseNumberedRoad>>;
const provinceAliases: Record<string, string> = {
  서울시: '서울', 부산시: '부산', 대구시: '대구', 인천시: '인천',
  광주시: '광주', 대전시: '대전', 울산시: '울산', 세종시: '세종',
  경기도: '경기', 강원도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북',
  전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주도: '제주',
};
const areaKey = (name: string) => provinceAliases[name] ??
  name.replace(/(?:특별자치도|특별자치시|특별시|광역시)$/, '');

function matchesNumberedRoad(target: NumberedRoad, streetAddress: string, area: string) {
  if (target.road.toLowerCase() !== streetAddress.toLowerCase()) return false;
  const regions = new Set(area.split(/\s+/).map(areaKey));
  return !target.area || target.area.split(/\s+/).every(region => regions.has(areaKey(region)));
}

export function unpackCandidates(body: unknown, target?: NumberedRoad): AptWorkplace[] {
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
    if (target && !matchesNumberedRoad(target, road, area)) continue;
    const label = target ? road : name || road || area;
    if (!label) continue;
    // Different road segments can have different coordinates yet look identical in the result list.
    const postcode = value('postcode');
    const identity = target && postcode ? postcode + '|' + road : houseNumber && street ? address : label + '|' + address;
    const key = identity.replace(/\s+/g, ' ').toLocaleLowerCase('ko-KR');
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ label, address, coordinates });
    if (candidates.length === 5) break;
  }
  return candidates;
}

function kakaoDocuments(body: unknown) {
  const documents = (body as { documents?: (Record<string, unknown> | null)[] })?.documents;
  if (!Array.isArray(documents)) throw Error('INVALID_KAKAO_ADDRESS_RESPONSE');
  return documents;
}

export function unpackKakaoRoadAddresses(body: unknown, target: NumberedRoad): AptWorkplace[] {
  const byAddress = new Map<string, AptWorkplace>();
  for (const document of kakaoDocuments(body)) {
    const entry = document?.road_address as Record<string, unknown> | undefined;
    if (!entry || typeof entry.address_name !== 'string') continue;
    const address = entry.address_name.trim();
    const parsed = parseNumberedRoad(address);
    // The road address can omit the legal neighborhood, so include the returned region fields.
    const legal = document?.address as Record<string, unknown> | undefined;
    const area = [parsed?.area, entry.region_1depth_name, entry.region_2depth_name, entry.region_3depth_name, legal?.region_3depth_name]
      .filter(value => typeof value === 'string').join(' ');
    if (!parsed || !matchesNumberedRoad(target, parsed.road, area)) continue;
    const coordinates = [Number(entry.y), Number(entry.x)];
    if (!isKoreanPoint(coordinates) || byAddress.has(address)) continue;
    const name = typeof entry.building_name === 'string' ? entry.building_name.trim() : '';
    byAddress.set(address, { label: name || parsed.road, address, coordinates });
  }
  return [...byAddress.values()].slice(0, 5);
}

export function unpackKakaoPlaces(body: unknown): AptWorkplace[] {
  const candidates = new Map<string, AptWorkplace>();
  for (const place of kakaoDocuments(body)) {
    const label = typeof place?.place_name === 'string' ? place.place_name.trim() : '';
    const road = typeof place?.road_address_name === 'string' ? place.road_address_name.trim() : '';
    const parcel = typeof place?.address_name === 'string' ? place.address_name.trim() : '';
    const address = road || parcel;
    const coordinates = [Number(place?.y), Number(place?.x)];
    const key = label + '|' + address;
    if (!label || !address || !isKoreanPoint(coordinates) || candidates.has(key)) continue;
    candidates.set(key, { label, address, coordinates });
  }
  return [...candidates.values()].slice(0, 5);
}

async function lookupKakao(query: string, target: NumberedRoad | null, key: string) {
  const url = new URL((target ? 'address' : 'keyword') + '.json', kakaoSearchEndpoint);
  url.search = new URLSearchParams({ query, size: '10' }).toString();
  if (target) url.searchParams.set('analyze_type', 'exact');
  const response = await fetch(url, {
    headers: { Authorization: 'KakaoAK ' + key },
    signal: AbortSignal.timeout(3_000),
  });
  if (!response.ok) throw Error('KAKAO_ADDRESS_UNAVAILABLE');
  const body: unknown = await response.json();
  return target ? unpackKakaoRoadAddresses(body, target) : unpackKakaoPlaces(body);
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
    const target = parseNumberedRoad(term.normalize('NFKC'));
    const query = target?.query ?? term;
    const key = createHash('sha256').update(query.toLocaleLowerCase('ko-KR')).digest('hex');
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
      const kakaoKey = process.env.APT_KAKAO_REST_KEY?.trim();
      const roadWithoutNumber = !target && /\S+(?:대로|로|길)$/.test(query);
      let candidates = kakaoKey && !roadWithoutNumber ? await lookupKakao(query, target, kakaoKey).catch(() => []) : [];
      if (!candidates.length) {
        const url = new URL(photonEndpoint);
        url.search = new URLSearchParams({ q: query, limit: '8', bbox: '124,33,132,39', lat: '37.5', lon: '127.0' }).toString();
        const response = await fetch(url, {
          signal: AbortSignal.timeout(7_000),
          headers: { 'User-Agent': 'Apt workplace lookup (https://apt.dsoom.com)' },
        });
        if (!response.ok) throw Error('WORKPLACE_LOOKUP_UNAVAILABLE');
        candidates = unpackCandidates(await response.json(), target ?? undefined);
      }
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
