import { loadMapDetail, loadMapPins } from './aptMapRequests';
import type { AptMapPin } from '../../../src/housing/aptMapDelivery';
import { aptMascotPathContained, aptMascotPointContained, aptMascotSegmentLengths, aptPinWalk, type MascotGeoPoint, type MascotPoint, type MascotPolygons, type MascotProjection } from './aptPinWalk';
import { AptPinPreview, type AptPinAnchor, aptPinAnchor } from './AptPinPreview';
import { recentMarketPeakBasis, type RecentMarketPeaks } from '../../../src/housing/aptRecentMarketPeaks';
import { aptDisplayRoadAddress, aptParcelCorrectionAddress } from '../../../src/housing/aptRoadAddress';
import { fetchAptMapTerrain } from '../../../src/housing/aptCatalogTerrain';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, lazy, Suspense } from 'react';
import { X } from 'lucide-react';
import { AptKakaoMap, loadAptKakaoMaps } from './AptKakaoMap';
import { AptChunkBoundary } from './AptChunkBoundary';
import { MapTools, useMapLocation } from './AptMapLocation';
import { DistancePanel, useDistanceMeasure } from './AptDistanceMeasure';
import { fetchAptCatalogFacts, type AptCatalogFacts } from '../../../src/housing/aptCatalogFacts';
import { fetchCatalogAptHexAccess, type AptHexAccess } from '../../../src/housing/aptHexAccess';
import { aptMapRadar } from '../../../src/housing/aptMapRadar';
import { catalogMarketStatus, hasVerifiedAptMarketBackfill } from '../../../src/housing/aptMarketBackfillAvailability';
import { fetchAptCatalogMapExtras, type AptCatalogMapExtras } from '../../../src/housing/aptCatalogMapDetails';
import { catalogVerifiedPoint, catalogBoundaryRecordForSelection, canonicalAptMapId, canonicalAptMapPoints, verifiedAptParcelCorrections, type CorrectedAptParcel, type CatalogBoundary, type CatalogVerifiedPoint } from '../../../src/housing/aptCatalogBoundaryTiles';
import { type AptLocationGrade } from '../../../src/housing/aptLocationScores';
import { aptDisplayName } from '../../../src/housing/aptComplexNames';
import { mixedTenureOwnershipId } from '../../../src/housing/aptMixedTenure';
import './aptPinPreview.css';
import './aptDistance.css';
import { ApartmentFacts, aptCompletionYearLabel, LocationRadar, RepresentativeSchoolDetail, type Complex } from './ApartmentBudgetSearch';
import { aptRentalMapLabel } from '../../../src/housing/aptRentalMap';
import AptMarketPrices from './AptMarketPrices';
import { RaemianSurFloorPlans } from './RaemianSurFloorPlans';
import floorPlanCatalog from '../../../src/housing/largeApartmentCatalog.json';
import { usablePoint } from './aptUsablePoint';

// Only load Leaflet and its CSS if the primary map is unavailable or slow.
const ComplexMap = lazy(() => import('./AptLeafletMap'));

// Exact IDs validated against the currently published catalogue tile inventory.
// No new geometry or name-based joins.
const auditedTileBoundaryIds = new Set(`A44176609 A44376001 A43106004 A42122002 A10019972 A10020401 A10023729 A10028126 A45015006 A48301003 A10027395 A10027927 A41204002 A41207003 A41222305 A41031505 A41036017 A41078301 A10027438 A10023863 A10024093 A10024195 A10025331 A10027148 A47206005 A47274216 A47274217 A47294817 A47294820 A44722001 A44772903 A43574905 A43575904 A44671901 A10023985 A10026308 A10026683 A41311001 A41382602 A41383123 A41383125 A41383126 A41383127 A41383133 A41383137 A41383141 A41390109 A45682101 A10025919 A10026155 A10027488 A41506017 A41574406 A41576912 A47172601 A10026793 A44592104 A44592105 A10020247 A44516022 A10020154 A10022654 A10026963 A10026991 A48208003 A48782312`.split(' '));

