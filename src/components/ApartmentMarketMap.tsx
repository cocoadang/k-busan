import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { AptBuildingWalkPanel } from './AptBuildingWalkPanel';
import { buildingLabel, highlightGates, type BuildingWalk } from '../housing/aptBuildingWalks';
import { AptKakaoMap, loadAptKakaoMaps } from './AptKakaoMap';
import { loadAptComplexOutline } from '../housing/aptComplexOutline';
import { aptDisplayName, aptComplexGroup } from '../housing/aptComplexNames';
import 'leaflet/dist/leaflet.css';
import { ApartmentFacts, LocationRadar, type Complex } from './ApartmentBudgetSearch';
import AptMarketPrices from './AptMarketPrices';
import { RaemianSurFloorPlans } from './RaemianSurFloorPlans';
import floorPlanCatalog from '../housing/largeApartmentCatalog.json';
import { aptProjectStatusUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';

function usablePoint(complex: Complex): complex is Complex & { coordinates: [number, number] } {
  const point = complex.coordinates;
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132;
}

const floorPlanNames = new Set(floorPlanCatalog.apartments.map(apartment => apartment.name));

const normal = { color: '#fff', weight: 1.5, fillColor: '#1d4ed8', fillOpacity: 0.9, radius: 6 };
const selectedStyle = { ...normal, color: '#1e3a8a', fillColor: '#38bdf8', weight: 3, radius: 10 };
const projectStyle = L.divIcon({
  className: '',
  html: '<span class="block size-4 rotate-45 rounded-sm border-2 border-white bg-violet-700 shadow-sm" aria-hidden="true"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});
const padding: L.FitBoundsOptions = { padding: [30, 30], maxZoom: 14 };

function ComplexMap({ complexes, selected, onSelect, activeBuilding, onSelectBuilding }: {
  complexes: Complex[]; selected: Complex | undefined; onSelect: (id: string) => void;
  activeBuilding?: BuildingWalk; onSelectBuilding: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.CircleMarker>());
  const outlines = useRef(new Map<string, Awaited<ReturnType<typeof loadAptComplexOutline>>>());
  const previous = useRef<string | undefined>(undefined);
  const selection = useRef(selected);
  selection.current = selected;

  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current).setView([37.48, 127.03], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    const metro = L.latLngBounds([]);
    const items = new Map<string, L.CircleMarker>();
    for (const complex of complexes) {
      if (!usablePoint(complex)) continue;
      const name = document.createElement('span');
      name.textContent = aptDisplayName(complex);
      const marker = L.circleMarker(complex.coordinates, normal).bindTooltip(name)
        .on('click', () => onSelect(complex.id)).addTo(instance);
      metro.extend(complex.coordinates);
      items.set(complex.id, marker);
    }
    for (const project of aptRedevelopmentPlaces) {
      const point: L.LatLngTuple = [project.latitude, project.longitude];
      if (project.id.startsWith('gwacheon-')) metro.extend(point);
      const name = document.createElement('span');
      name.textContent = project.name;
      const marker = L.marker(point, { icon: projectStyle, title: project.name, keyboard: true, riseOnHover: true })
        .bindTooltip(name).on('click', () => window.location.assign(aptProjectStatusUrl(project.id))).addTo(instance);
      marker.getElement()?.setAttribute('aria-label', project.name + ' 사업현황 보기');
    }
    map.current = instance;
    markers.current = items;
    const target = selection.current;
    if (target && usablePoint(target)) instance.setView(target.coordinates, 17, { animate: false });
    else if (metro.isValid()) instance.fitBounds(metro, padding);
    const resize = new ResizeObserver(() => instance.invalidateSize({ animate: false }));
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
    const instance = map.current;
    if (!instance) return;
    instance.setView(selected.coordinates, 17, { animate: false });
    const selectedId = selected.id;
    const controller = new AbortController();
    let outline: L.Polygon | undefined;
    function showOutline(polygons: Awaited<ReturnType<typeof loadAptComplexOutline>>) {
      if (!polygons.length || controller.signal.aborted || map.current !== instance) return;
      outline = L.polygon(polygons, { color: '#1d4ed8', weight: 3, fillOpacity: 0.10, interactive: false }).addTo(instance);
      markers.current.get(selectedId)?.bringToFront();
      instance.fitBounds(outline.getBounds(), { padding: [24, 24], maxZoom: 17, animate: false });
    }
    const cached = outlines.current.get(selected.id);
    if (cached) showOutline(cached);
    else void loadAptComplexOutline(selected.name, selected.coordinates,
      AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]))
      .then(polygons => { if (!controller.signal.aborted) { outlines.current.set(selectedId, polygons); showOutline(polygons); } })
      .catch(() => { /* Keep the selected map marker when boundary data is unavailable. */ });
    return () => { controller.abort(); outline?.remove(); };
  }, [complexes, selected]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !selected?.buildingWalks?.length) return;
    const layer = L.layerGroup().addTo(instance);
    selected.buildingWalks.forEach((block, index) => {
      const label = buildingLabel(block, index);
      const icon = L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9],
        html: '<span class="block size-4 rounded border-2 border-white shadow ' + (block.id === activeBuilding?.id ? 'bg-orange-600' : 'bg-teal-700') + '"></span>' });
      const tooltip = document.createElement('span');
      tooltip.textContent = label;
      L.marker([block.point.lat, block.point.lng], { icon, title: label, alt: label })
        .bindTooltip(tooltip).on('click', () => onSelectBuilding(block.id)).addTo(layer);
    });
    highlightGates(activeBuilding).forEach(gate => {
      const label = document.createElement('span');
      label.textContent = gate.label + (gate.registered ? '' : ' (추정)');
      L.circleMarker([gate.point.lat, gate.point.lng], { radius: 5, weight: 2, color: 'white',
        fillColor: gate.registered ? '#166534' : '#b45309', fillOpacity: 1 }).bindTooltip(label).addTo(layer);
    });
    return () => { layer.remove(); };
  }, [complexes, selected, activeBuilding, onSelectBuilding]);

  return <div className="relative min-w-0">
    <div ref={host} aria-label="아파트와 정비사업 지도" className="relative z-0 h-[48vh] min-h-[330px] rounded-xl border border-slate-200 bg-slate-100 lg:h-[72vh]" />
  </div>;
}

