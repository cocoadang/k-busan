import { aptMapDisplaysSchoolNotice } from '../../../src/housing/aptSchoolEnrollmentNotice';
import { aptMascotBoundary, aptMascotZoomVisible, aptMascotPathContained, aptMascotPointContained, aptMascotSegmentLengths, aptPinWalk, type MascotGeoPoint, type MascotPoint, type MascotPolygons, type MascotProjection } from './aptPinWalk';
import { aptLeafletMascotProjection } from './aptLeafletMascotProjection';
import { AptMarketStationReference } from './AptMarketStationReference';
import { AptPinPreview, type AptPinAnchor, aptPinAnchor } from './AptPinPreview';
import { aptRecentMarketPin, aptRecentMarketPinText, aptMarketStart, aptMarketStartZoom } from './aptRecentMarketPin';
import { recentMarketPeakBasis, type RecentMarketPeak, type RecentMarketPeaks } from '../../../src/housing/aptRecentMarketPeaks';
import { aptDisplayRoadAddress, aptParcelCorrectionAddress } from '../../../src/housing/aptRoadAddress';
import { fetchAptMapTerrain } from '../../../src/housing/aptCatalogTerrain';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import L from 'leaflet';
import { X } from 'lucide-react';
import { AptKakaoMap, loadAptKakaoMaps } from './AptKakaoMap';
import { createLocationDot, MapTools, useMapLocation, type LocationPoint } from './AptMapLocation';
import { DistanceDrawing, DistancePanel, useDistanceMeasure, type DistanceLayer, type ScreenPoint } from './AptDistanceMeasure';
import { aptMapAttribution, aptMapLabelPoint, aptMapReference } from '../../../src/housing/aptMapDisplay';
import { isAptReferenceOutline, aptProjectAreaColor, loadAptComplexOutline, type AptOutline, type AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { fetchAptCatalogFacts, type AptCatalogFacts } from '../../../src/housing/aptCatalogFacts';
import { fetchCatalogAptHexAccess, type AptHexAccess } from '../../../src/housing/aptHexAccess';
import { aptReviewedConstruction, hasAptReviewedConstruction } from '../../../src/housing/aptReviewedConstruction';
import { aptMapRadar } from '../../../src/housing/aptMapRadar';
import { hasVerifiedAptMarketBackfill } from '../../../src/housing/aptMarketBackfillAvailability';
import { fetchAptCatalogMapExtras, type AptCatalogMapExtras } from '../../../src/housing/aptCatalogMapDetails';
import { aptCatalogMapMarkers, catalogVerifiedPoint, catalogBoundaryRecordForSelection, canonicalAptMapId, canonicalAptMapPoints, verifiedAptParcelCorrections,type CorrectedAptParcel, type CatalogBoundary, type CatalogVerifiedPoint } from '../../../src/housing/aptCatalogBoundaryTiles';
import { readAptLocationScore, type AptLocationGrade } from '../../../src/housing/aptLocationScores';
import { aptComplexGroup, aptDisplayName } from '../../../src/housing/aptComplexNames';
import { mixedTenureOwnershipId, mixedTenureHouseholds } from '../../../src/housing/aptMixedTenure';
import 'leaflet/dist/leaflet.css';
import './aptPinPreview.css';
import './aptDistance.css';
import { ApartmentFacts, aptCompletionYearLabel, LocationRadar, LocationScoreEvidence, CatalogJointSchoolNote, SchoolEnrollmentNote, RepresentativeSchoolDetail, type Complex } from './ApartmentBudgetSearch';
import { aptRentalMapLabel, type RentalMapLabel } from '../../../src/housing/aptRentalMap';
import AptMarketPrices from './AptMarketPrices';
import { RaemianSurFloorPlans } from './RaemianSurFloorPlans';
import floorPlanCatalog from '../../../src/housing/largeApartmentCatalog.json';
import { aptProjectTimelineUrl, aptRedevelopmentPlaces } from '../../../src/housing/aptRedevelopmentPlaces';

// Exact IDs validated against the currently published catalogue tile inventory.
// No new geometry or name-based joins.
const auditedTileBoundaryIds = new Set(`A44176609 A44376001 A43106004 A42122002 A10019972 A10020401 A10023729 A10028126 A45015006 A48301003 A10027395 A10027927 A41204002 A41207003 A41222305 A41031505 A41036017 A41078301 A10027438 A10023863 A10024093 A10024195 A10025331 A10027148 A47206005 A47274216 A47274217 A47294817 A47294820 A44722001 A44772903 A43574905 A43575904 A44671901 A10023985 A10026308 A10026683 A41311001 A41382602 A41383123 A41383125 A41383126 A41383127 A41383133 A41383137 A41383141 A41390109 A45682101 A10025919 A10026155 A10027488 A41506017 A41574406 A41576912 A47172601 A10026793 A44592104 A44592105 A10020247 A44516022 A10020154 A10022654 A10026963 A10026991 A48208003 A48782312`.split(' '));

function usablePoint(complex: Complex): complex is Complex & { coordinates: [number, number] } {
  const point = complex.coordinates;
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132;
}

const floorPlanNames = new Set(floorPlanCatalog.apartments.map(apartment => apartment.name));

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

function ComplexMap({ complexes, selected, userPoint, measurement, onSelect, peaks, preserveViewport, onMapMotion, onMotionStart, onWalkOutline, previewSequence }: {
  userPoint?: LocationPoint;
  measurement?: DistanceLayer;
  complexes: Complex[]; peaks:RecentMarketPeaks; selected: Complex | undefined; onSelect: (id: string, shape?: CatalogBoundary, anchor?: DOMRect, name?: string) => void;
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
    const rentalMarkers = new Map(complexes.flatMap(complex=>{const kind=aptRentalMapLabel(complex);return kind ? [[complex.id,kind] as const] : [];}));
    for (const complex of complexes) {
      if (!usablePoint(complex)) continue;
      const name = document.createElement('span');
      name.textContent = aptDisplayName(complex);
      const point = aptMapLabelPoint(complex) ?? complex.coordinates;
      const marker = L.marker(point,{icon:supplementalMarkerStyle(false,undefined,false),title:aptDisplayName(complex),keyboard:true,riseOnHover:true}).bindTooltip(name)
        .on('click', () => onSelect(complex.id,undefined,marker.getElement()?.getBoundingClientRect(),aptDisplayName(complex))).addTo(instance);
      items.set(complex.id, marker);
    }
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
    const supplementalMarkers=L.layerGroup().addTo(instance);
    const resetSupplemental = () => {
      for (const id of supplementalPins.current.keys()) rentalMarkers.delete(id);
      supplementalMarkers.clearLayers();
      supplementalPins.current.clear();
    };
    let catalogSequence=0;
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
    const updateCatalog=()=>{
      drawPrices();
      const sequence=++catalogSequence;
      if (instance.getZoom()<13) { resetSupplemental(); return; }
      const bounds=instance.getBounds();
      void aptCatalogMapMarkers([bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()]).then(rows=>{
        if (sequence!==catalogSequence) return;
        for(const id of supplementalPins.current.keys())rendered.delete(id);
        resetSupplemental();
        for (const shape of rows) {
          const [id,name,coordinates]=shape;
          if (items.has(id)) continue;
          if (shape[6]) rentalMarkers.set(id,'임대단지');
          const label=document.createElement('span');
          label.textContent=name;
          const marker=L.marker(coordinates, {icon:supplementalMarkerStyle(selection.current?.id===id),title:name,keyboard:true})
            .bindTooltip(label).on('click',()=>onSelect(id,shape,marker.getElement()?.getBoundingClientRect(),name));
          supplementalMarkers.addLayer(marker);
          supplementalPins.current.set(id,marker);
          if(selectedPinFallback.current?.id===id){
            selectedPinFallback.current.pin.remove();
            selectedPinFallback.current=undefined;
          }
          marker.getElement()?.setAttribute('aria-label',name);
        }
        drawPrices();
      }).catch(()=>{if(sequence===catalogSequence)resetSupplemental();});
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
    updateCatalog();
    return () => {
      resize.disconnect();
      ++catalogSequence;
      renderPrices.current=()=>{};
      instance.off('moveend',updateCatalog);
      instance.off('movestart zoomstart',onMotionStart);
      instance.off('moveend',reanchor);
      resetSupplemental();
      instance.remove();
      map.current = null;
      markers.current = new Map();
    };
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
  }, [complexes, selected, preserveViewport, onWalkOutline, previewSequence, onMapMotion]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !userPoint) return;
    const marker = L.marker(userPoint, {
      icon: L.divIcon({ html: createLocationDot(), className: '', iconSize: [18, 18], iconAnchor: [9, 9] }),
      interactive: false, keyboard: false, zIndexOffset: 10000,
    }).addTo(instance);
    instance.setView(userPoint, Math.max(instance.getZoom(), aptMarketStartZoom.leaflet), { animate: false });
    return () => { marker.remove(); };
  }, [userPoint, complexes]);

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
  }, [measurement, complexes]);

  const attribution = aptMapAttribution(selected, showVerifiedCadastre);
  return <div className="relative h-full min-w-0">
    <div ref={host} data-measuring={measurement ? (measurement.addPoint ? 'active' : 'finished') : undefined} aria-label="아파트와 정비사업 지도" className="relative z-0 h-full bg-slate-100" />
    {measurement && <DistanceDrawing layer={measurement} pixels={pixels} />}
    {selected && (selected.outlineSource || showVerifiedCadastre || aptMapReference(selected)) && <a className="absolute left-2 top-2 z-10 max-w-[calc(100%-4.5rem)] rounded bg-white/90 px-1 text-[10px] text-slate-700" href={attribution.href}>{attribution.label}</a>}
  </div>;
}

