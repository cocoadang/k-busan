import type { AptMapPin } from '../../../src/housing/aptMapDelivery';
import { createAptMapViewport } from './aptMapViewport';
import { aptMascotBoundary, aptMascotZoomVisible, type MascotPoint, type MascotPolygons, type MascotProjection } from './aptPinWalk';
import { aptLeafletMascotProjection } from './aptLeafletMascotProjection';
import { aptRecentMarketPin, aptRecentMarketPinText, aptMarketStart, aptMarketStartZoom } from './aptRecentMarketPin';
import { type RecentMarketPeak, type RecentMarketPeaks } from '../../../src/housing/aptRecentMarketPeaks';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { createLocationDot, type LocationPoint } from './AptMapLocation';
import { DistanceDrawing, type DistanceLayer, type ScreenPoint } from './AptDistanceMeasure';
import { aptLayerCaption } from '../../../src/housing/aptMetricDisplay';
import { aptMapAttribution, aptMapLabelPoint, aptMapReference } from '../../../src/housing/aptMapDisplay';
import { isAptReferenceOutline, aptProjectAreaColor, loadAptComplexOutline, type AptOutline, type AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { aptCatalogMapMarkers, catalogBoundaryRecordForSelection, type CatalogBoundary } from '../../../src/housing/aptCatalogBoundaryTiles';
import { aptDisplayName } from '../../../src/housing/aptComplexNames';
import 'leaflet/dist/leaflet.css';
import { type Complex } from './ApartmentBudgetSearch';
import { aptRentalMapLabel, type RentalMapLabel } from '../../../src/housing/aptRentalMap';
import { aptProjectTimelineUrl, aptRedevelopmentPlaces } from '../../../src/housing/aptRedevelopmentPlaces';
import { usablePoint } from './aptUsablePoint';

const supplementalMarkerStyle = (active: boolean, peak?:RecentMarketPeak, supplemental = true, name?:string,rental?:RentalMapLabel) => L.divIcon({
  ...(name ? {className:active?'rounded-md ring-2 ring-blue-700':'',html:aptRecentMarketPin(name,peak,rental),iconSize:peak?[48,32]:[76,32],iconAnchor:peak?[24,16]:[38,16]} : {

  className: '',
  html: active
    ? '<span class="block size-4 rounded-full border-2 border-blue-900 bg-sky-400 shadow-sm" aria-hidden="true"></span>'
    : supplemental ? '<span class="block size-3 rounded-full border-2 border-white bg-slate-600 shadow-sm" aria-hidden="true"></span>'
      : '<span class="block size-3 rounded-full border-2 border-white bg-blue-700 shadow-sm" aria-hidden="true"></span>',
  iconSize: active ? [16,16] : [12,12], iconAnchor: active ? [8,8] : [6,6],
  }),
});
const projectStyle = L.divIcon({
  className: '',
  html: '<span class="block size-4 rotate-45 rounded-sm border-2 border-white bg-violet-700 shadow-sm" aria-hidden="true"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export default function ComplexMap({ complexes, selected, userPoint, measurement, onSelect, peaks, preserveViewport, onMapMotion, onMotionStart, onWalkOutline, previewSequence }: {
  userPoint?: LocationPoint;
  measurement?: DistanceLayer;
  complexes: AptMapPin[]; peaks:RecentMarketPeaks; selected: Complex | undefined; onSelect: (id: string, shape?: CatalogBoundary, anchor?: DOMRect, name?: string) => void;
  preserveViewport?: boolean; onMapMotion: (id:string,point:MascotPoint,name?:string,projection?:MascotProjection,farZoom?:boolean) => void;
  onMotionStart: () => void;
  previewSequence?:number;
  onWalkOutline: (id:string, polygons:MascotPolygons, interior:MascotPoint|undefined, projection:MascotProjection,farZoom:boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [pixels, setPixels] = useState<ScreenPoint[]>([]);
  const markers = useRef(new Map<string, L.Marker>());
  const supplementalPins = useRef(new Map<string,L.Marker>());
  const selectedPinFallback = useRef<{id:string;pin:L.Marker}|undefined>(undefined);
  const outlines = useRef(new Map<string, AptOutline>());
  const cadastral = useRef(new Map<string,AptOutlineSource>());
  const [showVerifiedCadastre,setShowVerifiedCadastre] = useState<AptOutlineSource>();
  const renderPrices=useRef<() => void>(()=>{});
  const syncDirectory=useRef<(rows:AptMapPin[]) => void>(()=>{});
  const priceRows=useRef(peaks); priceRows.current=peaks;
  const selection = useRef(selected);
  selection.current = selected;

  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current, { zoomControl: false }).setView(aptMarketStart, aptMarketStartZoom.leaflet);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    const items = new Map<string, L.Marker>();
    const rentalMarkers = new Map<string, RentalMapLabel>();
    const attach = (id: string, title: string, point: [number,number], rental?: RentalMapLabel, shape?: CatalogBoundary) => {
      if (rental) rentalMarkers.set(id,rental);
      const name = document.createElement('span');
      name.textContent = title;
      const marker = L.marker(point,{icon:supplementalMarkerStyle(false,undefined,!!shape),title,keyboard:true,riseOnHover:!shape}).bindTooltip(name)
        .on('click', () => onSelect(id,shape,marker.getElement()?.getBoundingClientRect(),title)).addTo(instance);
      (shape ? supplementalPins.current : items).set(id,marker);
      if (selectedPinFallback.current?.id === id) {
        selectedPinFallback.current.pin.remove();
        selectedPinFallback.current=undefined;
      }
    };
    for (const project of aptRedevelopmentPlaces) {
      const point: L.LatLngTuple = [project.latitude, project.longitude];
      const name = document.createElement('span');
      name.textContent = project.name;
      const marker = L.marker(point, { icon: projectStyle, title: project.name, keyboard: true, riseOnHover: true })
        .bindTooltip(name).on('click', () => {
          if (!host.current?.hasAttribute('data-measuring')) window.location.assign(aptProjectTimelineUrl(project.id));
        }).addTo(instance);
      marker.getElement()?.setAttribute('aria-label', project.name + ' 진행이력 보기');
    }
    const rendered=new Map<string,string>();
    const drawPrices=()=>{
      const close=instance.getZoom()>=15;
      for (const [id,marker] of [...items,...supplementalPins.current]) {
        const rental=rentalMarkers.get(id);
        const peak=close&&!rental?priceRows.current[id]:undefined;
        const active=selection.current?.id===id;
        const key=[active,close,peak?.price,peak?.area,peak?.date,peak?.older].join('|');
        if(rendered.get(id)===key)continue;
        rendered.set(id,key);
        const title=marker.options.title ?? '';
        marker.setIcon(supplementalMarkerStyle(active,peak,!items.has(id),close ? title : undefined,rental));
        marker.setZIndexOffset(active?100:0);
        const el=marker.getElement();
        if(el){
          el.title=close ? aptRecentMarketPinText(title,peak,rental).title : title;
          el.setAttribute('aria-label',el.title);
        }
      }
    };
    renderPrices.current=drawPrices;
    const viewport = createAptMapViewport<AptMapPin>([], {
      point: row => usablePoint(row) ? row.coordinates : undefined,
      samePin: (a,b) => aptDisplayName(a) === aptDisplayName(b) && aptRentalMapLabel(a) === aptRentalMapLabel(b),
      mount: (row,point) => attach(row.id,aptDisplayName(row),point,aptRentalMapLabel(row)),
      mountCatalog: shape => attach(shape[0],shape[1],shape[2],shape[6] ? '임대단지' : undefined,shape),
      unmount(id) {
        (items.get(id) ?? supplementalPins.current.get(id))?.remove();
        items.delete(id);
        supplementalPins.current.delete(id);
        rentalMarkers.delete(id);
        rendered.delete(id);
      },
      refresh: drawPrices,
      load: aptCatalogMapMarkers,
    });
    const updateCatalog=()=>{
      const bounds=instance.getBounds();
      const zoom=instance.getZoom();
      const { x:width, y:height } = instance.getSize();
      viewport.update({bounds:[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()],
        width, height, zoom, selected:selection.current?.id, showCatalog:zoom>=13});
    };
    instance.on('moveend',updateCatalog);
    const reanchor = () => {
      const active=selection.current;
      if(active && usablePoint(active)) onMapMotion(active.id,instance.latLngToContainerPoint(aptMapLabelPoint(active)??active.coordinates),undefined,aptLeafletMascotProjection(instance),!aptMascotZoomVisible('leaflet',instance.getZoom()));
    };
    instance.on('movestart zoomstart',onMotionStart);
    instance.on('moveend',reanchor);
    map.current = instance;
    markers.current = items;
    const target = selection.current;
    if (!preserveViewport && target && usablePoint(target)) instance.setView(aptMapLabelPoint(target) ?? target.coordinates, 17, { animate: false });
    const resize = new ResizeObserver(() => {
      if (map.current === instance) instance.invalidateSize({ animate: false });
    });
    resize.observe(host.current);
    syncDirectory.current = rows => {
      viewport.replaceItems(rows);
      updateCatalog();
    };
    return () => {
      resize.disconnect();
      syncDirectory.current=()=>{};
      renderPrices.current=()=>{};
      instance.off('moveend',updateCatalog);
      instance.off('movestart zoomstart',onMotionStart);
      instance.off('moveend',reanchor);
      viewport.dispose();
      instance.remove();
      map.current = null;
      markers.current = new Map();
    };
  }, [onSelect, onMapMotion, onMotionStart]);

  useEffect(() => {
    syncDirectory.current(complexes);
  }, [complexes, onSelect, onMapMotion, onMotionStart]);

  useEffect(()=>{renderPrices.current();},[peaks]);
  useEffect(() => {
    setShowVerifiedCadastre(undefined);
    renderPrices.current();
    if (!selected || !usablePoint(selected)) return;
    const instance = map.current;
    if (!instance) return;
    if (!preserveViewport) instance.setView(aptMapLabelPoint(selected) ?? selected.coordinates, 17, { animate: false });
    const selectedId = selected.id;
    const reference = aptMapReference(selected);
    if (!preserveViewport) onMapMotion(selectedId,instance.latLngToContainerPoint(aptMapLabelPoint(selected)??selected.coordinates),aptDisplayName(selected),undefined,!aptMascotZoomVisible('leaflet',instance.getZoom()));
    const controller = new AbortController();
    let outline: L.Polygon | undefined;
    let projectWalk: (()=>void) | undefined;
    function showOutline(polygons: Awaited<ReturnType<typeof loadAptComplexOutline>>) {
      if (!polygons.length || controller.signal.aborted || map.current !== instance) return;
      const interim = !!reference || isAptReferenceOutline(selected?.outlineSource);
      outline = L.polygon(polygons, { color: interim ? aptProjectAreaColor : '#1d4ed8', weight: 3, ...(interim ? { dashArray: '6 4' } : {}), fillOpacity: reference ? 0 : interim ? 0.04 : 0.10, interactive: false }).addTo(instance);
      const middle=aptMapLabelPoint(selected, polygons, cadastral.current.get(selectedId) ?? selected.outlineSource);
      const dot=markers.current.get(selectedId);
      if (middle && !preserveViewport) {
        const actual = dot ?? supplementalPins.current.get(selectedId);
        if (actual) actual.setLatLng(middle);
        else {
          const pin=L.marker(middle,{icon:supplementalMarkerStyle(true,priceRows.current[selectedId],true,aptDisplayName(selected)),interactive:false,keyboard:false}).addTo(instance);
          selectedPinFallback.current={id:selectedId,pin};
        }
      }

      if (!preserveViewport) {
        instance.fitBounds(outline.getBounds(), { padding: [24, 24], maxZoom: 17, animate: false });
        onMapMotion(selectedId,instance.latLngToContainerPoint(middle??selected.coordinates!),aptDisplayName(selected),undefined,!aptMascotZoomVisible('leaflet',instance.getZoom()));
      }
      if (!reference && aptMascotBoundary(cadastral.current.get(selectedId) ?? selected.outlineSource,
        /^A\d{8}$/.test(selectedId) && polygons===selected.outline)) {
        projectWalk=()=>onWalkOutline(selectedId,
          polygons.map(polygon=>polygon.map(ring=>ring.map(point=>instance.latLngToContainerPoint(point)))),
          middle ? instance.latLngToContainerPoint(middle) : undefined, aptLeafletMascotProjection(instance),!aptMascotZoomVisible('leaflet',instance.getZoom()));
        instance.on('moveend resize',projectWalk);
        projectWalk();
      }
    }
    const cached = reference?.polygons ?? selected.outline ?? outlines.current.get(selected.id);
    if (cached) {
      setShowVerifiedCadastre(cadastral.current.get(selected.id));
      showOutline(cached);
    }
    else if (!('central' in selected)) void catalogBoundaryRecordForSelection(selected.id, selected.coordinates)
      .then(official => {
        if (controller.signal.aborted) return [];
        if(official){const source=official[5] ?? 'vworld';cadastral.current.set(selected.id,source);setShowVerifiedCadastre(source);return official[4];}
        return loadAptComplexOutline(selected.name, selected.coordinates, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
      })
      .then(polygons => { if (!controller.signal.aborted) { outlines.current.set(selectedId, polygons); showOutline(polygons); } })
      .catch(() => { /* Keep the selected map marker when boundary data is unavailable. */ });
    return () => {
      controller.abort(); outline?.remove();
      if(projectWalk)instance.off('moveend resize',projectWalk);
      if(selectedPinFallback.current?.id===selectedId){
        selectedPinFallback.current.pin.remove();
        selectedPinFallback.current=undefined;
      }
    };
  }, [selected, preserveViewport, onWalkOutline, previewSequence, onMapMotion]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !userPoint) return;
    const marker = L.marker(userPoint, {
      icon: L.divIcon({ html: createLocationDot(), className: '', iconSize: [18, 18], iconAnchor: [9, 9] }),
      interactive: false, keyboard: false, zIndexOffset: 10000,
    }).addTo(instance);
    instance.setView(userPoint, Math.max(instance.getZoom(), aptMarketStartZoom.leaflet), { animate: false });
    return () => { marker.remove(); };
  }, [userPoint]);

  useEffect(() => {
    const instance = map.current;
    if (!measurement || !instance) return;
    const project = () => setPixels(measurement.points.map(point => instance.latLngToContainerPoint(point)));
    const add = ({ latlng }: L.LeafletMouseEvent) => measurement.addPoint?.([latlng.lat, latlng.lng]);
    project();
    instance.on('move zoom resize', project);
    if (measurement.addPoint) instance.on('click', add);
    return () => {
      instance.off('move zoom resize', project);
      instance.off('click', add);
    };
  }, [measurement]);

  const attribution = aptMapAttribution(selected, showVerifiedCadastre);
  return <div className="relative h-full min-w-0">
    <div ref={host} data-measuring={measurement ? (measurement.addPoint ? 'active' : 'finished') : undefined} aria-label="아파트와 정비사업 지도" className="relative z-0 h-full bg-slate-100" />
    {measurement && <DistanceDrawing layer={measurement} pixels={pixels} />}
    {selected && (selected.outlineSource || showVerifiedCadastre || aptMapReference(selected)) && <a className="absolute left-2 top-2 z-10 max-w-[calc(100%-4.5rem)] rounded bg-white/90 px-1 text-[10px] text-slate-700" href={attribution.href}>{aptLayerCaption(attribution.label)}</a>}
  </div>;
}
