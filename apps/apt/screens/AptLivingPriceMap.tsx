import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { loadAptKakaoMaps } from './AptKakaoMap';
import {
  aptLivingPriceColor, aptLivingMinimumHouseholds, aptLivingPriceText, aptRepresentativeBandText, aptLivingRankText, type AptLivingPriceResult,
} from '../../../src/housing/aptLivingPriceMap';

type Row = AptLivingPriceResult['rows'][number];

function markerText(row: Row, highestScore: number) {
  const element = document.createElement('button');
  element.type = 'button';
  element.setAttribute('aria-label', `${row.name} 생활권 ${aptLivingRankText(row.score)}`);
  const color = aptLivingPriceColor(row.score,highestScore);
  element.className = 'inline-block cursor-pointer rounded-md border px-1.5 py-1 text-center text-[11px] font-semibold leading-tight shadow-sm aria-pressed:ring-2 aria-pressed:ring-blue-700 xl:text-xs';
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

function PriceMap({ rows, highestScore, selected, onSelect, onFocus, onMapClick }: { rows: Row[]; highestScore: number; selected: string | null; onSelect: (name: string) => void; onFocus: (area: string, index: number) => void; onMapClick: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const selectedName = useRef(selected);
  selectedName.current = selected;
  const update = useRef<() => void>(() => {});
  const [pin,setPin] = useState<{area:string;index:number} | null>(null);
  const fit = useRef<() => void>(() => {});
  const [sdk,setSdk] = useState<Maps | null>(null);
  const [failed,setFailed] = useState(false);
  const [ready,setReady] = useState(false);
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
      const map = new sdk.Map(element, {center:new sdk.LatLng(37.535,127.005),level:9});
      map.setMinLevel(closest);
      map.setMaxLevel(farthest);
      map.setDraggable(true);
      map.setZoomable(true);
      const bounds = new sdk.LatLngBounds();
      const markers = rows.flatMap(row => {
        if (!row.anchor) return [];
        const position = new sdk.LatLng(...row.anchor);
        bounds.extend(position);
        const button = markerText(row,highestScore);
        button.addEventListener('click', () => onSelect(row.name));
        const overlay = new sdk.CustomOverlay({position, content:button, clickable:true, zIndex:5});
        return [{row,position,button,overlay,shown:false}];
      });
      const leftPadding = (outer: number) => element.clientWidth >= 1024
        ? outer + Math.min(384, Math.ceil(element.clientWidth * 0.36)) + 12 : outer;
      if (markers.length) map.setBounds(bounds,36,36,36,leftPadding(36));

      let shownArea: string | null = null;
      let representatives: {position:InstanceType<Maps['LatLng']>; overlay: InstanceType<Maps['CustomOverlay']>}[] = [];
      const clearPins = () => {
        for (const item of representatives) item.overlay.setMap(null);
        representatives = [];
      };
      const showPins = () => {
        const name = selectedName.current;
        if (name === shownArea) return;
        shownArea = name;
        clearPins();
        if (!name) return;
        const row = rows.find(x=>x.name===name);
        row?.rankedComparisons.forEach((item,index)=>{
          if (!item.coordinates) return;
          const position = new sdk.LatLng(...item.coordinates);
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'grid size-8 cursor-pointer place-items-center rounded-full border-2 border-white bg-blue-700 text-sm font-bold text-white shadow-md hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-900';
          button.textContent = String(index+1);
          button.title = item.name;
          button.setAttribute('aria-label',`대표 단지 ${index+1}위 ${item.name}`);
          button.addEventListener('click',()=>{
            setPin({area:name,index});
            onFocus(name,index);
          });
          const overlay = new sdk.CustomOverlay({position,content:button,clickable:true,zIndex:20});
          overlay.setMap(map);
          representatives.push({position,overlay});
        });
      };
      fit.current = () => {
        showPins();
        const row = rows.find(x=>x.name===selectedName.current);
        if (representatives.length > 1) {
          const region = new sdk.LatLngBounds();
          representatives.forEach(item=>region.extend(item.position));
          const bottom = element.clientWidth < 1024
            ? 24 + Math.round(element.clientHeight * 0.47) : 46;
          map.setBounds(region,46,46,bottom,leftPadding(46));
        } else if (representatives.length === 1) {
          map.setCenter(representatives[0].position);
          map.setLevel(4);
        } else if (row?.anchor) {
          const point = new sdk.LatLng(...row.anchor);
          if (!map.getBounds().contain(point)) map.setCenter(point);
        }
      };
      function paint() {
        const occupied: Array<{x:number;y:number}> = [];
        const projection = map.getProjection();
        const ordered = [...markers].sort((a,b)=>
          Number(b.row.name===selectedName.current)-Number(a.row.name===selectedName.current) ||
          Number(b.row.price!==null)-Number(a.row.price!==null) || b.row.deals-a.row.deals);
        for (const item of ordered) {
          const xy = projection.containerPointFromCoords(item.position);
          const nearPin = representatives.some(pin=>{
            const p=projection.containerPointFromCoords(pin.position);
            return Math.abs(p.x-xy.x)<44 && Math.abs(p.y-xy.y)<32;
          });
          const chosen = item.row.name===selectedName.current;
          const show = xy.x >= 8 && xy.y >= 8 && xy.x <= element!.clientWidth-8 && xy.y <= element!.clientHeight-8 &&
            !nearPin && (chosen || !occupied.some(p=>Math.abs(p.x-xy.x)<62 && Math.abs(p.y-xy.y)<36));
          item.button.setAttribute('aria-pressed',String(chosen));
          if (show) occupied.push(xy);
          if (show !== item.shown) {
            item.overlay.setMap(show ? map : null);
            item.shown = show;
          }
        }
      }
      update.current = paint;
      const observer = new ResizeObserver(()=>{map.relayout();paint();});
      release = () => {
        observer.disconnect();
        clearPins();
        sdk.event.removeListener(map,'click',onMapClick);
        sdk.event.removeListener(map,'idle',paint);
        sdk.event.removeListener(map,'zoom_changed',paint);
        markers.forEach(item=>{if (item.shown) item.overlay.setMap(null);});
      };
      sdk.event.addListener(map,'click',onMapClick);
      sdk.event.addListener(map,'idle',paint);
      sdk.event.addListener(map,'zoom_changed',paint);
      observer.observe(element);
      paint();
      setReady(true);
    } catch {
      setFailed(true);
    }
    return ()=>{release();update.current=()=>{};fit.current=()=>{};element.replaceChildren();};
  },[rows,onSelect,onFocus,onMapClick,sdk,highestScore]);
  useEffect(()=>{
    setPin(null);
    fit.current();
    update.current();
  },[selected,rows,sdk]);
  const selectedRow = rows.find(x=>x.name===selected);
  const focused = pin?.area===selected ? selectedRow?.rankedComparisons[pin.index] : undefined;
  const located = selectedRow?.rankedComparisons.filter(item=>item.coordinates).length ?? 0;
  return <div className="relative h-full min-w-0 overflow-hidden bg-white">
    {failed ? <div role="alert" className="p-4 text-sm text-slate-700">카카오 지도를 불러오지 못했습니다. 생활권 목록은 이용할 수 있습니다.</div> :
      <div ref={host} aria-label="카카오맵 생활권 59㎡ 실거래 지도" aria-busy={!ready}
        className="relative z-0 h-full overflow-hidden bg-slate-100" />}
    {!failed && ready && selectedRow && selectedRow.rankedComparisons.length>0 && <div className="hidden flex-wrap items-center justify-between gap-x-2 border-t border-slate-200 px-3 py-2 text-xs lg:absolute lg:flex lg:bottom-9 lg:right-3 lg:z-10 lg:max-w-[55%] lg:rounded-md lg:border lg:bg-white lg:shadow-sm">
      <span role="status" className="text-slate-700">{focused ? `${pin!.index+1}위 ${focused.name} · ${aptLivingPriceText(focused.price)}` :
        `${selectedRow.name} 대표 단지 ${located}곳 표시${located<selectedRow.rankedComparisons.length ? ` · 위치 미확인 ${selectedRow.rankedComparisons.length-located}곳` : ''}`}</span>
      {located>0 && <button type="button" onClick={()=>fit.current()} className="font-semibold text-blue-800 underline">대표 단지 다시 보기</button>}
    </div>}
  </div>;
}
export function AptTierRepresentativeList({ rows, active }: { rows: Row['rankedComparisons']; active?: number }) {
  if (!rows.length) return null;
  return <section aria-label="급지 대표 단지" className="mt-2">
    <h4 className="text-sm font-semibold text-slate-900">대표 단지 {rows.length}곳</h4>
    <ol aria-label="급지 산정에 사용한 단지와 면적" className="mt-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {rows.map((s,index)=><li key={s.id ?? s.name} className={`grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-2 px-2 py-1.5 text-xs ${active===index ? "bg-blue-50" : ""}`}>
        <span aria-hidden="true" className="pt-px text-center font-semibold tabular-nums text-slate-500">{index+1}</span>
        <span className="min-w-0 break-words font-medium text-slate-900">
          {s.id ? <a className="text-blue-800 underline" href={`/?view=map&complex=${encodeURIComponent(s.id)}`}>{s.name}</a> : s.name}
        </span>
        <strong className="self-start whitespace-nowrap text-right tabular-nums">{aptLivingPriceText(s.price)}</strong>
        <span className="col-span-2 col-start-2 break-words text-slate-600">
          {s.tradeKind===1 ? '입주권' : s.tradeKind===2 ? '분양권' : '매매'} · {aptRepresentativeBandText(s.representativeArea)}
          {s.homes ? ' · '+s.homes.toLocaleString('ko-KR')+'세대' : ''}{s.weight!==undefined ? ' ('+Math.round(s.weight*100)+'%)' : ''}
        </span>
      </li>)}
    </ol>
  </section>;
}