function MarketDetails({ complex, preferredArea, facts, catalogOnly, catalogMarketAvailable, catalogMarketState, terrain, school, assignedSchool, plannedMoveIn, access, verifiedParcel }: {
  complex: Complex; preferredArea: number | null; facts?: AptCatalogFacts; catalogOnly?: boolean; catalogMarketAvailable?: boolean; catalogMarketState?: 'loading' | 'unavailable' | 'ready'; terrain?: AptLocationGrade; school?: AptCatalogMapExtras[1]; assignedSchool?: AptCatalogMapExtras[2]; plannedMoveIn?: AptCatalogMapExtras[3]; access?: AptHexAccess; verifiedParcel?: CorrectedAptParcel;
}) {
  const groupName = aptComplexGroup(complex.id);
  const name = aptDisplayName(complex);
  const rental = aptRentalMapLabel(complex);
  const now = new Date();
  const approvalDate = complex.approvalDate || facts?.[6];
  const completion = aptCompletionYearLabel(approvalDate);
  const construction = complex.marketOnly ? aptReviewedConstruction({...complex, approvalDate}, now) : undefined;
  const kstYear = Number(new Intl.DateTimeFormat('en', { year:'numeric',timeZone:'Asia/Seoul' }).format(now));
  const mixed = mixedTenureHouseholds(complex.id);
  const displayGrades = aptMapRadar(complex, kstYear, { facts, terrain, school, access, asOf:now });
  const showAssignedSchool = assignedSchool && readAptLocationScore(displayGrades[5]) === null &&
    !complex.reviewedSchoolAssignment && !complex.schoolEnrollment2027 && !complex.catalogJointSchool2027;
  return <article className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="market-complex">
    <h2 id="market-complex" className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pr-10 text-lg font-bold">
      <span className="min-w-0 truncate" title={name}>{name}</span>
      <span className="shrink-0 whitespace-nowrap text-xs font-normal text-slate-600">{complex.homes > 0 ? '· ' + complex.homes.toLocaleString('ko-KR') + '세대' : '· 세대수 확인 전'}{completion && ' · ' + completion}</span>
    </h2>
    <p className="mt-1 text-sm text-slate-600">{aptDisplayRoadAddress(complex)}</p>
    {rental && <span className="mt-2 inline-block rounded bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">{rental}</span>}
    {!complex.marketOnly && groupName && <p className="mt-1 text-xs text-slate-600">세대수는 {complex.name} 통합 관리 기준입니다.</p>}
    {catalogOnly && complex.outline?.length === 0 && <p className="mt-1 text-xs text-slate-600">단지 경계 미확인</p>}
    {verifiedParcel?.[1] === null && <p className="mt-1 text-xs text-slate-600">새 지번의 단지 경계 미확인</p>}
    {!catalogOnly && !usablePoint(complex) && <p className="mt-1 text-xs text-slate-600">지도 위치 확인 중</p>}
    {complex.central && <p className="mt-1 text-xs text-slate-600">
      {complex.central.type ?? '아파트'} · {complex.central.tenure}{complex.central.tenure==='혼합' && complex.details?.rentalShare == null && ' (임대 비율 미확인)'} · {complex.central.blocks}개 동 · {complex.central.builder}
    </p>}
    {(!complex.marketOnly || mixed || complex.central) && <ApartmentFacts complex={complex} />}
    {complex.central?.areas?.length && <details className="mt-2 text-xs text-slate-600">
      <summary className="cursor-pointer">전용면적별 세대수</summary>
      <ul className="mt-1 grid grid-cols-2 gap-1 tabular-nums">{complex.central.areas.map(([area,homes],i)=>
        <li key={i}>{area}㎡ · {homes.toLocaleString('ko-KR')}세대</li>)}</ul>
    </details>}
    <LocationRadar grades={displayGrades} />
    {complex.marketOnly && readAptLocationScore(displayGrades[1]) === null && <AptMarketStationReference complex={complex} />}
    <CatalogJointSchoolNote notice={complex.catalogJointSchool2027} />
    {aptMapDisplaysSchoolNotice(complex.schoolEnrollment2027,complex.marketOnly) &&
      <SchoolEnrollmentNote notice={complex.schoolEnrollment2027} representative={displayGrades[5]} />}
    <RepresentativeSchoolDetail grade={displayGrades[5]} notice={complex.schoolEnrollment2027} reviewed={complex.reviewedSchoolAssignment} />
    <LocationScoreEvidence grades={displayGrades} />
    {showAssignedSchool && <p className="mt-1 text-xs text-slate-600">배정 초등학교 {assignedSchool} · 거리 미확인</p>}
    {construction && <p className="mt-1 text-xs text-slate-600"><a className="underline" href={construction.reference}>{construction.label}</a> · 계획 기준</p>}
    {!hasAptReviewedConstruction(complex.id) && plannedMoveIn && !approvalDate && <p className="mt-1 text-xs text-slate-600"><a className="underline" href={plannedMoveIn[1]}>{plannedMoveIn[0]} 입주 예정</a> · 사용승인 전</p>}
    {!complex.central && floorPlanNames.has(complex.name) && <RaemianSurFloorPlans name={complex.name}
      preferredArea={preferredArea === null ? undefined : String(Math.floor(preferredArea))} />}
    {rental ? null : catalogOnly && !catalogMarketAvailable ? <p className="mt-3 border-t pt-2 text-sm text-slate-600">{catalogMarketState === 'loading' ? '실거래를 확인하는 중입니다.' : catalogMarketState === 'unavailable' ? '실거래 목록을 불러오지 못했습니다.' : '연결된 실거래가 없습니다.'}</p> : <AptMarketPrices id={complex.id} preferredArea={preferredArea} marketOnly={complex.marketOnly} />}
  </article>;
}

function MarketDetailSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dragStart = useRef<{ pointer: number; y: number }>(null);
  const handledSwipe = useRef(false);
  const [expanded, setExpanded] = useState(false);
  return <aside aria-label="선택한 아파트 상세" data-apt-sheet-expanded={expanded}
    className={`absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-xl border border-slate-200 bg-white shadow-md motion-safe:transition-[max-height] motion-safe:duration-200 lg:inset-y-3 lg:left-auto lg:right-3 lg:h-auto lg:max-h-none lg:w-[min(24rem,36vw)] lg:rounded-xl ${expanded ? 'h-full max-h-full' : 'max-h-[44%]'}`}>
    <button type="button" aria-label={expanded ? '아파트 상세 접기' : '아파트 상세 펼치기'}
      aria-expanded={expanded} aria-controls="market-detail-content"
      className="grid h-10 shrink-0 touch-none cursor-ns-resize select-none place-items-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 lg:hidden"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        handledSwipe.current = false;
        dragStart.current = { pointer: event.pointerId, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={event => {
        const start = dragStart.current;
        if (start?.pointer !== event.pointerId) return;
        dragStart.current = null;
        const distance = event.clientY - start.y;
        if (Math.abs(distance) < 8) return;
        handledSwipe.current = true;
        setExpanded(distance < 0);
      }}
      onPointerCancel={() => { dragStart.current = null; }}
      onClick={event => {
        if (event.detail === 0 || !handledSwipe.current) setExpanded(value => !value);
        handledSwipe.current = false;
      }}>
      <span aria-hidden="true" className="h-1 w-9 rounded-full bg-slate-400" />
    </button>
    <div className="pointer-events-none relative z-10 flex h-0 shrink-0 justify-end pr-2">
      <button type="button" aria-label="아파트 상세 닫기" onClick={onClose}
        className="pointer-events-auto mt-2 grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm"><X aria-hidden="true" className="size-5" /></button>
    </div>
    <div id="market-detail-content" role="region" aria-label="상세 정보" tabIndex={0} className="min-h-0 overflow-y-auto overscroll-contain">
      {children}
    </div>
  </aside>;
}

