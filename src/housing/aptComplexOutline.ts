export const aptCadastralSource = 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=23';

export type AptOutlineSource = 'vworld' | 'gov24' | 'seoul_kras' | 'gg_kras' | 'seoul_parcel' | 'gg_parcel' | 'lx_parcel' | 'osm' | 'plan' | 'building_layout' | 'building_footprints' | 'project_area' | 'housing_plan' | 'sales_plan';

export const isAptReferenceOutline = (source?: AptOutlineSource) =>
  source === 'project_area' || source === 'housing_plan' || source === 'sales_plan' || source === 'lx_parcel';

export const aptProjectAreaColor = '#b45309';

export function outlineAttribution(source?: AptOutlineSource, reference?: string) {
  if (source === 'seoul_parcel') return { href: 'https://land.seoul.go.kr/land/map/land/mapTheme.do', label: '단지 경계 · 서울부동산정보광장 필지와 건축물대장 대조' };
  if (source === 'gg_parcel') return { href: 'https://gris.gg.go.kr/ost/oneStopView.do?code=10', label: '단지 경계 · 경기부동산포털 필지와 건축물대장 대조' };
  if (source === 'gg_kras') return { href: 'https://kras.gg.go.kr/land_info/info/boundarypoint/boundarypoint.do', label: '단지 경계 · 경기도 경계점좌표' };
  if (source === 'seoul_kras') return { href: 'https://kras.seoul.go.kr/land_info/info/boundarypoint/boundarypoint.do', label: '단지 경계 · 서울시 경계점좌표' };
  if (source === 'gov24') return { href: 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000028', label: '단지 경계 · 정부24 경계점좌표등록부' };
  if (source === 'vworld') return { href: aptCadastralSource, label: '단지 경계 · 국토교통부 브이월드' };
  if (source === 'lx_parcel' && reference) return { href: reference, label: '필지 외곽 참고선 · LX한국국토정보공사 (CC BY)' };
  if (source === 'project_area' && reference) return { href: reference, label: '정비구역 참고선 · 단지 대지 아님' };
  if (source === 'housing_plan' && reference) return { href: reference, label: '고시 도면 기준 단지 외곽 참고선 · 확정 지적 경계 아님 © OpenStreetMap' };
  if (source === 'sales_plan' && reference) return { href: reference, label: '청약·조합 배치도 기준 단지 외곽 참고선 · 확정 지적 경계 아님 © OpenStreetMap' };
  if (source === 'plan' && reference) return { href: reference, label: '공동주택 획지 · 고시 도면 기준 추정' };
  if (source === 'building_footprints') return { href: 'https://www.openstreetmap.org/copyright', label: '건물 윤곽 · 대지 경계 아님 © OpenStreetMap' };
  const label = source === 'building_layout' ? '동 배치 외곽 참고선 · 대지 경계 아님 © OpenStreetMap' : '단지 경계 © OpenStreetMap';
  return { href: 'https://www.openstreetmap.org/copyright', label };
}

type Coordinate = [number, number];
export type AptOutline = Coordinate[][][];
// Display only: center the marker in the largest footprint, never in a
// courtyard, on a shared border, or between disjoint parts of a complex.
export function aptOutlineLabelPoint(outline?: AptOutline, source?: AptOutlineSource): Coordinate | undefined {
  if (isAptReferenceOutline(source) || !outline?.length) return undefined;
  const ringMoment = (ring: Coordinate[]) => {
    const [y0, x0] = ring[0];
    let twice = 0, mx = 0, my = 0;
    for (let i = 0; i < ring.length; ++i) {
      const [y1, x1] = ring[i];
      const [y2, x2] = ring[(i + 1) % ring.length];
      const k = (x1-x0)*(y2-y0) - (x2-x0)*(y1-y0);
      twice += k;
      mx += ((x1-x0)+(x2-x0))*k;
      my += ((y1-y0)+(y2-y0))*k;
    }
    return { area: Math.abs(twice)/2, x: x0+(twice ? mx/(3*twice) : 0), y: y0+(twice ? my/(3*twice) : 0) };
  };
  const parts = outline
    .filter(part => part.length > 0 && part.every(ring => ring.length >= 4 && ring.every(p => p.every(Number.isFinite))))
    .map(part => {
      const metrics = part.map(ringMoment);
      const area = metrics.reduce((sum, v, i) => sum + v.area*(i ? -1 : 1), 0);
      return { part, metrics, area };
    }).filter(entry => entry.area > 0).sort((a,b) => b.area-a.area);
  const largest = parts[0];
  if (!largest) return undefined;
  const {part,metrics,area} = largest;
  const x = metrics.reduce((sum,v,i) => sum+v.area*(v.x-metrics[0].x)*(i ? -1 : 1),0)/area+metrics[0].x;
  const y = metrics.reduce((sum,v,i) => sum+v.area*(v.y-metrics[0].y)*(i ? -1 : 1),0)/area+metrics[0].y;
  const spansAt = (lat: number) => {
    const hits: number[] = [];
    for (const ring of part) {
      for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
        const [a,b]=ring[j], [c,d]=ring[i];
        if ((a>lat)!==(c>lat)) hits.push(b+(d-b)*(lat-a)/(c-a));
      }
    }
    hits.sort((a,b)=>a-b);
    return hits;
  };
  const contains = (point: Coordinate) => {
    const hits = spansAt(point[0]);
    return hits.some((left,i)=>i%2===0 && point[1]>left+1e-9 && point[1]<hits[i+1]-1e-9);
  };
  // A horizontal edge may coincide with the centroid's latitude.
  const ys = [...new Set(part.flat().map(p=>p[0]))].sort((a,b)=>a-b);
  const interior = ([lat,lng]: Coordinate) => contains([lat,lng]) && contains([lat+1e-9,lng]) && contains([lat-1e-9,lng]);
  if (interior([y,x])) return [y,x];
  let best: Coordinate | undefined, score=-Infinity;
  for (let i=1;i<ys.length;i++) {
    const lat = (ys[i-1]+ys[i])/2;
    const hits = spansAt(lat);
    for (let j=1;j<hits.length;j+=2) {
      const width=hits[j]-hits[j-1];
      if (width<=2e-9) continue;
      const lng=(hits[j]+hits[j-1])/2;
      const candidate=width/2-Math.hypot(lat-y,lng-x)*.45;
      if (candidate>score && interior([lat,lng])) {
        score=candidate; best=[lat,lng];
      }
    }
  }
  return best;
}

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