export default function AptLivingPriceMap() {
  const [feed,setFeed] = useState<AptLivingPriceResult|null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [selected,setSelected] = useState<string|null>(()=>{
    const area = new URLSearchParams(window.location.search).get('area');
    return area==='올림픽훼밀리타운' ? '가락시장' : area;
  });
  const [mobileSearch,setMobileSearch] = useState(false);
  const [focused,setFocused] = useState<{area:string;index:number} | null>(null);
  const [query,setQuery] = useState('');
  const detailPanel = useRef<HTMLElement>(null);
  useEffect(()=>{
    const stop = new AbortController();
    const signal = AbortSignal.any([stop.signal,AbortSignal.timeout(25_000)]);
    fetch('/api/apt/living-prices',{signal}).then(async response=>{
      if (!response.ok) throw Error('LIVING_PRICE_UNAVAILABLE');
      const data: AptLivingPriceResult = await response.json();
      if (!Array.isArray(data.rows) || !Array.isArray(data.months) || !data.rows.length) throw Error('INVALID_LIVING_PRICES');
      if (!stop.signal.aborted) setFeed(data);
    }).catch(()=>{if (!stop.signal.aborted) setError(true);});
    return ()=>stop.abort();
  },[attempt]);
  const result = feed;
  const detail = result?.rows.find(r=>r.name===selected);
  const minimumHomes=result?.minimumHouseholds ?? aptLivingMinimumHouseholds;
  const reviewedTargets=detail?.reviewedTargets?.filter(row=>row.homes>=minimumHomes && row.status!=='excluded_by_households') ?? [];
  const list = result?.rows.filter(row=>[row.name,row.district,...(row.reviewedTargets?.length ? ['용산역','신용산역'] : []),...(row.name==='가락시장' ? ['올림픽훼밀리타운','올림픽훼미리타운'] : []),...row.dongs,...row.includedDongs].some(label=>label.includes(query.trim())));
  const select = useCallback((name:string) => {
    setSelected(name);
    setMobileSearch(false);
    setFocused(null);
    if (detailPanel.current) detailPanel.current.scrollTop=0;
  },[]);
  const dismissMobile = useCallback(()=>{
    if (window.matchMedia('(min-width: 1024px)').matches) return;
    setMobileSearch(false);
    setSelected(null);
    setFocused(null);
  },[]);
  const focus = useCallback((area:string,index:number)=>setFocused({area,index}),[]);
  return <section aria-label="생활권 급지" className="h-full" onKeyDown={e=>{if(e.key==='Escape') dismissMobile();}}>
    {error && <p role="alert">생활권 시세를 불러오지 못했습니다. <button className="text-blue-800 underline" onClick={()=>{setError(false);setAttempt(attempt+1);}}>다시 시도</button></p>}
    {!result && !error && <p role="status">저장된 매매 실거래를 불러오는 중입니다.</p>}
    {result && !result.months.length && <p role="status">저장된 실거래 자료가 없습니다.</p>}
    {result && <div className="relative h-full min-w-0">
      <div className="relative h-full min-w-0">
        <PriceMap rows={result.rows} highestScore={result.highestScore} selected={selected} onSelect={select} onFocus={focus} onMapClick={dismissMobile}/>
      </div>
      <button type="button" aria-label="생활권 검색" aria-expanded={mobileSearch} aria-controls="apt-tier-sidebar"
        onClick={()=>setMobileSearch(value=>!value)}
        className="absolute right-3 top-3 z-20 grid size-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md lg:hidden">
        {mobileSearch ? <X aria-hidden="true" className="size-5"/> : <Search aria-hidden="true" className="size-5"/>}
      </button>
      <aside id="apt-tier-sidebar" className={`absolute inset-x-0 bottom-0 z-20 max-h-[46dvh] min-w-0 flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-3 shadow-md lg:inset-y-3 lg:left-3 lg:right-auto lg:flex lg:max-h-none lg:w-[min(24rem,36vw)] lg:space-y-2 lg:rounded-xl ${mobileSearch || detail ? 'flex' : 'hidden'}`}>
        {detail && <section ref={detailPanel} aria-label="선택한 생활권" className={`min-h-0 overflow-y-auto overscroll-contain rounded-lg bg-slate-50 p-3 lg:block lg:max-h-[52dvh] lg:shrink-0 lg:p-2 ${mobileSearch ? 'hidden' : 'block'}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{aptLivingRankText(detail.score)} · {detail.name} · {aptLivingPriceText(detail.price)}</h3>
            <button type="button" onClick={dismissMobile} aria-label="급지 상세 닫기" className="-m-1 grid size-10 shrink-0 place-items-center rounded-full text-slate-700 lg:hidden"><X aria-hidden="true" className="size-5"/></button>
          </div>
          <p className="text-xs text-slate-600">{detail.district}{detail.includedDongs.length ? ` · ${detail.includedDongs.join('·')}` : ''}</p>
          <p className="text-xs text-slate-600">실거래 {detail.deals}건 · 비교 단지 {detail.complexCount}곳 (후보 {detail.candidateComplexes}곳)</p>
          <AptTierRepresentativeList rows={detail.rankedComparisons} active={focused?.area===detail.name ? focused.index : undefined}/>
          {detail.rankedComparisons.some(row=>!row.coordinates) && <p className="text-xs text-slate-600 lg:hidden">지도 위치 미확인 {detail.rankedComparisons.filter(row=>!row.coordinates).length}곳</p>}
          {detail.referenceDeals > 0 && <p className="text-xs text-slate-600">별도 수집 단지 {detail.referenceComplexes}곳의 거래 {detail.referenceDeals}건 포함</p>}
          {detail.price!==null && <p className="text-xs text-slate-600">대표 단지 금액은 모두 전용 59㎡ 환산가</p>}
          {detail.price===null && <p className="text-xs text-slate-600">{detail.missingHouseholds ? '대표 단지 세대수 확인 중' : `${minimumHomes}세대 이상이면서 가격을 확인한 단지가 없습니다.`}</p>}
          {!!detail.missingReferencePeaks && <p className="text-xs text-slate-600">개별 금액 미확인 참고 거래 {detail.missingReferencePeaks}건은 최고가 산정에서 제외</p>}
          {detail.assessment && <section aria-label="산정 제외 사유" className="mt-2 space-y-1 text-xs text-slate-600">
            <p>59㎡ 이상 가격 확인 불가 {detail.assessment.counts.sample_short}곳 · 매매 없음 {detail.assessment.counts.no_sales}곳</p>
            {!reviewedTargets.length && detail.assessment.sampleExamples.map(row=><p key={row.name}>
              {row.name} · {aptRepresentativeBandText(row.representativeArea)} {row.sales}건 / 전체 {row.cleanSales}건
            </p>)}
          </section>}
          {!!reviewedTargets.length && <section aria-label="용산역 주상복합 비교 단지" className="mt-2 border-t border-slate-200 pt-2">
            <h4 className="text-xs font-semibold">용산역 주상복합 {reviewedTargets.length}곳</h4>
            <ul className="mt-1 grid grid-cols-1 gap-x-3 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-1">
              {reviewedTargets.map(t=><li key={t.name} className="flex flex-wrap justify-between gap-x-2">
                <span>{t.name}</span><span className="shrink-0 tabular-nums text-slate-600">{t.status==='type_unverified' ? '공식 타입 미확인' : t.status==='no_sales' ? '매매 없음' :
                  t.representativeArea ? `${aptRepresentativeBandText(t.representativeArea)} · ${t.sales}건${t.status==='sample_short' ? ' (표본 부족)' : ''}`
                    : t.cleanSales ? `대표 타입 표본 부족 · 매매 ${t.cleanSales}건` : '매매 표본 없음'}</span>
              </li>)}
            </ul>
          </section>}
        </section>}
        <input type="search" aria-label="생활권 이름 검색" placeholder="생활권 이름 검색" value={query} onChange={e=>setQuery(e.target.value)} className={`w-full shrink-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm lg:order-first lg:block ${mobileSearch ? 'block' : 'hidden'}`}/>
        <ul aria-label="생활권 급지 목록" className={`mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain lg:block ${mobileSearch ? 'block' : 'hidden'}`}>
          {list?.map(row=>{
            const band=aptLivingPriceColor(row.score,result.highestScore);
            return <li key={row.name}><button type="button" aria-pressed={selected===row.name} onClick={()=>select(row.name)} className="flex w-full justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50">
              <span className="min-w-0">
                <strong className="block truncate">{row.name}{row.reviewedTargets?.length ? " · 용산역" : ""}<small className="ml-1 font-normal text-slate-500">{row.district}</small></strong>
                <small className="block text-slate-600">{aptLivingPriceText(row.price)}{row.price!==null ? ' (59㎡ 환산)' : ''} · {row.complexCount}곳·{row.deals}건</small>
              </span>
              <span className="shrink-0 self-center whitespace-nowrap rounded px-1.5 py-1 text-xs font-semibold tabular-nums" style={{color:band.fg,backgroundColor:band.bg}}>{aptLivingRankText(row.score)}</span>
            </button></li>;
          })}
        </ul>
        {list?.length===0 && <p className={`text-xs text-slate-600 lg:block ${mobileSearch ? 'block' : 'hidden'}`}>일치하는 생활권이 없습니다.</p>}
      </aside>
    </div>}
  </section>;
}