export default function ApartmentMarketMap({ initialComplex }: { initialComplex: string | null }) {
  const [peaks,setPeaks]=useState<RecentMarketPeaks>({});
  useEffect(()=>{
    const stop=new AbortController();
    void fetch('/api/apt/map-recent-peaks?basis='+recentMarketPeakBasis,{signal:AbortSignal.any([stop.signal,AbortSignal.timeout(12_000)])})
      .then(res=>{if(!res.ok)throw Error('APT_MARKET_PEAKS_UNAVAILABLE');return res.json() as Promise<{peaks:RecentMarketPeaks}>;})
      .then(data=>{if(!stop.signal.aborted)setPeaks(data.peaks);}).catch(()=>{});
    return()=>stop.abort();
  },[]);
  const [feed, setFeed] = useState<{ directory: Complex[] } | null>(null);
  const [sdk, setSdk] = useState<Awaited<ReturnType<typeof loadAptKakaoMaps>>>(null);
  const fallBackToLeaflet = useRef(() => setSdk(null)).current;
  useEffect(() => {
    let active = true;
    void loadAptKakaoMaps().then(maps => { if (active) setSdk(maps); });
    return () => { active = false; };
  }, []);

  const [extraDirectory,setExtraDirectory] = useState<Complex[]>([]);
  const [extraLoading,setExtraLoading] = useState(true);
  const [extraFailed,setExtraFailed] = useState(false);
  const [canonicalPoints,setCanonicalPoints] = useState<Record<string,[number,number]>>({});
  const [parcelCorrections,setParcelCorrections] = useState<Record<string,CorrectedAptParcel>>({});
  useEffect(() => {
    let current=true;
    void Promise.all([canonicalAptMapPoints(),verifiedAptParcelCorrections()]).then(([points,parcels])=>{
      if(current){setCanonicalPoints(points);setParcelCorrections(parcels);}
    }).catch(()=>{});
    return ()=>{current=false;};
  }, []);
  // The complete search directory also contains viewport-loaded tiles.
  // Keep their grades by ID, but let the viewport manage their pins.
  const tiledDirectory = useMemo(() => new Map(extraDirectory.filter(row=>row.catalogTile)
    .map(row=>[row.id,row] as const)),[extraDirectory]);
  const visibleDirectory = useMemo(() => [...(feed?.directory ?? []),...extraDirectory.filter(row=>!row.catalogTile)].map(complex => {
    const correction=parcelCorrections[complex.id];
    if (correction) return {...complex,...aptParcelCorrectionAddress(complex,correction[0]),
      ...(correction[1] ? {coordinates:correction[1],outline:undefined,outlineSource:undefined} : {outline:[],outlineSource:undefined})};
    return canonicalPoints[complex.id] ? {...complex,coordinates:canonicalPoints[complex.id]} : complex;
  }), [feed,extraDirectory,canonicalPoints,parcelCorrections]);
  const mapPoints = useMemo(() => visibleDirectory.filter(usablePoint),[visibleDirectory]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(initialComplex);
  const [preferredArea, setPreferredArea] = useState(() => {
    const value = Number(new URLSearchParams(window.location.search).get('area'));
    return value > 0 && Number.isFinite(value) ? value : null;
  });
  const [shape, setShape] = useState<CatalogBoundary>();
  const mapHost = useRef<HTMLDivElement>(null);
  const [preserveViewport, setPreserveViewport] = useState(false);
  const [detailOpen, setDetailOpen] = useState(Boolean(initialComplex));
  const [preview, setPreview] = useState<(AptPinAnchor & {id:string;name:string;key:number;stops?:MascotPoint[];geoPath?:MascotGeoPoint[];segmentLengths?:number[];stationary?:boolean; hidden?:boolean; bounded?:boolean; screenBoundary?:MascotPolygons})>();
  const previewKey = useRef(0);
  const pinchHeld=useRef(false);
  const cameraMoving=useRef(false);
  const maskPreview=useRef(()=>{
    mapHost.current?.toggleAttribute('data-apt-camera-moving',pinchHeld.current || cameraMoving.current);
  }).current;
  useEffect(()=>{
    const host=mapHost.current;
    if(!host)return;
    const begin=(event:TouchEvent)=>{
      if(event.touches.length<2)return;
      pinchHeld.current=true;
      maskPreview();
    };
    const end=(event:TouchEvent)=>{
      if(event.touches.length>=2)return;
      pinchHeld.current=false;
      maskPreview();
    };
    const options={capture:true,passive:true};
    host.addEventListener('touchstart',begin,options);
    host.addEventListener('touchend',end,options);
    host.addEventListener('touchcancel',end,options);
    return ()=>{
      host.removeEventListener('touchstart',begin,options);
      host.removeEventListener('touchend',end,options);
      host.removeEventListener('touchcancel',end,options);
    };
  },[maskPreview]);
  // The map owns the transient pinch animation; the sibling overlay has no matching projection.
  const onMotionStart = useRef(() => {
    cameraMoving.current=true;
    maskPreview();
    setPreview(current=>current && !current.hidden ? {...current,hidden:true,stationary:true} : current);
  }).current;
  const reanchorPreview = useRef((id:string,point:MascotPoint,name?:string,_projection?:MascotProjection,farZoom=false) => {
    cameraMoving.current=false;
    maskPreview();
    const host=mapHost.current;
    if(host) setPreview(current=>current?.id===id
      ? current.bounded ? current : {...current,...point,width:host.clientWidth,height:host.clientHeight,stops:undefined,stationary:true,hidden:farZoom}
      : !current && name ? {...point,width:host.clientWidth,height:host.clientHeight,id,name,key:previewKey.current,stationary:true,hidden:farZoom} : current);
  }).current;
  const onWalkOutline = useRef((id:string, polygons:MascotPolygons, interior:MascotPoint|undefined, projection:MascotProjection,farZoom:boolean)=>{
    cameraMoving.current=false;
    maskPreview();
    const host=mapHost.current;
    if(host) setPreview(current=>{
      if(current?.id!==id) return current;
      const width=host.clientWidth,height=host.clientHeight;
      const fallback=interior && aptMascotPointContained(interior,polygons) ? interior : undefined;
      const settled={...current,...fallback,width,height,bounded:true,screenBoundary:polygons,hidden:farZoom};
      if(current.geoPath) {
        const stops=current.geoPath.map(projection.project);
        // A revised outline must still contain the retained route.
        return aptMascotPathContained(stops,polygons) ? {...settled,stops,stationary:false}
          : {...settled,stops:undefined,stationary:true};
      }
      const candidate=aptPinWalk(current,polygons,width,height,interior);
      const unprojected=candidate.map(projection.unproject);
      const stops=unprojected.map(projection.project);
      if(!aptMascotPathContained(stops,polygons)) return {...settled,stops:undefined,stationary:true};
      return {...settled,stops,geoPath:unprojected,
        segmentLengths:aptMascotSegmentLengths(stops),stationary:false};
    });
  }).current;
  const clearSelection = () => {
    setPreserveViewport(true);
    setDetailOpen(false);
    setPreview(undefined);
    setShape(undefined);
    setSelectedId(null);
    setPreferredArea(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('complex');
    url.searchParams.delete('area');
    window.history.replaceState(null, '', url);
  };
  const location = useMapLocation(clearSelection);
  const { layer: measurement, dispatch: measure } = useDistanceMeasure();
  function toggleMeasurement() {
    if (!measurement) {
      location.cancel();
      clearSelection();
    }
    measure('toggle');
  }
  const cancelLocate = location.cancel;
  const select = useRef((id: string, feature?: CatalogBoundary, pin?: DOMRect, name?: string) => {
    if (mapHost.current?.hasAttribute('data-apt-measuring')) return;
    cancelLocate();
    setPreserveViewport(true);
    const host = mapHost.current?.getBoundingClientRect();
    if (pin && host && name) {
      setPreview(current=>current?.id===id ? current : {...aptPinAnchor(pin,host),id,name,key:++previewKey.current});
      setDetailOpen(true);
    } else {
      setPreview(current=>current?.id===id ? current : undefined);
      setDetailOpen(true);
    }
    setShape(feature);
    setSelectedId(id);
    setPreferredArea(null);
    const url = new URL(window.location.href);
    url.searchParams.set('complex', id);
    url.searchParams.delete('area');
    window.history.replaceState(null, '', url);
  }).current;

  useEffect(() => {
    const stop = new AbortController();
    const load=(path:string) => fetch(path,{signal:AbortSignal.any([stop.signal,AbortSignal.timeout(20_000)])})
      .then(response=>{if(!response.ok)throw Error('APT_MAP_UNAVAILABLE');return response.json() as Promise<{directory:Complex[]}>;});
    setExtraLoading(true);
    setExtraFailed(false);
    void load('/api/apt/catalog-market-directory')
      .then(data=>{if(!stop.signal.aborted)setExtraDirectory(data.directory);})
      .catch(()=>{if(!stop.signal.aborted)setExtraFailed(true);}).finally(()=>{if(!stop.signal.aborted)setExtraLoading(false);});
    void load('/api/apt/directory')
      .then(data=>{
        if(stop.signal.aborted)return;
        setFeed({directory:data.directory});
      })
      .catch(()=>{if(!stop.signal.aborted)setFailed(true);});
    return () => stop.abort();
  }, [attempt]);

  useEffect(() => {
    if (!selectedId || (!selectedId.startsWith('catalog-') && !mixedTenureOwnershipId(selectedId))) return;
    let current=true;
    void canonicalAptMapId(selectedId).then(canonical=>{
      if (!current || canonical === selectedId) return;
      setSelectedId(canonical);
      setPreview(current=>current?.id===selectedId?{...current,id:canonical}:current);
      const url=new URL(window.location.href);
      url.searchParams.set('complex',canonical);
      window.history.replaceState(null,'',url);
    }).catch(()=>{});
    return ()=>{current=false;};
  },[selectedId]);
  const liveSelection = visibleDirectory.find(complex => complex.id === selectedId);
  const tileSelection = selectedId ? tiledDirectory.get(selectedId) : undefined;
  const selectionForBoundary = liveSelection ?? tileSelection;
  const [boundTile, setBoundTile] = useState<{ row: CatalogBoundary; coordinates: [number, number] }>();
  useEffect(() => {
    const row = selectionForBoundary;
    if (!row || row.outline?.length || row.mapReference || !usablePoint(row) ||
        parcelCorrections[row.id]?.[1] === null || (!row.catalogTile && !auditedTileBoundaryIds.has(row.id)) || (shape?.[0] === row.id && shape[4].length)) return;
    let current = true;
    const coordinates = row.coordinates;
    void catalogBoundaryRecordForSelection(row.id, coordinates).then(row => {
      if (current && row) setBoundTile({ row, coordinates });
    });
    return () => { current = false; };
  }, [selectionForBoundary, shape, parcelCorrections]);
  const [terrainResult,setTerrainResult] = useState<{id:string;grade?:AptLocationGrade}>();
  useEffect(() => {
    if (!selectedId) return;
    let current=true;
    void fetchAptMapTerrain(selectedId).then(grade=>{if(current)setTerrainResult({id:selectedId,grade});}).catch(()=>{});
    return ()=>{current=false;};
  },[selectedId]);
  const [catalogResult, setCatalogResult] = useState<{id: string;facts?: AptCatalogFacts;error?: boolean}>();
  useEffect(() => {
    if (!selectedId?.startsWith('catalog-')) return;
    let current = true;
    void fetchAptCatalogFacts(selectedId).then(facts => {
      if (current) setCatalogResult({ id: selectedId, facts });
    }).catch(() => { if (current) setCatalogResult({ id: selectedId, error: true }); });
    return () => { current = false; };
  }, [selectedId]);
  const [mapExtras,setMapExtras] = useState<{id:string;extras?:AptCatalogMapExtras;access?:AptHexAccess;point?:CatalogVerifiedPoint;verifiedMarket?:boolean}>();
  useEffect(() => {
    if (!selectedId?.startsWith('catalog-')) return;
    let active=true;
    void Promise.all([fetchAptCatalogMapExtras(selectedId).catch(()=>undefined), fetchCatalogAptHexAccess(selectedId).catch(()=>undefined), catalogVerifiedPoint(selectedId).catch(()=>undefined), hasVerifiedAptMarketBackfill(selectedId).catch(()=>false)])
      .then(([extras,access,point,verifiedMarket])=>{if(active)setMapExtras({id:selectedId,extras,access,point,verifiedMarket});});
    return ()=>{active=false;};
  },[selectedId]);
  const officialPoint = mapExtras?.id===selectedId ? mapExtras?.point : undefined;
  const supplementalMapData = mapExtras?.id===selectedId ? mapExtras?.extras : undefined;
  const match = catalogResult?.id === selectedId ? catalogResult : undefined;
  const facts = match?.facts;
  const selectedParcel = selectedId ? parcelCorrections[selectedId] : undefined;
  const catalogSelection = useMemo<Complex | undefined>(() => {
    if (tileSelection) {
      if (tileSelection.outline?.length || tileSelection.mapReference) return tileSelection;
      const feature = shape?.[0] === tileSelection.id ? shape :
        boundTile?.row[0] === tileSelection.id ? boundTile.row : undefined;
      const outline = feature?.[4] ?? officialPoint?.[6] ?? [];
      return {...tileSelection,outline,...(outline.length ? {outlineSource:feature?.[5] ?? officialPoint?.[7] ?? 'vworld' as const} : {})};
    }
    return !extraLoading && selectedId && facts ? {
    id:selectedId, name:facts[0], address:selectedParcel?.[0] ?? facts[1], region:facts[2], district:facts[3],
    dong:facts[4], homes:facts[5] ?? 0, approvalDate:facts[6], marketOnly:true, grades:[],
    ...(shape?.[0] === selectedId
      ? {coordinates:shape[2],outline:shape[4],...(shape[4].length ? {outlineSource:shape[5] ?? 'vworld' as const} : {}),
        ...(shape[6] ? {details:{rentalShare:100}} : {})}
      : officialPoint
        ? {coordinates:[officialPoint[1],officialPoint[2]],outline:officialPoint[6] ?? [],...(officialPoint[6]?.length ? {outlineSource:officialPoint[7] ?? 'vworld' as const} : {}),...(officialPoint[3] ? {details:{rentalShare:100}} : {})}
        : selectedParcel?.[1] ? {coordinates:selectedParcel[1]} : supplementalMapData ? {coordinates:supplementalMapData[0]} : {}),
    } : undefined;
  }, [selectedId, facts, shape, supplementalMapData, selectedParcel, officialPoint, tileSelection, boundTile, extraLoading]);
  const selected = useMemo(() => {
    if (!liveSelection || liveSelection.outline?.length || liveSelection.mapReference) return liveSelection ?? catalogSelection;
    const audited = auditedTileBoundaryIds.has(liveSelection.id);
    if (parcelCorrections[liveSelection.id]?.[1] === null || (liveSelection.outline && !audited)) return liveSelection;
    if (shape?.[0] === liveSelection.id && shape[4].length) {
      return {...liveSelection,coordinates:audited && liveSelection.coordinates ? liveSelection.coordinates : shape[2],
        outline:shape[4],outlineSource:shape[5] ?? 'vworld' as const};
    }
    if (boundTile?.row[0] === liveSelection.id && boundTile.coordinates === liveSelection.coordinates) {
      return {...liveSelection,outline:boundTile.row[4],outlineSource:boundTile.row[5] ?? 'vworld' as const};
    }
    return liveSelection;
  }, [liveSelection,shape,catalogSelection,boundTile,parcelCorrections]);
  const schoolNotice=selected?.schoolEnrollment2027;
  const reviewedSchool=selected?.reviewedSchoolAssignment;
  const confirmedPreviewSchool=schoolNotice ? schoolNotice.coverage==='whole-verified-compound' ? schoolNotice.school.name : undefined
    : reviewedSchool?.coverage==='single-zone' && reviewedSchool.zones.length===1 ? reviewedSchool.zones[0].name : undefined;
  const selectedTerrain=terrainResult?.id===selectedId ? terrainResult?.grade : undefined;
  const selectedAccess=mapExtras?.id===selectedId ? mapExtras?.access : undefined;
  const selectedGrades=useMemo(() => selected ? aptMapRadar(selected,
    Number(new Intl.DateTimeFormat('en', {year:'numeric',timeZone:'Asia/Seoul'}).format(new Date())),
    {facts,terrain:selectedTerrain,school:supplementalMapData?.[1],access:selectedAccess}) : undefined,
    [selected,facts,selectedTerrain,supplementalMapData,selectedAccess]);
  const previewMatchesSelection=selected?.id===preview?.id;
  const closeDetails = () => setDetailOpen(false);
  return <div ref={mapHost} data-apt-measuring={measurement ? 'true' : undefined} className="relative h-full min-w-0">
    {failed && <div role="alert" className="p-4 text-sm">지도 데이터를 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>다시 시도</button></div>}
    {!feed && !failed && <p role="status" className="p-4 text-sm">저장된 단지를 불러오는 중입니다.</p>}
    {feed && selectedId && !selected && !extraLoading && (!selectedId.startsWith('catalog-') || match) && <p role="status" className="absolute left-3 right-16 top-3 z-10 rounded-lg bg-white px-3 py-2 text-sm text-slate-700 shadow">{match?.error ? '단지 정보를 불러오지 못했습니다. 다시 선택해 주세요.' : '요청한 단지를 찾을 수 없습니다. 지도에서 단지를 선택해 주세요.'}</p>}
    {feed && <div className="apt-market-map-results h-full">
      {sdk ? <AptKakaoMap sdk={sdk} userPoint={location.point} measurement={measurement} complexes={mapPoints} peaks={peaks} selected={selected && usablePoint(selected) ? selected : undefined}
        onSelect={select} onFailure={fallBackToLeaflet} preserveViewport={preserveViewport} onMapMotion={reanchorPreview} onMotionStart={onMotionStart} onWalkOutline={onWalkOutline} previewSequence={previewKey.current} /> :
        <ComplexMap userPoint={location.point} measurement={measurement} complexes={visibleDirectory} peaks={peaks} selected={selected} onSelect={select} preserveViewport={preserveViewport} onMapMotion={reanchorPreview} onMotionStart={onMotionStart} onWalkOutline={onWalkOutline} previewSequence={previewKey.current} />}
      <MapTools location={location} besideDetails={Boolean(selected && detailOpen)} measuring={Boolean(measurement)} onMeasure={toggleMeasurement} />
      {measurement && <DistancePanel layer={measurement} dispatch={measure} userPoint={location.point} />}
      {preview && <Fragment key={preview.key}><AptPinPreview name={preview.name} anchor={preview} stops={preview.stops} segmentLengths={preview.segmentLengths} stationary={preview.stationary} hidden={preview.hidden} screenBoundary={preview.screenBoundary}
        school={previewMatchesSelection ? selectedGrades?.[5] : undefined}
        station={previewMatchesSelection ? selectedGrades?.[1] : undefined}
        terrain={previewMatchesSelection ? selectedGrades?.[4] : undefined}
        terrainSample={previewMatchesSelection ? selectedTerrain : undefined}
        homes={previewMatchesSelection && selected?.grades[2]?.source ? selected.homes : undefined}
        schoolName={previewMatchesSelection ? confirmedPreviewSchool : undefined} /></Fragment>}
      {selected && detailOpen && <Fragment key={selected.id}>
        <MarketDetailSheet onClose={closeDetails}>
          <MarketDetails complex={selected} preferredArea={preferredArea ?? peaks[selected.id]?.area} facts={facts} catalogOnly={!liveSelection} catalogMarketAvailable={officialPoint?.[4] === true || (mapExtras?.id === selectedId && mapExtras?.verifiedMarket === true)} school={supplementalMapData?.[1]}
            assignedSchool={supplementalMapData?.[2] ?? officialPoint?.[5]} plannedMoveIn={supplementalMapData?.[3]} access={selectedAccess} verifiedParcel={selectedParcel}
            terrain={selectedTerrain} catalogMarketState={extraLoading ? 'loading' : extraFailed ? 'unavailable' : 'ready'} />
        </MarketDetailSheet>
      </Fragment>}
    </div>}
  </div>;
}