function MarketDetails({ complex, preferredArea, activeBuilding, onSelectBuilding }: {
  complex: Complex; preferredArea: number | null; activeBuilding?: BuildingWalk; onSelectBuilding: (id: string) => void;
}) {
  const group = aptComplexGroup(complex.id);
  return <article className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="market-complex">
    <h2 id="market-complex" className="text-lg font-bold">{aptDisplayName(complex)}</h2>
    <p className="mt-1 text-sm text-slate-600">{complex.address || complex.district + ' ' + complex.dong} · {complex.homes.toLocaleString('ko-KR')}세대</p>
    {group && <p className="mt-1 text-xs text-slate-600">관리명 {complex.name} · 세 단지 합산 · 표시 주소는 월계미성</p>}
    {!usablePoint(complex) && <p className="mt-1 text-xs text-slate-600">지도 위치 확인 중</p>}
    <ApartmentFacts complex={complex} />
    <LocationRadar grades={complex.grades} />
    {complex.buildingWalks && <AptBuildingWalkPanel buildings={complex.buildingWalks} active={activeBuilding} onSelect={onSelectBuilding} />}
    {floorPlanNames.has(complex.name) && <RaemianSurFloorPlans name={complex.name}
      preferredArea={preferredArea === null ? undefined : String(Math.floor(preferredArea))} />}
    <AptMarketPrices id={complex.id}  preferredArea={preferredArea} />
  </article>;
}

export default function ApartmentMarketMap({ initialComplex }: { initialComplex: string | null }) {
  const [feed, setFeed] = useState<{ directory: Complex[] } | null>(null);
  const [sdk, setSdk] = useState<Awaited<ReturnType<typeof loadAptKakaoMaps>>>(null);
  const fallBackToLeaflet = useRef(() => setSdk(null)).current;
  useEffect(() => {
    let active = true;
    void loadAptKakaoMaps().then(maps => { if (active) setSdk(maps); });
    return () => { active = false; };
  }, []);

  const mapPoints = useMemo(() => feed?.directory.filter(usablePoint) ?? [], [feed]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(initialComplex);
  const [buildingId, setBuildingId] = useState('');
  const [preferredArea, setPreferredArea] = useState(() => {
    const value = Number(new URLSearchParams(window.location.search).get('area'));
    return value > 0 && Number.isFinite(value) ? value : null;
  });
  const select = useRef((id: string) => {
    setSelectedId(id);
    setBuildingId('');
    setPreferredArea(null);
    const url = new URL(window.location.href);
    url.searchParams.set('complex', id);
    url.searchParams.delete('area');
    window.history.replaceState(null, '', url);
  }).current;

  useEffect(() => {
    const stop = new AbortController();
    fetch('/api/apt/directory', { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(20_000)]) })
      .then(response => { if (!response.ok) throw Error('APT_MAP_UNAVAILABLE'); return response.json(); })
      .then(data => { if (!stop.signal.aborted) setFeed(data); })
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [attempt]);

  const selected = feed?.directory.find(complex => complex.id === selectedId);
  const activeBuilding = selected?.buildingWalks?.find(block => block.id === buildingId);
  return <section aria-labelledby="market-title">
    <h1 id="market-title" className="text-2xl font-bold">지도·시세</h1>
    <div className="mb-3 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
      <span><span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-blue-700" />아파트</span>
      <span><span aria-hidden="true" className="mr-1.5 inline-block size-2 rotate-45 rounded-sm bg-violet-700" />정비사업</span>
    </div>
    {failed && <div role="alert" className="text-sm">지도·시세 데이터를 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>다시 시도</button></div>}
    {!feed && !failed && <p role="status">저장된 단지를 불러오는 중입니다.</p>}
    {feed && selectedId && !selected && <p className="mb-2 text-sm text-slate-600">요청한 단지를 찾을 수 없습니다. 지도에서 단지를 선택해 주세요.</p>}
    {feed && <div className={selected ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]' : ''}>
      {sdk ? <AptKakaoMap sdk={sdk} complexes={mapPoints} selected={selected && usablePoint(selected) ? selected : undefined}
        onSelect={select} onFailure={fallBackToLeaflet} activeBuilding={activeBuilding} onSelectBuilding={setBuildingId} /> :
        <ComplexMap complexes={feed.directory} selected={selected} onSelect={select} activeBuilding={activeBuilding} onSelectBuilding={setBuildingId} />}
      {selected && <div key={selected.id}><MarketDetails complex={selected} preferredArea={preferredArea} activeBuilding={activeBuilding} onSelectBuilding={setBuildingId} /></div>}
    </div>}
  </section>;
}