const floorPlanNames = new Set(floorPlanCatalog.apartments.map(apartment => apartment.name));

function MarketDetails({ complex, preferredArea, facts, catalogOnly, catalogMarketAvailable, catalogMarketState, terrain, school, access }: {
  complex: Complex; preferredArea: number | null; facts?: AptCatalogFacts; catalogOnly?: boolean; catalogMarketAvailable?: boolean; catalogMarketState?: 'loading' | 'unavailable' | 'ready'; terrain?: AptLocationGrade; school?: AptCatalogMapExtras[1]; access?: AptHexAccess;
}) {
  const name = aptDisplayName(complex);
  const rental = aptRentalMapLabel(complex);
  const now = new Date();
  const approvalDate = complex.approvalDate || facts?.[6];
  const completion = aptCompletionYearLabel(approvalDate);
  const kstYear = Number(new Intl.DateTimeFormat('en', { year:'numeric',timeZone:'Asia/Seoul' }).format(now));
  const displayGrades = aptMapRadar(complex, kstYear, { facts, terrain, school, access, asOf:now });
  return <article className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="market-complex">
    <h2 id="market-complex" className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pr-10 text-lg font-bold">
      <span className="min-w-0 truncate" title={name}>{name}</span>
      <span className="shrink-0 whitespace-nowrap text-xs font-normal text-slate-600">{complex.homes > 0 ? '· ' + complex.homes.toLocaleString('ko-KR') + '세대' : '· 세대수 확인 전'}{completion && ' · ' + completion}</span>
    </h2>
    <p className="mt-1 text-sm text-slate-600">{aptDisplayRoadAddress(complex)}</p>
    <ApartmentFacts complex={complex} />
    <LocationRadar grades={displayGrades} />
    <RepresentativeSchoolDetail grade={displayGrades[5]} notice={complex.schoolEnrollment2027} reviewed={complex.reviewedSchoolAssignment} byBuilding={complex.central?.schoolByBuilding} year={kstYear} />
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
  const [feed, setFeed] = useState<{ directory: AptMapPin[] } | null>(null);
  const [sdk, setSdk] = useState<Awaited<ReturnType<typeof loadAptKakaoMaps>>>();
  const fallBackToLeaflet = useRef(() => setSdk(null)).current;
  useEffect(() => {
    let active = true;
    // A quick SDK response should not create and immediately discard a Leaflet map.
    const timer = window.setTimeout(() => setSdk(current => current ?? null), 1200);
    void loadAptKakaoMaps().then(maps => { if (active) setSdk(maps); });
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  const [extraDirectory,setExtraDirectory] = useState<AptMapPin[]>([]);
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
  const visibleDirectory = useMemo(() => [...(feed?.directory ?? []), ...extraDirectory].map(pin => {
    const correction = parcelCorrections[pin.id];
    // An explicit parcel correction clears the old outline, even when it
    // deliberately leaves the original coordinate in place.
    const coordinates = correction ? correction[1] ?? pin.coordinates
      : pin.labelPoint ?? canonicalPoints[pin.id] ?? pin.coordinates;
    return coordinates === pin.coordinates ? pin : { ...pin, coordinates };
  }), [feed, extraDirectory, canonicalPoints, parcelCorrections]);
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
    let active = true;
    setExtraFailed(false);
    setFailed(false);
    void loadMapPins(true)
      .then(data => { if (active) setExtraDirectory(data.directory); })
      .catch(() => { if (active) setExtraFailed(true); });
    void loadMapPins(false)
      .then(data => { if (active) setFeed(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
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
  const [detail, setDetail] = useState<{id: string; complex?: Complex | null; failed?: boolean}>();
  const [detailAttempt, setDetailAttempt] = useState(0);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    void loadMapDetail(selectedId)
      .then(({complex}) => { if (active) setDetail({id: selectedId, complex}); })
      .catch(() => { if (active) setDetail({id: selectedId, failed: true}); });
    return () => { active = false; };
  }, [selectedId, detailAttempt]);
  const response = detail?.id === selectedId ? detail : undefined;
  const row = response?.complex;
  const liveSelection = useMemo(() => {
    if (!row || row.catalogTile) return;
    const correction = parcelCorrections[row.id];
    if (correction) return {...row, ...aptParcelCorrectionAddress(row, correction[0]),
      ...(correction[1] ? {coordinates:correction[1],outline:undefined,outlineSource:undefined} : {outline:[],outlineSource:undefined})};
    return canonicalPoints[row.id] ? {...row,coordinates:canonicalPoints[row.id]} : row;
  }, [row, parcelCorrections, canonicalPoints]);
  const tileSelection = row?.catalogTile ? row : undefined;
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
  const [mapExtras,setMapExtras] = useState<{id:string;extras?:AptCatalogMapExtras;access?:AptHexAccess}>();
  const [marketLookup, setMarketLookup] = useState<{id:string; point?:CatalogVerifiedPoint; status:ReturnType<typeof catalogMarketStatus>}>();
  const [marketAttempt, setMarketAttempt] = useState(0);
  useEffect(() => {
    if (!selectedId?.startsWith('catalog-')) return;
    let active=true;
    void Promise.all([fetchAptCatalogMapExtras(selectedId).catch(()=>undefined), fetchCatalogAptHexAccess(selectedId).catch(()=>undefined)])
      .then(([extras,access])=>{if(active)setMapExtras({id:selectedId,extras,access});});
    return ()=>{active=false;};
  },[selectedId]);
  useEffect(() => {
    if (!selectedId?.startsWith('catalog-')) return;
    let active = true;
    setMarketLookup(undefined);
    void Promise.allSettled([catalogVerifiedPoint(selectedId), hasVerifiedAptMarketBackfill(selectedId)])
      .then(([point, backfill]) => {
        if (active) setMarketLookup({ id: selectedId, point: point.status === 'fulfilled' ? point.value : undefined,
          status: catalogMarketStatus(point, backfill) });
      });
    return () => { active = false; };
  }, [selectedId, marketAttempt]);
  const lookup = marketLookup?.id === selectedId ? marketLookup : undefined;
  const officialPoint = lookup?.point;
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
    return response && !response.failed && selectedId && facts ? {
    id:selectedId, name:facts[0], address:selectedParcel?.[0] ?? facts[1], region:facts[2], district:facts[3],
    dong:facts[4], homes:facts[5] ?? 0, approvalDate:facts[6], marketOnly:true, grades:[],
    ...(shape?.[0] === selectedId
      ? {coordinates:shape[2],outline:shape[4],...(shape[4].length ? {outlineSource:shape[5] ?? 'vworld' as const} : {}),
        ...(shape[6] ? {details:{rentalShare:100}} : {})}
      : officialPoint
        ? {coordinates:[officialPoint[1],officialPoint[2]],outline:officialPoint[6] ?? [],...(officialPoint[6]?.length ? {outlineSource:officialPoint[7] ?? 'vworld' as const} : {}),...(officialPoint[3] ? {details:{rentalShare:100}} : {})}
        : selectedParcel?.[1] ? {coordinates:selectedParcel[1]} : supplementalMapData ? {coordinates:supplementalMapData[0]} : {}),
    } : undefined;
  }, [selectedId, facts, shape, supplementalMapData, selectedParcel, officialPoint, tileSelection, boundTile, response]);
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
    {(failed || extraFailed) && <div role="alert" className="absolute bottom-3 left-3 z-10 rounded-lg bg-white p-3 text-sm shadow">일부 단지를 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline" onClick={() => setAttempt(value => value + 1)}>다시 시도</button></div>}
    {sdk === undefined && <p role="status" className="absolute p-4 text-sm">지도를 불러오는 중입니다.</p>}
    {response?.failed && <div role="alert" className="absolute left-3 top-3 z-10 rounded-lg bg-white px-3 py-2 text-sm shadow">단지 정보를 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline" onClick={() => { setDetail(undefined); setDetailAttempt(value => value + 1); }}>다시 시도</button></div>}
    {response && !response.failed && selectedId && !selected && (!selectedId.startsWith('catalog-') || match) && <p role="status" className="absolute left-3 right-16 top-3 z-10 rounded-lg bg-white px-3 py-2 text-sm text-slate-700 shadow">{match?.error ? '단지 정보를 불러오지 못했습니다. 다시 선택해 주세요.' : '요청한 단지를 찾을 수 없습니다. 지도에서 단지를 선택해 주세요.'}</p>}
    <div className="apt-market-map-results h-full">
      {sdk !== undefined && (sdk ? <AptKakaoMap sdk={sdk} userPoint={location.point} measurement={measurement} complexes={mapPoints} peaks={peaks} selected={selected && usablePoint(selected) ? selected : undefined}
        onSelect={select} onFailure={fallBackToLeaflet} preserveViewport={preserveViewport} onMapMotion={reanchorPreview} onMotionStart={onMotionStart} onWalkOutline={onWalkOutline} previewSequence={previewKey.current} /> :
        <AptChunkBoundary>
          <Suspense fallback={<p role="status" className="absolute p-4 text-sm">지도를 불러오는 중입니다.</p>}>
            <ComplexMap userPoint={location.point} measurement={measurement} complexes={visibleDirectory} peaks={peaks} selected={selected} onSelect={select} preserveViewport={preserveViewport} onMapMotion={reanchorPreview} onMotionStart={onMotionStart} onWalkOutline={onWalkOutline} previewSequence={previewKey.current} />
          </Suspense>
        </AptChunkBoundary>)}
      <MapTools location={location} besideDetails={Boolean(selected && detailOpen)} measuring={Boolean(measurement)} onMeasure={toggleMeasurement} />
      {measurement && <DistancePanel layer={measurement} dispatch={measure} userPoint={location.point} />}
      {preview && <Fragment key={preview.key}><AptPinPreview name={preview.name} anchor={preview} stops={preview.stops} segmentLengths={preview.segmentLengths} stationary={preview.stationary} hidden={preview.hidden} screenBoundary={preview.screenBoundary}
        school={previewMatchesSelection && !selected?.central?.schoolByBuilding ? selectedGrades?.[5] : undefined}
        station={previewMatchesSelection ? selectedGrades?.[1] : undefined}
        terrain={previewMatchesSelection ? selectedGrades?.[4] : undefined}
        terrainSample={previewMatchesSelection ? selectedTerrain : undefined}
        homes={previewMatchesSelection && selected?.grades[2]?.source ? selected.homes : undefined}
        schoolName={previewMatchesSelection ? confirmedPreviewSchool : undefined} /></Fragment>}
      {selected && detailOpen && <Fragment key={selected.id}>
        <MarketDetailSheet onClose={closeDetails}>
          <MarketDetails complex={selected} preferredArea={preferredArea ?? peaks[selected.id]?.area} facts={facts} catalogOnly={!liveSelection} catalogMarketAvailable={lookup?.status === 'available'} school={supplementalMapData?.[1]}
            access={selectedAccess}
            terrain={selectedTerrain} catalogMarketState={!lookup ? 'loading' : lookup.status === 'unavailable' ? 'unavailable' : 'ready'} />
          {!liveSelection && lookup?.status === 'unavailable' && !aptRentalMapLabel(selected) &&
            <button type="button" className="mx-4 mb-3 text-sm font-semibold text-blue-800 underline"
              onClick={() => setMarketAttempt(n => n + 1)}>실거래 다시 확인</button>}
        </MarketDetailSheet>
      </Fragment>}
    </div>
  </div>;
}
