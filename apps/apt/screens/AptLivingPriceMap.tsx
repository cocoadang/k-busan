import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  aptLivingPriceBands, aptLivingPriceColor, aptLivingPriceRows, aptLivingPriceText,
} from '../../../src/housing/aptLivingPriceMap';
import type { Complex } from './ApartmentBudgetSearch';
import type { Sale } from '../../../src/housing/aptBudgetSales';

type LivingFeed = { directory: Complex[]; prices: Record<string, Sale[]>; snapshotMonths?: string[]; };
type Row = ReturnType<typeof aptLivingPriceRows<Complex>>['rows'][number];

export function AptMapLayers({ living = false }: {living?: boolean}) {
  return <nav aria-label="지도 보기" className="flex gap-2 text-sm font-semibold">
    <a href="/?view=map" aria-current={!living ? 'page' : undefined} className="rounded-lg border border-slate-200 px-3 py-2 aria-[current=page]:border-blue-700 aria-[current=page]:bg-blue-700 aria-[current=page]:text-white">단지 지도</a>
    <a href="/?view=map&layer=living" aria-current={living ? 'page' : undefined} className="rounded-lg border border-slate-200 px-3 py-2 aria-[current=page]:border-blue-700 aria-[current=page]:bg-blue-700 aria-[current=page]:text-white">생활권 시세</a>
  </nav>;
}
function markerText(row: Row) {
  const element = document.createElement('span');
  const color = aptLivingPriceColor(row.price);
  element.className = 'inline-block rounded-md border px-1.5 py-1 text-center font-semibold leading-tight shadow-sm';
  element.style.cssText = `background:${color.bg};color:${color.fg};border-color:${color.stroke}`;
  const name = document.createElement('span');
  name.className = 'block';
  const value = document.createElement('span');
  value.className = 'block whitespace-nowrap tabular-nums';
  name.textContent = row.name;
  value.textContent = row.price === null ? '—' : aptLivingPriceText(row.price);
  element.append(name,value);
  return element;
}
function PriceMap({ rows, selected, onSelect }: { rows: Row[]; selected: string | null; onSelect: (name: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const active = useRef<L.Map | null>(null);
  const selectedName = useRef(selected);
  selectedName.current = selected;
  const update = useRef<() => void>(() => {});
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const instance = L.map(element, { minZoom: 10, maxZoom: 18, scrollWheelZoom:false })
      .setView([37.535,127.005],element.clientWidth < 540 ? 10 : 11);
    active.current = instance;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    const markers = rows.filter((row): row is Row & {anchor:[number,number]} => row.anchor !== null).map(row => ({
      row,
      marker: L.marker(row.anchor,{
        icon:L.divIcon({className:'text-[11px] xl:text-xs', html:markerText(row), iconSize:[65,34], iconAnchor:[32,17]}),
        keyboard:true, title:`${row.name} 생활권 ${aptLivingPriceText(row.price)}`, riseOnHover:true,
      }).on('click',()=>onSelect(row.name)),
    }));
    function paint() {
      const occupied: L.Point[] = [];
      const ordered = [...markers].sort((a,b)=> Number(b.row.name === selectedName.current)-Number(a.row.name === selectedName.current)
        || Number(b.row.price !== null)-Number(a.row.price !== null) || b.row.deals-a.row.deals);
      for (const {row,marker} of ordered) {
        const xy = instance.latLngToContainerPoint(row.anchor);
        const show = instance.getZoom() >= 14 || !occupied.some(p=>Math.abs(p.x-xy.x)<55 && Math.abs(p.y-xy.y)<34);
        if (show) {
          occupied.push(xy);
          if (!instance.hasLayer(marker)) marker.addTo(instance);
          marker.getElement()?.setAttribute('aria-label', `${row.name} 생활권 ${aptLivingPriceText(row.price)}`);
        } else marker.remove();
      }
    }
    update.current = paint;
    instance.on('moveend resize',paint);
    const size = new ResizeObserver(()=>instance.invalidateSize({animate:false}));
    size.observe(element);paint();
    return ()=>{size.disconnect();instance.remove();active.current=null;update.current=()=>{};};
  },[rows,onSelect]);
  useEffect(()=>{
    const row = rows.find(x=>x.name===selected);
    if (row?.anchor && active.current && !active.current.getBounds().contains(row.anchor)) {
      active.current.panTo(row.anchor,{animate:false});
    }
    update.current();
  },[selected,rows]);
  return <div ref={host} aria-label="생활권 59㎡ 실거래 지도" className="relative z-0 h-[50vh] min-h-[340px] rounded-xl border border-slate-200 bg-slate-100 lg:h-[64vh]" />;
}
const monthText = (x: string) => x.slice(0,4)+'.'+x.slice(4);
export default function AptLivingPriceMap() {
  const [feed,setFeed] = useState<LivingFeed|null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [selected,setSelected] = useState<string|null>(null);
  const [query,setQuery] = useState('');
  useEffect(()=>{
    const stop = new AbortController();
    const signal = AbortSignal.any([stop.signal,AbortSignal.timeout(25_000)]);
    fetch('/api/apt/search',{signal}).then(async response=>{
      if (!response.ok) throw Error('LIVING_PRICE_UNAVAILABLE');
      const data: LivingFeed = await response.json();
      if (!stop.signal.aborted) setFeed(data);
    }).catch(()=>{if (!stop.signal.aborted) setError(true);});
    return ()=>stop.abort();
  },[attempt]);
  const result = useMemo(()=>feed?aptLivingPriceRows(feed):null,[feed]);
  const detail = result?.rows.find(r=>r.name===selected);
  const list = result?.rows.filter(row=>row.name.includes(query.trim()) || row.district.includes(query.trim()))
    .sort((a,b)=>(b.price ?? -1)-(a.price ?? -1) || a.name.localeCompare(b.name,'ko'));
  const select = useRef((name:string)=>setSelected(name)).current;
  return <section aria-label="생활권 시세" className="space-y-3">
    <AptMapLayers living />
    <div className="flex flex-wrap items-baseline gap-x-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <h2 className="font-bold text-slate-900">생활권 59㎡ 시세</h2>
      {result?.months.length ? <span className="text-xs text-slate-600">{monthText(result.months[0])}~{monthText(result.months.at(-1)!)} 계약</span> : null}
      <p className="w-full text-xs text-slate-600">저장된 매매 실거래를 59㎡ 금액으로 환산한 단지별 중앙값의 중앙값</p>
      <div aria-label="가격 범례" className="mt-2 flex flex-wrap gap-1.5">
        {[...aptLivingPriceBands,aptLivingPriceColor(null)].map(band=><span key={band.label} className="rounded px-1.5 py-0.5 text-xs font-semibold" style={{color:band.fg,backgroundColor:band.bg}}>{band.label}</span>)}
      </div>
    </div>
    {error && <p role="alert">생활권 시세를 불러오지 못했습니다. <button className="text-blue-800 underline" onClick={()=>{setError(false);setAttempt(attempt+1);}}>다시 시도</button></p>}
    {!result && !error && <p role="status">저장된 매매 실거래를 불러오는 중입니다.</p>}
    {result && !result.months.length && <p role="status">완료된 월의 실거래 자료가 없습니다.</p>}
    {result && <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
      <PriceMap rows={result.rows} selected={selected} onSelect={select}/>
      <aside className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        {detail && <section aria-label="선택한 생활권" className="rounded-lg bg-slate-50 p-2">
          <h3 className="font-bold">{detail.name} · {aptLivingPriceText(detail.price)}</h3>
          <p className="text-xs text-slate-600">실거래 {detail.deals}건 · 거래 단지 {detail.samples.length}곳</p>
          {detail.price===null && <p className="text-xs text-slate-600">2개 단지·5건 이상일 때만 금액을 표시합니다.</p>}
          {detail.samples.length>0 && <ul className="mt-1 max-h-40 space-y-1 overflow-auto text-xs">
            {detail.samples.map(s=><li key={s.complex.id} className="flex justify-between gap-2">
              <a className="text-blue-800 underline" href={`/?view=map&complex=${encodeURIComponent(s.complex.id)}`}>{s.complex.name}</a>
              <span className="shrink-0 tabular-nums">{s.sales}건</span>
            </li>)}
          </ul>}
        </section>}
        <input type="search" aria-label="생활권 이름 검색" placeholder="생활권 이름 검색" value={query} onChange={e=>setQuery(e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-2 text-sm"/>
        <ul aria-label="생활권 시세 목록" className="max-h-[40vh] space-y-1 overflow-auto">
          {list?.map(row=>{
            const band=aptLivingPriceColor(row.price);
            return <li key={row.name}><button type="button" aria-pressed={selected===row.name} onClick={()=>select(row.name)} className="flex w-full justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50">
              <span>{row.name}<small className="ml-1 text-slate-500">{row.district}</small></span>
              <span className="shrink-0 rounded px-1.5 text-xs font-semibold tabular-nums" style={{color:band.fg,backgroundColor:band.bg}}>{aptLivingPriceText(row.price)}</span>
            </button></li>;
          })}
        </ul>
        {list?.length===0 && <p className="text-xs text-slate-600">일치하는 생활권이 없습니다.</p>}
      </aside>
    </div>}
  </section>;
}
