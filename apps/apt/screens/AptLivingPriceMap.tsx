import { aptLivingLabelGrid } from './aptMapViewport';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { loadAptKakaoMaps } from './AptKakaoMap';
import { aptMarketMapCenter, aptMarketMapKakaoLevel } from '../../../src/housing/aptMarketMapStyle';
import { aptOutlineLabelPoint, isAptReferenceOutline, loadAptComplexOutline, outlineAttribution, type AptOutline, type AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import {
  aptLivingPriceColor, aptLivingPriceText, aptLivingRankText, type AptLivingPriceResult,
} from '../../../src/housing/aptLivingPriceMap';

type PriceFeed = Omit<AptLivingPriceResult, 'rows'> & { rows: Row[]; centralRows?: Row[] };
type BaseRow = AptLivingPriceResult['rows'][number];
type Row = Omit<BaseRow, 'rankedComparisons'> & {
  regional?: boolean;
  rankedComparisons: Array<BaseRow['rankedComparisons'][number] & {
    mapPointUrl?:string;
    outline?: AptOutline;
    marketId?: string;
    outlineSource?: AptOutlineSource;
    outlineReference?: string;
  }>;
};

function markerText(row: Row) {
  const element = document.createElement('button');
  element.type = 'button';
  element.setAttribute('aria-label', `${row.name} 생활권 ${aptLivingRankText(row.score)}`);
  const color = aptLivingPriceColor(row.score);
  element.className = 'inline-block cursor-pointer rounded-md border px-1.5 py-1 text-center text-[11px] font-semibold leading-tight shadow-sm aria-pressed:ring-2 aria-pressed:ring-blue-700 aria-pressed:ring-offset-1 xl:text-xs';
  element.style.cssText = `background:${color.bg};color:${color.fg};border-color:${color.stroke}`;
  const name = document.createElement('span');
  name.className = 'block';
  const value = document.createElement('span');
  value.className = 'block whitespace-nowrap tabular-nums';
  name.textContent = row.name;
  value.textContent = aptLivingRankText(row.score);
  element.append(value,name);
  return element;
}
type Maps = NonNullable<Awaited<ReturnType<typeof loadAptKakaoMaps>>>;
const closest = 2;
const farthest = 12;

type MapSelection = {name: string | null; navigate: boolean};

function PriceMap({ rows, selection, onSelect, onFocus, onMapClick }: { rows: Row[]; selection: MapSelection; onSelect: (name: string) => void; onFocus: (area: string, index: number) => void; onMapClick: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const selectedName = useRef(selection.name);
  selectedName.current = selection.name;
  const update = useRef<() => void>(() => {});
  const syncSelection = useRef<(navigate: boolean) => void>(() => {});
  const [sdk,setSdk] = useState<Maps | null>(null);
  const [failed,setFailed] = useState(false);
  const [ready,setReady] = useState(false);
  const [sources,setSources] = useState<ReturnType<typeof outlineAttribution>[]>([]);
  useEffect(()=>{
    let live = true;
    void loadAptKakaoMaps().then(maps=>{
      if (!live) return;
      if (maps) setSdk(maps);
      else setFailed(true);
    });
    return ()=>{live=false;};
  },[]);
  useEffect(() => {
    const element = host.current;
    if (!element || !sdk) return;
    let release = () => {};
    try {
      const map = new sdk.Map(element, {
        center:new sdk.LatLng(...aptMarketMapCenter),level:aptMarketMapKakaoLevel,
      }) as InstanceType<Maps['Map']> & {
        getCenter(): InstanceType<Maps['LatLng']>;
      };
      map.setMinLevel(closest);
      map.setMaxLevel(farthest);
      map.setDraggable(true);
      map.setZoomable(true);
      type AreaMarker = {
        row: Row;
        position: InstanceType<Maps['LatLng']>;
        pin?: {button: HTMLButtonElement; overlay: InstanceType<Maps['CustomOverlay']>; chosen: boolean};
      };
      const markers = rows.flatMap<AreaMarker>(row => row.anchor
        ? [{ row, position: new sdk.LatLng(...row.anchor) }] : [])
        .sort((a,b)=>Number(b.row.price!==null)-Number(a.row.price!==null) || b.row.deals-a.row.deals);
      const byName = new Map(markers.map(item => [item.row.name,item]));
      let visible = new Set<AreaMarker>();
      const leftPadding = (outer: number) => element.clientWidth >= 1024
        ? outer + Math.min(384, Math.ceil(element.clientWidth * 0.36)) + 12 : outer;

      let shownArea: string | null = null;
      const paleOutline = {strokeColor:'#60a5fa',strokeWeight:2,fillColor:'#93c5fd',fillOpacity:0.10};
      const activeOutline = {strokeColor:'#1d4ed8',strokeWeight:3,fillColor:'#2563eb',fillOpacity:0.22};
      // Reference boundaries share the residential palette; the dash still signals source precision.
      const referenceStyle = {strokeStyle:'shortdash' as const};
      type Outline = InstanceType<Maps['Polygon']> & {setOptions(options:typeof paleOutline):void};
      type Representative = {
        position:InstanceType<Maps['LatLng']>; overlay:InstanceType<Maps['CustomOverlay']>; button:HTMLButtonElement;
        shapes:Outline[]; pointer:boolean; keyboard:boolean; boundaryHover:boolean; index:number; interim:boolean;
      };
      let representatives: Representative[] = [];
      let pressed: number | null = null;
      const emphasize = (pin:Representative) => {
        const highlighted = pressed===pin.index || pin.pointer || pin.keyboard || pin.boundaryHover;
        pin.button.dataset.highlighted = String(highlighted);
        pin.button.setAttribute('aria-pressed',String(pressed===pin.index));
        const style = highlighted ? activeOutline : paleOutline;
        pin.shapes.forEach(shape=>shape.setOptions(pin.interim ? {...style,...referenceStyle} : style));
      };
      let outlineRequest: AbortController | undefined;
      type Position = InstanceType<Maps['LatLng']>;
      let outlines: Outline[] = [];
      let vertices: Position[] = [];
      const labels = new Map<string,ReturnType<typeof outlineAttribution>>();
      const clearPins = () => {
        outlineRequest?.abort();
        outlines.forEach(shape=>shape.setMap(null));
        outlines = [];
        vertices = [];
        labels.clear();
        for (const item of representatives) item.overlay.setMap(null);
        representatives = [];
        pressed = null;
      };
      const showPins = () => {
        const name = selectedName.current;
        if (name === shownArea) return;
        shownArea = name;
        clearPins();
        setSources([]);
        if (!name) return;
        const request = new AbortController();
        outlineRequest = request;
        const signal = AbortSignal.any([request.signal,AbortSignal.timeout(10_000)]);
        const drawOutline = (polygons: AptOutline, item: {outlineSource?:AptOutlineSource;outlineReference?:string}, pin: Representative, stored: boolean) => {
          if (request.signal.aborted || !polygons.length) return;
          let drawn = false;
          for (const polygon of polygons) {
            if (!polygon.length || polygon.some(ring=>ring.length<4 || ring.some(([lat,lng])=>!Number.isFinite(lat) || !Number.isFinite(lng)))) continue;
            const path = polygon.map(ring=>ring.map(point=>new sdk.LatLng(...point)));
            const shape = new sdk.Polygon({path,...paleOutline,...(pin.interim ? referenceStyle : {})}) as Outline;
            pin.shapes.push(shape);
            sdk.event.addListener(shape,'mouseover',()=>{pin.boundaryHover=true; emphasize(pin);});
            sdk.event.addListener(shape,'mouseout',()=>{pin.boundaryHover=false; emphasize(pin);});
            sdk.event.addListener(shape,'click',()=>{
              sdk.event.preventMap();
              press(pin);
            });
            shape.setMap(map);
            outlines.push(shape);
            if (stored) path.forEach(ring=>vertices.push(...ring));
            drawn = true;
          }
          if (drawn) {
            emphasize(pin);
            const label = outlineAttribution(stored ? item.outlineSource : 'osm',item.outlineReference);
            labels.set(label.label,label);
            setSources([...labels.values()]);
          }
        };
        const press = (pin:Representative) => {
          pressed = pin.index;
          representatives.forEach(emphasize);
          onFocus(name,pin.index);
        };
        const row = rows.find(x=>x.name===name);
        const mapped = row?.rankedComparisons ?? [];
        mapped.forEach((item,index)=>{
          if (!item.coordinates) return;
          const position = new sdk.LatLng(...(aptOutlineLabelPoint(item.outline, item.outlineSource) ?? item.coordinates));
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'grid size-8 cursor-pointer place-items-center rounded-full border-2 border-white bg-blue-100 text-sm font-bold text-blue-900 shadow-md data-[highlighted=true]:bg-blue-700 data-[highlighted=true]:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-900';
          button.textContent = String(index+1);
          button.title = item.name;
          button.setAttribute('aria-label',`대표 단지 ${index+1}위 ${item.name}`);
          const overlay = new sdk.CustomOverlay({position,content:button,clickable:true,zIndex:20});
          overlay.setMap(map);
          const pin:Representative = {position,overlay,button,shapes:[],pointer:false,keyboard:false,boundaryHover:false,index,interim:isAptReferenceOutline(item.outlineSource)};
          representatives.push(pin);
          emphasize(pin);
          button.addEventListener('pointerenter',()=>{pin.pointer=true; emphasize(pin);});
          button.addEventListener('pointerleave',()=>{pin.pointer=false; emphasize(pin);});
          button.addEventListener('focus',()=>{pin.keyboard=button.matches(':focus-visible'); emphasize(pin);});
          button.addEventListener('blur',()=>{pin.keyboard=false; emphasize(pin);});
          button.addEventListener('click',()=>press(pin));
          if (item.outline?.length) drawOutline(item.outline,item,pin,true);
          else if (!row.regional) void loadAptComplexOutline(item.name,item.coordinates,signal)
            .then(polygons=>{
              if (signal.aborted) return;
              drawOutline(polygons,item,pin,false);
              const middle = aptOutlineLabelPoint(polygons);
              if (middle) {
                pin.position = new sdk.LatLng(...middle);
                overlay.setPosition(pin.position);
                paint();
              }
            }).catch(()=>{ /* No confirmed boundary: keep the pin. */ });
        });
      };
      syncSelection.current = (navigate) => {
        showPins();
        if (!navigate || !selectedName.current) return;
        map.relayout();
        const row = rows.find(x=>x.name===selectedName.current);
        if (representatives.length > 1 || vertices.length) {
          const region = new sdk.LatLngBounds();
          if (row?.anchor) region.extend(new sdk.LatLng(...row.anchor));
          representatives.forEach(item=>region.extend(item.position));
          vertices.forEach(vertex=>region.extend(vertex));
          // On mobile the sheet has its own layout row. Fit within the actual
          // visible map instead of guessing how much a floating sheet covers.
          const padding = element.clientWidth < 1024 ? Math.min(32, Math.floor(element.clientHeight / 4)) : 46;
          map.setBounds(region,padding,padding,padding,leftPadding(padding));
          if (map.getLevel() < 3) map.setLevel(3);
        } else if (representatives.length === 1) {
          map.setCenter(representatives[0].position);
          map.setLevel(4);
        } else if (row?.anchor) {
          const point = new sdk.LatLng(...row.anchor);
          if (!map.getBounds().contain(point)) map.setCenter(point);
        }
      };
      let frame: number | undefined;
      let lastPaint = '';
      function paint() {
        if (frame !== undefined) return;
        frame = requestAnimationFrame(() => {
          frame = undefined;
          paintVisible();
        });
      }
      function paintVisible() {
        const bounds = map.getBounds();
        const sw = bounds.getSouthWest(), ne = bounds.getNorthEast();
        const width = element!.clientWidth;
        const height = element!.clientHeight;
        const key = [sw.getLat(),sw.getLng(),ne.getLat(),ne.getLng(),width,height,map.getLevel(),selectedName.current,
          ...representatives.flatMap(({position})=>[position.getLat(),position.getLng()])].join('|');
        if (key === lastPaint) return;
        lastPaint = key;
        const occupied = aptLivingLabelGrid();
        const projection = map.getProjection();
        const repPoints = (map.getLevel() < 6 ? representatives : []).map(pin=>projection.containerPointFromCoords(pin.position));
        const minX = width >= 1024 ? leftPadding(8) : 8;
        const next = new Set<AreaMarker>();
        const show = (item: AreaMarker, chosen: boolean) => {
          if (!bounds.contain(item.position)) return;
          const xy = projection.containerPointFromCoords(item.position);
          if (xy.x < 0 || xy.y < 0 || xy.x > width || xy.y > height) return;
          if (!chosen && (xy.x < 8 || xy.y < 8 || xy.x > width-8 || xy.y > height-8 || !occupied.place(xy))) return;
          if (!item.pin) {
            const button = markerText(item.row);
            button.addEventListener('click', () => onSelect(item.row.name));
            button.setAttribute('aria-pressed',String(chosen));
            const overlay = new sdk.CustomOverlay({position:item.position, content:button, clickable:true, zIndex:chosen ? 40 : 30});
            item.pin = { button, overlay, chosen };
          }
          const { button, overlay } = item.pin;
          if (item.pin.chosen !== chosen) {
            item.pin.chosen = chosen;
            button.setAttribute('aria-pressed',String(chosen));
            overlay.setZIndex(chosen ? 40 : 30);
            if (!chosen) button.style.translate = '';
          }
          next.add(item);
          if (!visible.has(item)) overlay.setMap(map);
          if (chosen) {
            // Keep the median coordinates; move only the label away from the numbered pins.
            const halfW = button.offsetWidth / 2;
            const halfH = button.offsetHeight / 2;
            const stepX = halfW + 22;
            const stepY = halfH + 22;
            const left = Math.min(minX + halfW, width / 2 + (minX-8)/2);
            const right = Math.max(left, width-8-halfW);
            const top = Math.min(8 + halfH, height/2);
            const bottom = Math.max(top, height-8-halfH);
            const clamp = (x:number,y:number) => ({x:Math.min(right,Math.max(left,x)),y:Math.min(bottom,Math.max(top,y))});
            const candidates = [clamp(xy.x,xy.y)];
            for (let ring=1; ring<=3; ring++) {
              for (const [x,y] of [[0,-1],[1,0],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]]) {
                candidates.push(clamp(xy.x+x*ring*stepX,xy.y+y*ring*stepY));
              }
            }
            // The mobile search button occupies the upper-right corner above the map.
            const clearSearch = (p:{x:number;y:number}) => width >= 1024 || p.x + halfW < width-60 || p.y - halfH > 60;
            const point = candidates.find(c=>clearSearch(c) && !repPoints.some(p=>Math.abs(p.x-c.x)<stepX && Math.abs(p.y-c.y)<stepY))
              ?? candidates.find(clearSearch) ?? candidates[0];
            const dx = Math.round(point.x-xy.x);
            const dy = Math.round(point.y-xy.y);
            button.style.translate = `${dx}px ${dy}px`;
            occupied.place(point,true);
          }
        };
        const selected = selectedName.current ? byName.get(selectedName.current) : undefined;
        if (selected) show(selected,true);
        for (const item of markers) if (item !== selected) show(item,false);
        for (const item of visible) if (!next.has(item)) item.pin?.overlay.setMap(null);
        visible = next;
      }
      update.current = paint;
      const size = () => `${element.clientWidth}x${element.clientHeight}`;
      let lastSize = size();
      let center = map.getCenter();
      const rememberCenter = () => {
        if (size() === lastSize) center = map.getCenter();
      };
      const observer = new ResizeObserver(()=>{
        const nextSize = size();
        if (nextSize===lastSize) return;
        // Kakao can read the resized element before relayout, so retain its last geographic center.
        map.relayout();
        map.setCenter(center);
        lastSize = nextSize;
        rememberCenter();
        paint();
      });
      release = () => {
        observer.disconnect();
        clearPins();
        sdk.event.removeListener(map,'click',onMapClick);
        sdk.event.removeListener(map,'idle',paint);
        sdk.event.removeListener(map,'zoom_changed',paint);
        sdk.event.removeListener(map,'bounds_changed',rememberCenter);
        if (frame !== undefined) cancelAnimationFrame(frame);
        visible.forEach(item=>item.pin?.overlay.setMap(null));
      };
      sdk.event.addListener(map,'click',onMapClick);
      sdk.event.addListener(map,'idle',paint);
      sdk.event.addListener(map,'zoom_changed',paint);
      sdk.event.addListener(map,'bounds_changed',rememberCenter);
      observer.observe(element);
      paint();
      setReady(true);
    } catch {
      setFailed(true);
    }
    return ()=>{release();update.current=()=>{};syncSelection.current=()=>{};element.replaceChildren();};
  },[rows,onSelect,onFocus,onMapClick,sdk]);
  useEffect(()=>{
    syncSelection.current(selection.navigate);
    update.current();
  },[selection,rows,sdk]);
  return <div className="relative h-full min-w-0 overflow-hidden bg-white">
    {failed ? <div role="alert" className="p-4 text-sm text-slate-700">카카오 지도를 불러오지 못했습니다. 생활권 목록은 이용할 수 있습니다.</div> :
      <div ref={host} aria-label="카카오맵 생활권 59㎡ 실거래 지도" aria-busy={!ready}
        className="relative z-0 h-full overflow-hidden bg-slate-100" />}
    {!!sources.length && <div aria-label="윤곽선 출처" className="absolute bottom-6 right-2 z-10 grid max-w-[75%] gap-0.5 text-right text-[10px] text-slate-700">
      {sources.map(source=><a key={source.label} href={source.href} className="justify-self-end rounded bg-white/95 px-1">{source.label}</a>)}
    </div>}
  </div>;
}
const tierPriceClass = "shrink-0 whitespace-nowrap text-right font-semibold tabular-nums text-slate-900";
const displayMonth=(month:string)=>`${month.slice(0,4)}.${month.slice(4)}`;

export function AptTierRepresentativeList({ rows, price, active }: { rows: Row['rankedComparisons']; price: number | null; active?: number }) {
  if (!rows.length) return null;
  return <section aria-label="급지 대표 단지" className="mt-2">
    <h4 className="flex min-h-8 items-center justify-between gap-2 pe-[9px] ps-11 text-sm font-semibold text-slate-900 lg:min-h-0 lg:ps-2">
      <span>대표 단지 {rows.length}곳</span>
      {price !== null && <span className={tierPriceClass} data-tier-price="summary"><span className="font-normal text-slate-600">(59㎡ 환산 </span>{aptLivingPriceText(price)}<span className="font-normal text-slate-600">)</span></span>}
    </h4>
    <ol aria-label="급지 대표 단지와 산정 가격" className="mt-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {rows.map((s,index)=><li key={s.id ?? s.name} className={`grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-2 px-2 py-1.5 text-xs ${active===index ? "bg-blue-50" : ""}`}>
        <span aria-hidden="true" className="pt-px text-center font-semibold tabular-nums text-slate-500">{index+1}</span>
        <span className="min-w-0 break-words font-medium text-slate-900">
          {(s.id ?? s.marketId) ? <a className="text-blue-800 underline" href={`/?view=map&complex=${encodeURIComponent((s.id ?? s.marketId)!)}`}>{s.name}</a> :
            s.mapPointUrl ? <a className="text-blue-800 underline" href={s.mapPointUrl} target="_blank" rel="noopener noreferrer" aria-label={`${s.name} 카카오맵`}>{s.name}</a> : s.name}
          {s.homes ? <span className="ms-1.5 inline-block font-normal text-slate-600">{s.homes.toLocaleString('ko-KR')}세대</span> : null}
        </span>
        <strong className={tierPriceClass + " self-start"} data-tier-price="complex">{aptLivingPriceText(s.price)}</strong>
      </li>)}
    </ol>
  </section>;
}

