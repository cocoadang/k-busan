import { useEffect, useRef, useState } from 'react';
import { buildingLabel, highlightGates, type BuildingWalk } from '../housing/aptBuildingWalks';
import { loadAptComplexOutline } from '../housing/aptComplexOutline';
import { aptDisplayName } from '../housing/aptComplexNames';
import { aptProjectStatusUrl, aptRedevelopmentPlaces } from '../housing/aptRedevelopmentPlaces';

type Point = [number, number];
type Position = { getLat(): number; getLng(): number };
type Bounds = { extend(point: Position): void };
type Overlay = { setMap(map: KakaoMap | null): void };
type KakaoMap = {
  setCenter(point: Position): void;
  setLevel(level: number): void;
  getLevel(): number;
  setBounds(bounds: Bounds, padding: number): void;
  addControl(control: object, position: number): void;
  relayout(): void;
};
type KakaoMaps = {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => Position;
  LatLngBounds: new () => Bounds;
  Map: new (element: HTMLElement, options: { center: Position; level: number }) => KakaoMap;
  CustomOverlay: new (options: { position: Position; content: HTMLElement; clickable: boolean; zIndex: number }) => Overlay;
  Polygon: new (options: { path: Position[][]; strokeColor: string; strokeWeight: number; fillColor: string; fillOpacity: number }) => Overlay;
  ZoomControl: new () => object;
  ControlPosition: { TOPLEFT: number };
};
type ComplexPoint = { id: string; name: string; coordinates?: Point | null; buildingWalks?: BuildingWalk[] };
const getMaps = () => (window as Window & { kakao?: { maps?: KakaoMaps } }).kakao?.maps;

