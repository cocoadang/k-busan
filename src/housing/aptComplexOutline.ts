export const aptCadastralSource = 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=23';

export type AptOutlineSource = 'vworld' | 'osm' | 'plan' | 'building_layout';

export function outlineAttribution(source?: AptOutlineSource, reference?: string) {
  if (source === 'vworld') return { href: aptCadastralSource, label: '단지 경계 · 국토교통부 브이월드' };
  if (source === 'plan' && reference) return { href: reference, label: '공동주택 획지 · 고시 도면 기준 추정' };
  const label = source === 'building_layout' ? '동 배치 외곽 추정 © OpenStreetMap' : '단지 경계 © OpenStreetMap';
  return { href: 'https://www.openstreetmap.org/copyright', label };
}

type Coordinate = [number, number];
export type AptOutline = Coordinate[][][];
type Element = {
  type: 'way' | 'relation';
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
};

const normalize = (name: string) => name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/아파트$/, '');
const samePoint = (a: Coordinate, b: Coordinate) => a[0] === b[0] && a[1] === b[1];
const coord = (points: { lat: number; lon: number }[]): Coordinate[] => points.map(({ lat, lon }) => [lat, lon]);

function rings(segments: Coordinate[][]): Coordinate[][] {
  const remaining = segments.filter(segment => segment.length >= 2);
  const result: Coordinate[][] = [];
  while (remaining.length) {
    const line = [...remaining.shift()!];
    while (!samePoint(line[0], line[line.length - 1])) {
      const end = line[line.length - 1];
      const index = remaining.findIndex(ring => samePoint(ring[0], end) || samePoint(ring[ring.length - 1], end));
      if (index < 0) break;
      const next = remaining.splice(index, 1)[0];
      line.push(...(samePoint(next[0], end) ? next : [...next].reverse()).slice(1));
    }
    if (line.length >= 4 && samePoint(line[0], line[line.length - 1])) result.push(line);
  }
  return result;
}

export async function loadAptComplexOutline(name: string, [lat, lon]: Coordinate, signal: AbortSignal) {
  const box = [lat - 0.009, lon - 0.011, lat + 0.009, lon + 0.011].map(n => n.toFixed(6)).join(',');
  const query = '[out:json][timeout:8];(wr["name"]["landuse"="residential"](' + box + ');wr["name"]["residential"~"^(apartments|condominium)$"](' + box + '););out geom;';
  const response = await fetch('https://overpass-api.de/api/interpreter?' + new URLSearchParams({ data: query }), { signal });
  if (!response.ok) throw Error('APT_OUTLINE_UNAVAILABLE');
  const data = await response.json() as { elements: Element[]; remark?: string };
  if (!Array.isArray(data.elements) || data.remark) throw Error('APT_OUTLINE_UNAVAILABLE');
  const key = normalize(name);
  const named = data.elements.filter(element => {
    if (!element.tags || element.tags.building) return false;
    return ['name', 'name:ko', 'alt_name', 'official_name'].some(tag =>
      (element.tags?.[tag] ?? '').split(';').some(value => normalize(value) === key));
  });
  return named.flatMap(element => {
    if (element.type === 'way') return rings(element.geometry ? [coord(element.geometry)] : []).map(outer => [outer]);
    const members = element.members ?? [];
    const outer = rings(members.filter(m => m.type === 'way' && m.role === 'outer' && m.geometry).map(m => coord(m.geometry!)));
    const inner = rings(members.filter(m => m.type === 'way' && m.role === 'inner' && m.geometry).map(m => coord(m.geometry!)));
    // A relation with multiple outer rings and holes needs an explicit spatial association.
    if (outer.length > 1 && inner.length) return [];
    return outer.map(ring => [ring, ...inner]);
  }).filter(polygon => polygon.every(ring => ring.every(([y, x]) => Number.isFinite(y) && Number.isFinite(x)
    && Math.abs(y - lat) < 0.012 && Math.abs(x - lon) < 0.015)));
}