export default function AptLivingPriceMap() {
  const [feed,setFeed] = useState<PriceFeed|null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [selection,setSelection] = useState<MapSelection>(()=>{
    const area = new URLSearchParams(window.location.search).get('area');
    return {name:area==='올림픽훼밀리타운' ? '가락시장' : area==='의왕' ? '오전' : area,navigate:Boolean(area)};
  });
  const selected = selection.name;
  const [mobileSearch,setMobileSearch] = useState(false);
  const [focused,setFocused] = useState<{area:string;index:number} | null>(null);
  const [query,setQuery] = useState('');
  const detailPanel = useRef<HTMLElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(()=>{
    if (sidebar.current) sidebar.current.scrollTop=0;
    if (detailPanel.current) detailPanel.current.scrollTop=0;
  },[selected,mobileSearch]);
  useEffect(()=>{
    const stop = new AbortController();
    const signal = AbortSignal.any([stop.signal,AbortSignal.timeout(25_000)]);
    fetch('/api/apt/living-prices',{signal}).then(async response=>{
      if (!response.ok) throw Error('LIVING_PRICE_UNAVAILABLE');
      const data: PriceFeed = await response.json();
      if (!Array.isArray(data.rows) || !Array.isArray(data.months) || !data.rows.length) throw Error('INVALID_LIVING_PRICES');
      if (!stop.signal.aborted) setFeed({...data,rows:[...data.rows,...data.centralRows ?? []].filter(row=>row.rankedComparisons.length > 0)
        .sort((a,b)=>(b.price??-1)-(a.price??-1) || a.name.localeCompare(b.name,'ko'))});
    }).catch(()=>{if (!stop.signal.aborted) setError(true);});
    return ()=>stop.abort();
  },[attempt]);
  const result = feed;
  const detail = result?.rows.find(r=>r.name===selected);
  const list = result?.rows.filter(row=>[row.name,row.district,row.region==='경기' ? '경기도' : row.region ?? '',...(row.reviewedTargets?.length ? ['용산역','신용산역'] : []),...(row.name==='가락시장' ? ['올림픽훼밀리타운','올림픽훼미리타운'] : []),...row.dongs,...row.includedDongs].some(label=>label.includes(query.trim())));
  const select = useCallback((name:string,navigate:boolean) => {
    setSelection({name,navigate});
    setMobileSearch(false);
    setFocused(null);
  },[]);
  const selectOnMap = useCallback((name:string)=>select(name,false),[select]);
  const dismissDetail = useCallback(()=>{
    setMobileSearch(false);
    setSelection({name:null,navigate:false});
    setFocused(null);
  },[]);
  const focus = useCallback((area:string,index:number)=>setFocused({area,index}),[]);
  return <section aria-label="생활권 급지" className="h-full" onKeyDown={e=>{if(e.key==='Escape') dismissDetail();}}>
    {error && <p role="alert">생활권 시세를 불러오지 못했습니다. <button className="text-blue-800 underline" onClick={()=>{setError(false);setAttempt(attempt+1);}}>다시 시도</button></p>}
    {!result && !error && <p role="status">저장된 매매 실거래를 불러오는 중입니다.</p>}
    {result && !result.months.length && <p role="status">저장된 실거래 자료가 없습니다.</p>}
    {result && <div className="relative grid h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_minmax(0,auto)] overflow-hidden lg:block lg:overflow-visible">
      <div className="relative h-full min-h-0 min-w-0">
        <PriceMap rows={result.rows} selection={selection} onSelect={selectOnMap} onFocus={focus} onMapClick={dismissDetail}/>
      </div>
      <button type="button" aria-label="생활권 검색" aria-expanded={mobileSearch} aria-controls="apt-tier-sidebar"
        onClick={()=>setMobileSearch(value=>!value)}
        className="absolute right-3 top-3 z-20 grid size-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md lg:hidden">
        {mobileSearch ? <X aria-hidden="true" className="size-5"/> : <Search aria-hidden="true" className="size-5"/>}
      </button>
      <aside id="apt-tier-sidebar" ref={sidebar} aria-label="생활권 패널" tabIndex={0} className={`row-start-2 z-20 max-h-[min(76svh,calc(100dvh-var(--main-nav-space)-4rem))] min-h-0 min-w-0 touch-pan-y flex-col overflow-y-auto overscroll-contain rounded-t-2xl border border-slate-200 bg-white p-2.5 pb-3 shadow-md lg:absolute lg:inset-y-3 lg:left-3 lg:right-auto lg:flex lg:max-h-none lg:w-[min(24rem,36vw)] lg:space-y-2 lg:overflow-hidden lg:rounded-xl lg:p-3 ${mobileSearch || detail ? 'flex' : 'hidden'}`}>
        {detail && <section ref={detailPanel} aria-label={detail.name + " 생활권 상세"} className={`relative shrink-0 rounded-lg bg-slate-50 pb-2 pt-2 lg:block lg:max-h-[52dvh] lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-gutter:stable] ${mobileSearch ? 'hidden' : 'block'}`}>
          <button type="button" onClick={dismissDetail} aria-label="급지 상세 닫기" className="absolute left-1 top-1.5 grid size-10 place-items-center rounded-full text-slate-700 lg:hidden"><X aria-hidden="true" className="size-5"/></button>
          <AptTierRepresentativeList rows={detail.rankedComparisons} price={detail.price} active={focused?.area===detail.name ? focused.index : undefined}/>
          {detail.fallbackPriceWindow && <p className="mt-2 pe-2 ps-11 text-xs text-slate-600 lg:ps-2">{displayMonth(detail.fallbackPriceWindow.start)}{detail.fallbackPriceWindow.start!==detail.fallbackPriceWindow.end ? `~${displayMonth(detail.fallbackPriceWindow.end)}` : ''} 매매 실거래 기준</p>}
        </section>}
        <input type="search" aria-label="생활권 이름 검색" placeholder="생활권 이름 검색" value={query} onChange={e=>setQuery(e.target.value)} className={`w-full shrink-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm lg:order-first lg:block ${mobileSearch ? 'block overflow-visible' : 'hidden'}`}/>
        {!!list?.length && <p role="status" className={`mt-2 px-2 text-xs tabular-nums text-slate-600 lg:block ${mobileSearch ? 'block' : 'hidden'}`}>생활권 {list.length.toLocaleString('ko-KR')}곳</p>}
        <ul aria-label="생활권 급지 목록" className={`mt-2 min-h-0 shrink-0 space-y-1 lg:block lg:flex-1 lg:shrink lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-gutter:stable] ${mobileSearch ? 'block' : 'hidden'}`}>
          {list?.map(row=>{
            const band=aptLivingPriceColor(row.score);
            return <li key={row.name}><button type="button" aria-pressed={selected===row.name} onClick={()=>select(row.name,true)} className="grid w-full grid-cols-[minmax(0,1fr)_auto_5.25rem] items-center gap-2 rounded-md py-1.5 ps-2 pe-[9px] text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50">
              <span className="min-w-0">
                <strong className="block truncate">{row.name}{row.reviewedTargets?.length ? " · 용산역" : ""}<small className="ml-1 font-normal text-slate-500">{row.regional ? '' : row.district}</small></strong>
              </span>
              <span className="shrink-0 self-center whitespace-nowrap rounded border px-1.5 py-1 text-xs font-semibold tabular-nums" style={{color:band.fg,backgroundColor:band.bg,borderColor:band.stroke}}>{aptLivingRankText(row.score)}</span>
              {typeof row.price === "number" ? <strong className={tierPriceClass} data-tier-price="zone"><span className="sr-only">59㎡ 환산 </span>{aptLivingPriceText(row.price)}</strong> : <span/>}
            </button></li>;
          })}
        </ul>
        {list?.length===0 && <p className={`text-xs text-slate-600 lg:block ${mobileSearch ? 'block overflow-visible' : 'hidden'}`}>일치하는 생활권이 없습니다.</p>}
      </aside>
    </div>}
  </section>;
}