let loading: Promise<KakaoMaps | null> | undefined;
export function loadAptKakaoMaps() {
  loading ??= (async () => {
    const response = await fetch('/api/apt/map-config', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const { kakaoJavaScriptKey } = await response.json();
    if (typeof kakaoJavaScriptKey !== 'string' || !kakaoJavaScriptKey) return null;
    return new Promise<KakaoMaps | null>(resolve => {
      const script = document.createElement('script');
      const url = new URL('https://dapi.kakao.com/v2/maps/sdk.js');
      url.search = new URLSearchParams({ appkey: kakaoJavaScriptKey, autoload: 'false' }).toString();
      const finish = (maps: KakaoMaps | null) => {
        clearTimeout(timeout);
        if (!maps) script.remove();
        resolve(maps);
      };
      const timeout = window.setTimeout(() => finish(null), 8000);
      script.src = url.toString();
      script.async = true;
      script.onerror = () => finish(null);
      script.onload = () => {
        const maps = getMaps();
        if (maps?.load) maps.load(() => finish(maps.Map ? maps : null));
        else finish(null);
      };
      document.head.append(script);
    });
  })().catch(() => null);
  return loading;
}

export function AptKakaoMap({ sdk, complexes, selected, onSelect, onFailure, activeBuilding, onSelectBuilding }: {
  sdk: KakaoMaps;
  complexes: Array<ComplexPoint & { coordinates: Point }>;
  selected?: (ComplexPoint & { coordinates: Point }) | undefined;
  onSelect: (id: string) => void;
  onFailure: () => void;
  activeBuilding?: BuildingWalk;
  onSelectBuilding: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const activeMap = useRef<KakaoMap | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const initialSelection = useRef(selected);
  initialSelection.current = selected;
  const [hasOutline, setHasOutline] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const overlays: Overlay[] = [];
    const markers = new Map<string, HTMLButtonElement>();
    const bounds = new sdk.LatLngBounds();
    const point = (coordinates: Point) => new sdk.LatLng(...coordinates);
    let observer: ResizeObserver | undefined;
    try {
      const initial = initialSelection.current;
      const map = new sdk.Map(element, { center: point(initial?.coordinates ?? [37.48, 127.03]), level: initial ? 3 : 9 });
      activeMap.current = map;
      buttons.current = markers;
      map.addControl(new sdk.ZoomControl(), sdk.ControlPosition.TOPLEFT);
      function pin(position: Position, title: string, project: boolean, action: () => void) {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = title;
        button.setAttribute('aria-label', title);
        button.className = project
          ? 'block size-4 rotate-45 rounded-sm border-2 border-white bg-violet-700 shadow-sm'
          : 'block size-3 rounded-full border-2 border-white bg-blue-700 shadow-sm aria-pressed:scale-150 aria-pressed:border-blue-900 aria-pressed:bg-sky-400';
        button.addEventListener('click', action);
        const overlay = new sdk.CustomOverlay({ position, content: button, clickable: true, zIndex: 5 });
        overlay.setMap(map);
        overlays.push(overlay);
        return button;
      }
      complexes.forEach(complex => {
        const position = point(complex.coordinates);
        bounds.extend(position);
        markers.set(complex.id, pin(position, aptDisplayName(complex), false, () => onSelect(complex.id)));
      });
      aptRedevelopmentPlaces.forEach(project => {
        const position = point([project.latitude, project.longitude]);
        if (project.id.startsWith('gwacheon-')) bounds.extend(position);
        pin(position, project.name + ' 사업현황 보기', true, () => window.location.assign(aptProjectStatusUrl(project.id)));
      });
      if (!initial && complexes.length) map.setBounds(bounds, 30);
      observer = new ResizeObserver(() => map.relayout());
      observer.observe(element);
    } catch {
      onFailure();
    }
    return () => {
      observer?.disconnect();
      overlays.forEach(overlay => overlay.setMap(null));
      activeMap.current = null;
      element.replaceChildren();
    };
  }, [sdk, complexes, onSelect, onFailure]);

  useEffect(() => {
    setHasOutline(false);
    buttons.current.forEach((button, id) => button.setAttribute('aria-pressed', String(id === selected?.id)));
    const map = activeMap.current;
    if (!map || !selected) return;
    const position = new sdk.LatLng(...selected.coordinates);
    map.setCenter(position);
    map.setLevel(3);
    const controller = new AbortController();
    const shapes: Overlay[] = [];
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
    void loadAptComplexOutline(selected.name, selected.coordinates, signal).then(polygons => {
      if (signal.aborted || !polygons.length) return;
      const bounds = new sdk.LatLngBounds();
      bounds.extend(position);
      polygons.forEach(polygon => {
        const path = polygon.map(ring => ring.map(([lat, lng]) => {
          const vertex = new sdk.LatLng(lat, lng);
          bounds.extend(vertex);
          return vertex;
        }));
        const shape = new sdk.Polygon({ path, strokeColor: '#1d4ed8', strokeWeight: 3, fillColor: '#1d4ed8', fillOpacity: 0.10 });
        shapes.push(shape);
        shape.setMap(map);
      });
      map.setBounds(bounds, 24);
      if (map.getLevel() < 3) map.setLevel(3);
      setHasOutline(true);
    }).catch(() => { /* A missing outline still leaves the complex selected. */ });
    return () => {
      controller.abort();
      shapes.forEach(shape => shape.setMap(null));
    };
  }, [sdk, selected, complexes]);

  useEffect(() => {
    const map = activeMap.current;
    if (!map || !selected?.buildingWalks?.length) return;
    const overlays: Overlay[] = [];
    for (const [index, block] of selected.buildingWalks.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = buildingLabel(block, index);
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(block.id === activeBuilding?.id));
      button.className = 'block size-4 rounded border-2 border-white bg-teal-700 shadow aria-pressed:bg-orange-600';
      button.addEventListener('click', () => onSelectBuilding(block.id));
      const marker = new sdk.CustomOverlay({ position: new sdk.LatLng(block.point.lat, block.point.lng),
        content: button, clickable: true, zIndex: 8 });
      marker.setMap(map);
      overlays.push(marker);
    }
    for (const gate of highlightGates(activeBuilding)) {
      const pin = document.createElement('span');
      pin.title = gate.label + (gate.registered ? '' : ' (추정)');
      pin.className = 'block size-3 rounded-full border-2 border-white shadow ' + (gate.registered ? 'bg-green-700' : 'bg-amber-700');
      const marker = new sdk.CustomOverlay({ position: new sdk.LatLng(gate.point.lat, gate.point.lng),
        content: pin, clickable: false, zIndex: 9 });
      marker.setMap(map);
      overlays.push(marker);
    }
    return () => overlays.forEach(marker => marker.setMap(null));
  }, [sdk, selected, complexes, activeBuilding, onSelectBuilding]);

  return <div className="relative min-w-0">
    <div ref={host} aria-label="카카오맵 아파트와 정비사업 지도" className="relative z-0 h-[48vh] min-h-[330px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:h-[72vh]" />
    {hasOutline && <a className="absolute bottom-1 left-12 z-10 rounded bg-white/90 px-1 text-[10px] text-slate-700" href="https://www.openstreetmap.org/copyright">단지 경계 © OpenStreetMap</a>}
  </div>;
}
