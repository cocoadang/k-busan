import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ApartmentFacts, LocationRadar, formatPrice, type Complex, type SearchFeed } from './ApartmentBudgetSearch';
import { excludeUnusuallyLowSales } from '../housing/aptBudgetSales';

function usablePoint(complex: Complex): complex is Complex & { coordinates: [number, number] } {
  const point = complex.coordinates;
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132;
}

const normal = { color: '#fff', weight: 1.5, fillColor: '#1d4ed8', fillOpacity: 0.9, radius: 6 };
const selectedStyle = { ...normal, color: '#1e3a8a', fillColor: '#38bdf8', weight: 3, radius: 10 };

function ComplexMap({ complexes, selected, onSelect }: {
  complexes: Complex[]; selected: Complex | undefined; onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.CircleMarker>());
  const bounds = useRef<L.LatLngBounds | null>(null);
  const previous = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current).setView([37.48, 127.03], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    const points = L.latLngBounds([]);
    const items = new Map<string, L.CircleMarker>();
    for (const complex of complexes) {
      if (!usablePoint(complex)) continue;
      const name = document.createElement('span');
      name.textContent = complex.name;
      const marker = L.circleMarker(complex.coordinates, normal).bindTooltip(name)
        .on('click', () => onSelect(complex.id)).addTo(instance);
      points.extend(complex.coordinates);
      items.set(complex.id, marker);
    }
    map.current = instance;
    markers.current = items;
    bounds.current = points;
    if (points.isValid()) instance.fitBounds(points, { padding: [24, 24], maxZoom: 14 });
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(host.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      markers.current = new Map();
      previous.current = undefined;
    };
  }, [complexes, onSelect]);

  useEffect(() => {
    if (previous.current) markers.current.get(previous.current)?.setStyle(normal);
    previous.current = selected?.id;
    if (!selected || !usablePoint(selected)) return;
    markers.current.get(selected.id)?.setStyle(selectedStyle).bringToFront();
    map.current?.setView(selected.coordinates, 16);
  }, [complexes, selected]);

  return <div className="relative min-w-0">
    <div ref={host} aria-label="수집 단지 지도" className="relative z-0 h-[48vh] min-h-[330px] rounded-xl border border-slate-200 bg-slate-100 lg:sticky lg:top-4 lg:h-[72vh]" />
    <button type="button" className="absolute right-3 top-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold shadow-sm"
      onClick={() => { if (bounds.current?.isValid()) map.current?.fitBounds(bounds.current, { padding: [24, 24], maxZoom: 14 }); }}>전체 보기</button>
  </div>;
}

function MarketDetails({ complex, feed }: { complex: Complex; feed: SearchFeed }) {
  const [selection, setSelection] = useState<{ id: string; area: string } | null>(null);
  const area = selection?.id === complex.id ? selection.area : '';
  const collected = feed.prices[complex.id] ?? [];
  const sales = excludeUnusuallyLowSales(complex.id, collected)
    .sort((a, b) => b[0].localeCompare(a[0]) || a[1] - b[1]);
  const areas = [...new Set(collected.map(row => row[1]))].sort((a, b) => a - b);
  const shown = area ? sales.filter(row => String(row[1]) === area) : sales;

  return <article className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="market-complex">
    <h2 id="market-complex" className="text-lg font-bold">{complex.name}</h2>
    <p className="mt-1 text-sm text-slate-600">{complex.address || complex.district + ' ' + complex.dong} · {complex.homes.toLocaleString('ko-KR')}세대</p>
    {!usablePoint(complex) && <p className="mt-1 text-xs text-slate-600">지도 위치 확인 중</p>}
    <ApartmentFacts complex={complex} />
    <LocationRadar grades={complex.grades} />
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">저장 실거래</h3>
      {areas.length > 0 && <label className="flex items-center gap-2 text-xs">전용면적
        <select className="rounded-md border border-slate-300 bg-white px-2 py-1.5" value={area} onChange={event => setSelection({ id: complex.id, area: event.target.value })}>
          <option value="">전체 면적</option>
          {areas.map(value => <option key={value} value={value}>{value}㎡</option>)}
        </select>
      </label>}
    </div>
    {shown.length ? <ul className="mt-2 divide-y divide-slate-100 text-sm">
      {shown.map(([date, size, price, floor], index) => <li key={index} className="flex flex-wrap justify-between gap-x-2 py-1.5 tabular-nums">
        <span>{size}㎡{floor !== null && floor !== undefined ? ' · ' + floor + '층' : ''}</span>
        <span><strong>{formatPrice(price)}</strong> <time dateTime={date} className="text-xs text-slate-600">{date}</time></span>
      </li>)}
    </ul> : <p className="mt-2 text-sm text-slate-600">표시할 저장 거래가 없습니다.</p>}
  </article>;
}

export default function ApartmentMarketMap({ initialComplex }: { initialComplex: string | null }) {
  const [feed, setFeed] = useState<SearchFeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(initialComplex);
  const [filter, setFilter] = useState('');
  const select = useRef((id: string) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('complex', id);
    window.history.replaceState(null, '', url);
  }).current;

  useEffect(() => {
    const stop = new AbortController();
    fetch('/api/apt/search', { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(20_000)]) })
      .then(response => { if (!response.ok) throw Error('APT_MAP_UNAVAILABLE'); return response.json(); })
      .then(data => { if (!stop.signal.aborted) setFeed(data); })
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [attempt]);

  const selected = feed?.directory.find(complex => complex.id === selectedId);
  const normalized = filter.toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
  const results = feed?.directory.filter(complex =>
    [complex.name, complex.region, complex.district, complex.dong, complex.address].join(' ').toLocaleLowerCase('ko-KR').replace(/\s+/g, '').includes(normalized),
  ).sort((a, b) => a.name.localeCompare(b.name, 'ko')) ?? [];

  return <section aria-labelledby="market-title">
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h1 id="market-title" className="text-2xl font-bold">지도·시세</h1>
      <a href="/?view=redevelopment#/housing/chokjin-3" className="text-sm font-semibold text-blue-800 hover:underline">부산 정비사업 지도</a>
    </div>
    {failed && <div role="alert" className="text-sm">지도·시세 데이터를 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>다시 시도</button></div>}
    {!feed && !failed && <p role="status">저장된 단지를 불러오는 중입니다.</p>}
    {feed && <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
      <ComplexMap complexes={feed.directory} selected={selected} onSelect={select} />
      <div className="min-w-0 space-y-3">
        {selected && <MarketDetails complex={selected} feed={feed} />}
        {selectedId && !selected && <p className="text-sm text-slate-600">요청한 단지를 찾을 수 없습니다. 아래에서 단지를 선택해 주세요.</p>}
        <section className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="market-list-title">
          <h2 id="market-list-title" className="text-sm font-bold">단지 목록 <span className="font-normal text-slate-600">{results.length.toLocaleString('ko-KR')}곳</span></h2>
          <input type="search" value={filter} onChange={event => setFilter(event.target.value)}
            aria-label="지도 단지 찾기" placeholder="단지명 또는 주소" className="my-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {results.length ? <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {results.map(complex => <li key={complex.id}>
              <button type="button" aria-pressed={selectedId === complex.id} onClick={() => select(complex.id)}
                className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                <span className="font-semibold">{complex.name}</span><span className="ml-2 text-xs text-slate-600">{complex.district} {complex.dong}</span>
              </button>
            </li>)}
          </ul> : <p className="text-sm text-slate-600">일치하는 단지가 없습니다.</p>}
        </section>
      </div>
    </div>}
  </section>;
}
