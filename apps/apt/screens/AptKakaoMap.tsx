import { createAptMapViewport } from './aptMapViewport';
import { aptMascotBoundary, aptMascotZoomVisible, type MascotPoint, type MascotPolygons, type MascotProjection } from './aptPinWalk';
import { aptRentalMapLabel, type RentalMapLabel } from '../../../src/housing/aptRentalMap';
import { aptRecentMarketPin, aptRecentMarketPinText, aptMarketStart, aptMarketStartZoom } from './aptRecentMarketPin';
import { type RecentMarketPeaks } from '../../../src/housing/aptRecentMarketPeaks';
import { useEffect, useRef, useState } from 'react';
import { createLocationDot, type LocationPoint } from './AptMapLocation';
import { DistanceDrawing, type DistanceLayer, type ScreenPoint } from './AptDistanceMeasure';
import { aptLayerCaption } from '../../../src/housing/aptMetricDisplay';
import { aptMapAttribution, aptMapLabelPoint, aptMapReference, type AptMapDisplay } from '../../../src/housing/aptMapDisplay';
import { aptProjectAreaColor, loadAptComplexOutline, type AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { aptCatalogMapMarkers, catalogBoundaryRecordForSelection, type CatalogBounds, type CatalogBoundary } from '../../../src/housing/aptCatalogBoundaryTiles';
import { aptDisplayName } from '../../../src/housing/aptComplexNames';
import { aptProjectTimelineUrl, aptRedevelopmentPlaces } from '../../../src/housing/aptRedevelopmentPlaces';

type Point = [number, number];
type Position = { getLat(): number; getLng(): number };
type Bounds = { extend(point: Position): void; contain(point: Position): boolean; getSouthWest(): Position; getNorthEast(): Position };
type Overlay = { setMap(map: KakaoMap | null): void };
type KakaoMap = {
  setCenter(point: Position): void;
  getCenter(): Position;
  setLevel(level: number, options?: { anchor?: Position }): void;
  getLevel(): number;
  getBounds(): Bounds;
  setMinLevel(level: number): void;
  setMaxLevel(level: number): void;
  setDraggable(enabled: boolean): void;
  setZoomable(enabled: boolean): void;
  getProjection(): { containerPointFromCoords(point: Position): MascotPoint; coordsFromContainerPoint(point:MascotPoint): Position };
  setBounds(bounds: Bounds, paddingTop: number, paddingRight?: number, paddingBottom?: number, paddingLeft?: number): void;
  relayout(): void;
};
type KakaoMaps = {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => Position;
  LatLngBounds: new () => Bounds;
  Point: new (x:number,y:number)=>MascotPoint;
  Map: new (element: HTMLElement, options: { center: Position; level: number }) => KakaoMap;
  CustomOverlay: new (options: { position: Position; content: HTMLElement; clickable: boolean; zIndex: number; xAnchor?: number; yAnchor?: number }) => Overlay & { setPosition(position: Position): void; setZIndex(zIndex: number): void };
  Polygon: new (options: { path: Position[][]; strokeColor: string; strokeWeight: number; strokeStyle?: 'shortdash'; fillColor: string; fillOpacity: number; zIndex?: number }) => Overlay;
  event: {
    preventMap(): void;
    addListener(target: Overlay, event: 'mouseover' | 'mouseout' | 'click', fn: () => void): void;
    removeListener(target: Overlay, event: 'mouseover' | 'mouseout' | 'click', fn: () => void): void;
    addListener(target: KakaoMap, event: 'click', fn: (event: { latLng: Position }) => void): void;
    removeListener(target: KakaoMap, event: 'click', fn: (event: { latLng: Position }) => void): void;
    addListener(target: KakaoMap | Overlay, event: 'idle' | 'zoom_changed' | 'zoom_start' | 'dragstart' | 'bounds_changed', fn: () => void): void;
    removeListener(target: KakaoMap | Overlay, event: 'idle' | 'zoom_changed' | 'zoom_start' | 'dragstart' | 'bounds_changed', fn: () => void): void;
  };
};
type ComplexPoint = AptMapDisplay & { id: string; name: string; coordinates?: Point | null };
const kakaoMascotProjection=(map:KakaoMap,sdk:KakaoMaps):MascotProjection=>{
  const projection=map.getProjection();
  return {
    project:([lat,lng])=>projection.containerPointFromCoords(new sdk.LatLng(lat,lng)),
    unproject:({x,y})=>{const point=projection.coordsFromContainerPoint(new sdk.Point(x,y));return [point.getLat(),point.getLng()];},
  };
};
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

export function AptKakaoMap({ sdk, complexes, peaks, selected, userPoint, measurement, onSelect, onFailure, preserveViewport, onMapMotion, onMotionStart, onWalkOutline, previewSequence }: {
  sdk: KakaoMaps;
  userPoint?: LocationPoint;
  measurement?: DistanceLayer;
  peaks:RecentMarketPeaks;
  complexes: Array<ComplexPoint & { coordinates: Point }>;
  selected?: (ComplexPoint & { coordinates: Point }) | undefined;
  onSelect: (id: string, shape?: CatalogBoundary, anchor?: DOMRect, name?: string) => void;
  preserveViewport?: boolean;
  onMapMotion: (id:string,point:MascotPoint,name?:string,projection?:MascotProjection,farZoom?:boolean) => void;
  onMotionStart: () => void;
  previewSequence?:number;
  onWalkOutline: (id:string, polygons:MascotPolygons, interior:MascotPoint|undefined, projection:MascotProjection,farZoom:boolean) => void;
  onFailure: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const activeMap = useRef<KakaoMap | null>(null);
  const [pixels, setPixels] = useState<ScreenPoint[]>([]);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const catalogPins = useRef(new Map<string, InstanceType<KakaoMaps['CustomOverlay']>>());
  const renderPrices=useRef<() => void>(()=>{});
  const syncDirectory=useRef<(rows:typeof complexes) => void>(()=>{});
  const priceRows=useRef(peaks); priceRows.current=peaks;
  const initialSelection = useRef(selected);
  initialSelection.current = selected;
  const selectedPinFallback = useRef<{id:string;pin:Overlay} | undefined>(undefined);
  const [hasOutline, setHasOutline] = useState(false);
  const [showVerifiedCadastre,setShowVerifiedCadastre] = useState<AptOutlineSource>();

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const overlays: Overlay[] = [];
    const markers = new Map<string, HTMLButtonElement>();
    const point = (coordinates: Point) => new sdk.LatLng(...coordinates);
    let observer: ResizeObserver | undefined;
    let releaseCatalog = () => {};
    try {
      const initial = initialSelection.current;
      const map = new sdk.Map(element, { center: point(aptMapLabelPoint(initial) ?? initial?.coordinates ?? aptMarketStart), level: initial ? 3 : aptMarketStartZoom.kakao });
      activeMap.current = map;
      buttons.current = markers;
      const pinOverlays = new Map<string, InstanceType<KakaoMaps['CustomOverlay']>>();
      catalogPins.current = pinOverlays;
      function pin(position: Position, title: string, project: boolean, action: (button: HTMLButtonElement) => void, supplemental = false) {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = title;
        button.setAttribute('aria-label', title);
        button.className = project
          ? 'block size-4 rotate-45 rounded-sm border-2 border-white bg-violet-700 shadow-sm'
          : supplemental ? 'block size-3 rounded-full border-2 border-white bg-slate-600 shadow-sm aria-pressed:scale-150 aria-pressed:bg-blue-700'
          : 'block size-3 rounded-full border-2 border-white bg-blue-700 shadow-sm aria-pressed:scale-150 aria-pressed:border-blue-900 aria-pressed:bg-sky-400';
        button.dataset.pinClass=button.className;
        button.dataset.pinTitle=title;
        button.addEventListener('click', () => {
          if (!element.hasAttribute('data-measuring')) action(button);
        });
        const overlay = new sdk.CustomOverlay({ position, content: button, clickable: true, zIndex: 5 });
        overlay.setMap(map);
        if (project) overlays.push(overlay);
        return {button,overlay};
      }
      const rentalMarkers = new Map<string, RentalMapLabel>();
      const attach = (id: string, title: string, coords: Point, rental?: RentalMapLabel, shape?: CatalogBoundary) => {
        if (rental) rentalMarkers.set(id,rental);
        const item = pin(point(coords),title,false,button=>onSelect(id,shape,button.getBoundingClientRect(),title),!!shape);
        item.button.setAttribute('aria-pressed',String(initialSelection.current?.id===id));
        markers.set(id,item.button);
        pinOverlays.set(id,item.overlay);
        if (selectedPinFallback.current?.id === id) {
          selectedPinFallback.current.pin.setMap(null);
          selectedPinFallback.current=undefined;
        }
      };
      aptRedevelopmentPlaces.forEach(project => {
        const position = point([project.latitude, project.longitude]);
        pin(position, project.name + ' 진행이력 보기', true, () => window.location.assign(aptProjectTimelineUrl(project.id)));
      });
      const drawPrices=()=>{
        const close=map.getLevel()<=4;
        for(const [id,button] of markers) {
          const rental=rentalMarkers.get(id);
          const peak=close&&!rental?priceRows.current[id]:undefined;
          const key=close?[peak?.price,peak?.area,peak?.date,peak?.older].join('|'):'';
          if(button.dataset.peak===key)continue;
          button.dataset.peak=key;
          const title=button.dataset.pinTitle ?? '';
          button.title=close ? aptRecentMarketPinText(title,peak,rental).title : title;
          button.setAttribute('aria-label',button.title);
          if(close) {
            button.className='block rounded-md aria-pressed:ring-2 aria-pressed:ring-blue-700';
            button.replaceChildren(aptRecentMarketPin(title,peak,rental));
          } else {
            button.className=button.dataset.pinClass ?? '';
            button.replaceChildren();
          }
        }
      };
      renderPrices.current=drawPrices;
      const viewport = createAptMapViewport<(typeof complexes)[number]>([], {
        point: row => row.coordinates,
        samePin: (a,b) => aptDisplayName(a) === aptDisplayName(b) && aptRentalMapLabel(a) === aptRentalMapLabel(b),
        mount: (row,coords) => attach(row.id,aptDisplayName(row),coords,aptRentalMapLabel(row)),
        mountCatalog: shape => attach(shape[0],shape[1],shape[2],shape[6] ? '임대단지' : undefined,shape),
        unmount(id) {
          rentalMarkers.delete(id);
          pinOverlays.get(id)?.setMap(null);
          pinOverlays.delete(id);
          markers.delete(id);
        },
        refresh: drawPrices,
        load: aptCatalogMapMarkers,
      });
      const updateCatalog = () => {
        const b=map.getBounds(), sw=b.getSouthWest(), ne=b.getNorthEast();
        const view: CatalogBounds=[sw.getLat(),sw.getLng(),ne.getLat(),ne.getLng()];
        const zoom = map.getLevel();
        viewport.update({bounds:view, width:element.clientWidth, height:element.clientHeight,
          zoom, selected:initialSelection.current?.id, showCatalog:zoom<=5});
      };
      sdk.event.addListener(map,'idle',updateCatalog);
      const reanchor=()=>{
        const active=initialSelection.current;
        if(active)onMapMotion(active.id,map.getProjection().containerPointFromCoords(point(aptMapLabelPoint(active)??active.coordinates)),undefined,kakaoMascotProjection(map,sdk),!aptMascotZoomVisible('kakao',map.getLevel()));
      };
      sdk.event.addListener(map,'zoom_start',onMotionStart);
      sdk.event.addListener(map,'dragstart',onMotionStart);
      sdk.event.addListener(map,'idle',reanchor);
      releaseCatalog=()=>{
        syncDirectory.current=()=>{};
        renderPrices.current=()=>{};
        sdk.event.removeListener(map,'idle',updateCatalog);
        sdk.event.removeListener(map,'zoom_start',onMotionStart);
        sdk.event.removeListener(map,'dragstart',onMotionStart);
        sdk.event.removeListener(map,'idle',reanchor);
        viewport.dispose();
      };
      syncDirectory.current = rows => {
        viewport.replaceItems(rows);
        updateCatalog();
      };
      observer = new ResizeObserver(() => { map.relayout(); updateCatalog(); });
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
  }, [sdk, onSelect, onFailure, onMapMotion, onMotionStart]);

  useEffect(() => {
    syncDirectory.current(complexes);
  }, [complexes, sdk, onSelect, onFailure, onMapMotion, onMotionStart]);

  useEffect(()=>{renderPrices.current();},[peaks]);
  useEffect(() => {
    setHasOutline(false);
    setShowVerifiedCadastre(undefined);
    buttons.current.forEach((button, id) => button.setAttribute('aria-pressed', String(id === selected?.id)));
    const map = activeMap.current;
    if (!map || !selected) return;
    const position = new sdk.LatLng(...(aptMapLabelPoint(selected) ?? selected.coordinates));
    if (!preserveViewport) { map.setCenter(position); map.setLevel(3); onMapMotion(selected.id,map.getProjection().containerPointFromCoords(position),aptDisplayName(selected),undefined,!aptMascotZoomVisible('kakao',map.getLevel())); }
    const controller = new AbortController();
    const shapes: Overlay[] = [];
    let projectWalk: (()=>void) | undefined;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
    let outlineSource = selected.outlineSource;
    const reference = aptMapReference(selected);
    const stored = reference?.polygons ?? selected.outline;
    const outline = stored ? Promise.resolve(stored) : 'central' in selected ? Promise.resolve([]) :
      catalogBoundaryRecordForSelection(selected.id, selected.coordinates)
        .then(official => {
          if(signal.aborted) return [];
          if(official){outlineSource=official[5] ?? 'vworld';setShowVerifiedCadastre(outlineSource);return official[4];}
          return loadAptComplexOutline(selected.name, selected.coordinates, signal);
        });
    void outline.then(polygons => {
      if (signal.aborted || !polygons.length) return;
      const bounds = new sdk.LatLngBounds();
      bounds.extend(position);
      const middle = aptMapLabelPoint(selected, polygons, outlineSource);
      if (middle && !preserveViewport) {
        const pinPosition=new sdk.LatLng(...middle);
        const current=catalogPins.current.get(selected.id);
        if (current) current.setPosition(pinPosition);
        else {
          const rental=aptRentalMapLabel(selected);
          const pinContent=aptRecentMarketPin(aptDisplayName(selected),rental ? undefined : priceRows.current[selected.id],rental);
          pinContent.setAttribute('aria-hidden','true');
          const pin=new sdk.CustomOverlay({position:pinPosition,content:pinContent,clickable:false,zIndex:5});
          pin.setMap(map);
          selectedPinFallback.current={id:selected.id,pin};
        }
      }
      polygons.forEach(polygon => {
        const path = polygon.map(ring => ring.map(([lat, lng]) => {
          const vertex = new sdk.LatLng(lat, lng);
          bounds.extend(vertex);
          return vertex;
        }));
        const interim = !!reference || selected.outlineSource === 'project_area';
        const color = interim ? aptProjectAreaColor : '#1d4ed8';
        const shape = new sdk.Polygon({ path, strokeColor: color, strokeWeight: 3, ...(interim ? { strokeStyle: 'shortdash' } : {}), fillColor: color, fillOpacity: reference ? 0 : interim ? 0.04 : 0.10, zIndex:3 });
        shapes.push(shape);
        shape.setMap(map);
      });
      if (!preserveViewport) {
        map.setBounds(bounds, 24);
        if (map.getLevel() < 3) map.setLevel(3);
        onMapMotion(selected.id,map.getProjection().containerPointFromCoords(middle ? new sdk.LatLng(...middle) : position),aptDisplayName(selected),undefined,!aptMascotZoomVisible('kakao',map.getLevel()));
      }
      if (!reference && aptMascotBoundary(outlineSource, /^A\d{8}$/.test(selected.id) && polygons===selected.outline)) {
        projectWalk=()=>{
          const projection=map.getProjection();
          onWalkOutline(selected.id,
            polygons.map(polygon=>polygon.map(ring=>ring.map(([lat,lng])=>projection.containerPointFromCoords(new sdk.LatLng(lat,lng))))),
            middle ? projection.containerPointFromCoords(new sdk.LatLng(...middle)) : undefined,kakaoMascotProjection(map,sdk),!aptMascotZoomVisible('kakao',map.getLevel()));
        };
        sdk.event.addListener(map,'idle',projectWalk);
        projectWalk();
      }
      setHasOutline(true);
    }).catch(() => { /* A missing outline still leaves the complex selected. */ });
    return () => {
      controller.abort();
      if(projectWalk)sdk.event.removeListener(map,'idle',projectWalk);
      shapes.forEach(shape => shape.setMap(null));
      if(selectedPinFallback.current?.id === selected.id) {
        selectedPinFallback.current.pin.setMap(null);
        selectedPinFallback.current=undefined;
      }
    };
  }, [sdk, selected, preserveViewport, onWalkOutline, previewSequence, onMapMotion]);

  useEffect(() => {
    const map = activeMap.current;
    if (!map || !userPoint) return;
    const position = new sdk.LatLng(...userPoint);
    const marker = new sdk.CustomOverlay({
      position, content: createLocationDot(), clickable: false, xAnchor: 0.5, yAnchor: 0.5, zIndex: 20,
    });
    marker.setMap(map);
    if (map.getLevel() > aptMarketStartZoom.kakao) map.setLevel(aptMarketStartZoom.kakao);
    map.setCenter(position);
    return () => marker.setMap(null);
  }, [sdk, userPoint]);

  useEffect(() => {
    const map = activeMap.current;
    if (!map || !measurement) return;
    const project = () => {
      const projection = map.getProjection();
      setPixels(measurement.points.map(point => projection.containerPointFromCoords(new sdk.LatLng(...point))));
    };
    const add = ({ latLng }: { latLng: Position }) => measurement.addPoint?.([latLng.getLat(), latLng.getLng()]);
    project();
    const resize = new ResizeObserver(project);
    if (host.current) resize.observe(host.current);
    sdk.event.addListener(map, 'bounds_changed', project);
    sdk.event.addListener(map, 'idle', project);
    if (measurement.addPoint) sdk.event.addListener(map, 'click', add);
    return () => {
      resize.disconnect();
      sdk.event.removeListener(map, 'bounds_changed', project);
      sdk.event.removeListener(map, 'idle', project);
      sdk.event.removeListener(map, 'click', add);
    };
  }, [measurement, sdk]);

  const attribution = aptMapAttribution(selected, showVerifiedCadastre);
  return <div className="relative h-full min-w-0">
    <div ref={host} data-measuring={measurement ? (measurement.addPoint ? 'active' : 'finished') : undefined} aria-label="카카오맵 아파트와 정비사업 지도" className="relative z-0 h-full overflow-hidden bg-slate-100" />
    {measurement && <DistanceDrawing layer={measurement} pixels={pixels} />}
    {hasOutline && <a className="absolute left-2 top-2 z-10 max-w-[calc(100%-4.5rem)] rounded bg-white/90 px-1 text-[10px] text-slate-700" href={attribution.href}>{aptLayerCaption(attribution.label)}</a>}
  </div>;
}
