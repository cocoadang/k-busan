import { useEffect, useRef, useState } from 'react';
import { aptOutlineLabelPoint, outlineAttribution, loadAptComplexOutline, type AptOutline, type AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { catalogBoundaries, type CatalogBounds } from '../../../src/housing/aptCatalogBoundaryTiles';
import { aptDisplayName } from '../../../src/housing/aptComplexNames';
import { aptProjectTimelineUrl, aptRedevelopmentPlaces } from '../../../src/housing/aptRedevelopmentPlaces';

type Point = [number, number];
type Position = { getLat(): number; getLng(): number };
type Bounds = { extend(point: Position): void; contain(point: Position): boolean; getSouthWest(): Position; getNorthEast(): Position };
type Overlay = { setMap(map: KakaoMap | null): void };
type KakaoMap = {
  setCenter(point: Position): void;
  setLevel(level: number): void;
  getLevel(): number;
  getBounds(): Bounds;
  setMinLevel(level: number): void;
  setMaxLevel(level: number): void;
  setDraggable(enabled: boolean): void;
  setZoomable(enabled: boolean): void;
  getProjection(): { containerPointFromCoords(point: Position): {x: number; y: number} };
  setBounds(bounds: Bounds, paddingTop: number, paddingRight?: number, paddingBottom?: number, paddingLeft?: number): void;
  relayout(): void;
};
type KakaoMaps = {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => Position;
  LatLngBounds: new () => Bounds;
  Map: new (element: HTMLElement, options: { center: Position; level: number }) => KakaoMap;
  CustomOverlay: new (options: { position: Position; content: HTMLElement; clickable: boolean; zIndex: number }) => Overlay & { setPosition(position: Position): void };
  Polygon: new (options: { path: Position[][]; strokeColor: string; strokeWeight: number; fillColor: string; fillOpacity: number; zIndex?: number }) => Overlay;
  event: {
    preventMap(): void;
    addListener(target: KakaoMap | Overlay, event: 'idle' | 'zoom_changed' | 'click', fn: () => void): void;
    removeListener(target: KakaoMap | Overlay, event: 'idle' | 'zoom_changed' | 'click', fn: () => void): void;
  };
};
type ComplexPoint = { id: string; name: string; coordinates?: Point | null; outline?: AptOutline; outlineSource?: AptOutlineSource; outlineReference?: string };
const getMaps = () => (window as Window & { kakao?: { maps?: KakaoMaps } }).kakao?.maps;

let loading: Promise<KakaoMaps | null> | undefined;
export function loadAptKakaoMaps() {
  loading ??= (async () => {
    const response = await fetch('/api/apt/map-config', { signal: AbortSignal.timeout(8000) });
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
      const timeout = window.setTimeout(() => finish(null), 15_000);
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

export function AptKakaoMap({ sdk, complexes, selected, onSelect, onFailure }: {
  sdk: KakaoMaps;
  complexes: Array<ComplexPoint & { coordinates: Point }>;
  selected?: (ComplexPoint & { coordinates: Point }) | undefined;
  onSelect: (id: string) => void;
  onFailure: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const activeMap = useRef<KakaoMap | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const catalogPins = useRef(new Map<string, InstanceType<KakaoMaps['CustomOverlay']>>());
  const [catalogVisible,setCatalogVisible] = useState(false);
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
    let releaseCatalog = () => {};
    let positionSequence = 0;
    try {
      const initial = initialSelection.current;
      const map = new sdk.Map(element, { center: point(aptOutlineLabelPoint(initial?.outline) ?? initial?.coordinates ?? [37.48, 127.03]), level: initial ? 3 : 9 });
      activeMap.current = map;
      buttons.current = markers;
      const pinOverlays = new Map<string, InstanceType<KakaoMaps['CustomOverlay']>>();
      catalogPins.current = pinOverlays;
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
        return {button,overlay};
      }
      complexes.forEach(complex => {
        const position = point(aptOutlineLabelPoint(complex.outline) ?? complex.coordinates);
        bounds.extend(position);
        const marker = pin(position,aptDisplayName(complex),false,()=>onSelect(complex.id));
        markers.set(complex.id,marker.button);
        pinOverlays.set(complex.id,marker.overlay);
      });
      aptRedevelopmentPlaces.forEach(project => {
        const position = point([project.latitude, project.longitude]);
        if (project.id.startsWith('gwacheon-')) bounds.extend(position);
        pin(position, project.name + ' 진행이력 보기', true, () => window.location.assign(aptProjectTimelineUrl(project.id)));
      });
      const liveIds = new Set(complexes.map(x=>x.id));
      let shapes: {overlay:Overlay; click:()=>void}[] = [];
      let tooltip: Overlay | undefined;
      const hideTooltip = () => {tooltip?.setMap(null);tooltip=undefined;};
      const clearShapes = () => {
        for(const {overlay,click} of shapes) {sdk.event.removeListener(overlay,'click',click);overlay.setMap(null);}
        shapes=[];
      };
      const updateCatalog = () => {
        const sequence=++positionSequence;
        const b=map.getBounds(), sw=b.getSouthWest(), ne=b.getNorthEast();
        const view: CatalogBounds=[sw.getLat(),sw.getLng(),ne.getLat(),ne.getLng()];
        if(map.getLevel()>5){hideTooltip();clearShapes();setCatalogVisible(false);return;}
        void catalogBoundaries(view).then(rows=>{
          if(sequence!==positionSequence)return;
          clearShapes();
          for(const [id,name,coords,,outline] of rows){
            const click=()=>{
              sdk.event.preventMap();
              hideTooltip();
              if(liveIds.has(id)){onSelect(id);return;}
              const label=document.createElement('span');
              label.className='rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium shadow-sm';
              label.textContent=name+' · 시세 미연결';
              tooltip=new sdk.CustomOverlay({position:point(coords),content:label,clickable:false,zIndex:6});
              tooltip.setMap(map);
            };
            for(const poly of outline){
              const overlay=new sdk.Polygon({path:poly.map(ring=>ring.map(point)),strokeColor:'#475569',strokeWeight:2,fillColor:'#94a3b8',fillOpacity:.13,zIndex:0});
              sdk.event.addListener(overlay,'click',click);
              overlay.setMap(map);shapes.push({overlay,click});
            }
          }
          setCatalogVisible(shapes.length>0);
        }).catch(()=>{if(sequence===positionSequence){clearShapes();setCatalogVisible(false);}});
      };
      sdk.event.addListener(map,'idle',updateCatalog);
      sdk.event.addListener(map,'click',hideTooltip);
      releaseCatalog=()=>{
        ++positionSequence;
        sdk.event.removeListener(map,'idle',updateCatalog);
        sdk.event.removeListener(map,'click',hideTooltip);
        hideTooltip();
        clearShapes();
      };
      updateCatalog();
      if (!initial && complexes.length) map.setBounds(bounds, 30);
      observer = new ResizeObserver(() => map.relayout());
      observer.observe(element);
    } catch {
      onFailure();
    }
    return () => {
      observer?.disconnect();
      releaseCatalog();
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
    const position = new sdk.LatLng(...(aptOutlineLabelPoint(selected.outline) ?? selected.coordinates));
    map.setCenter(position);
    map.setLevel(3);
    const controller = new AbortController();
    const shapes: Overlay[] = [];
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
    const outline = selected.outline ? Promise.resolve(selected.outline) : loadAptComplexOutline(selected.name, selected.coordinates, signal);
    void outline.then(polygons => {
      if (signal.aborted || !polygons.length) return;
      const bounds = new sdk.LatLngBounds();
      bounds.extend(position);
      const middle = aptOutlineLabelPoint(polygons);
      if(middle)catalogPins.current.get(selected.id)?.setPosition(new sdk.LatLng(...middle));
      polygons.forEach(polygon => {
        const path = polygon.map(ring => ring.map(([lat, lng]) => {
          const vertex = new sdk.LatLng(lat, lng);
          bounds.extend(vertex);
          return vertex;
        }));
        const shape = new sdk.Polygon({ path, strokeColor: '#1d4ed8', strokeWeight: 3, fillColor: '#1d4ed8', fillOpacity: 0.10, zIndex:3 });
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


  const attribution = outlineAttribution(selected?.outlineSource, selected?.outlineReference);
  return <div className="relative h-full min-w-0">
    <div ref={host} aria-label="카카오맵 아파트와 정비사업 지도" className="relative z-0 h-full overflow-hidden bg-slate-100" />
    {catalogVisible && <a className="absolute right-2 bottom-6 z-10 rounded bg-white/90 px-1 text-[10px] text-slate-700" href={outlineAttribution('vworld').href}>단지 경계 · 브이월드</a>}
    {hasOutline && <a className="absolute left-2 top-2 z-10 rounded bg-white/90 px-1 text-[10px] text-slate-700" href={attribution.href}>{attribution.label}</a>}
  </div>;
}
