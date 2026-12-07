import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  aptLivingPriceBands, aptLivingPriceColor, aptLivingPriceMinimum, aptLivingPriceText, type AptLivingPriceResult,
} from '../../../src/housing/aptLivingPriceMap';

type Row = AptLivingPriceResult['rows'][number];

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
  const [feed,setFeed] = useState<AptLivingPriceResult|null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [selected,setSelected] = useState<string|null>(null);
  const [query,setQuery] = useState('');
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
  const list = result?.rows.filter(row=>[row.name,row.district,...row.dongs].some(label=>label.includes(query.trim())));
  const select = useRef((name:string)=>setSelected(name)).current;
  return <section aria-label="생활권 급지" className="space-y-3">
    <div className="flex flex-wrap items-baseline gap-x-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <h2 className="font-bold text-slate-900">생활권 59㎡ 평균가</h2>
      {result?.months.length ? <span className="text-xs text-slate-600">{monthText(result.months[0])}~{monthText(result.months.at(-1)!)} 계약 · 저장된 신고분</span> : null}
      <p className="w-full text-xs text-slate-600">전용 59㎡대 실거래를 59㎡로 환산 · 생활권당 10건 이상</p>
      <div aria-label="가격 범례" className="mt-2 flex flex-wrap gap-1.5">
        {[...aptLivingPriceBands].reverse().map((band,index)=><span key={band.label} className="rounded px-1.5 py-0.5 text-xs font-semibold" style={{color:band.fg,backgroundColor:band.bg}}>{index+1}급지 · {band.label}</span>)}
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">표본 부족</span>
      </div>
    </div>
    {error && <p role="alert">생활권 시세를 불러오지 못했습니다. <button className="text-blue-800 underline" onClick={()=>{setError(false);setAttempt(attempt+1);}}>다시 시도</button></p>}
    {!result && !error && <p role="status">저장된 매매 실거래를 불러오는 중입니다.</p>}
    {result && !result.months.length && <p role="status">저장된 실거래 자료가 없습니다.</p>}
    {result && <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
      <PriceMap rows={result.rows} selected={selected} onSelect={select}/>
      <aside className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        {detail && <section aria-label="선택한 생활권" className="rounded-lg bg-slate-50 p-2">
          <h3 className="font-bold">{detail.name} · {aptLivingPriceText(detail.price)}</h3>
          <p className="text-xs text-slate-600">{detail.district}{detail.dongs.length ? ` · ${detail.dongs.join('·')}` : ''}</p>
          <p className="text-xs text-slate-600">실거래 {detail.deals}건 · 거래 단지 {detail.samples.length}곳</p>
          {detail.price===null && <p className="text-xs text-slate-600">{detail.dongs.length ? `실거래 ${aptLivingPriceMinimum}건 이상부터 산정합니다.` : '생활권에 포함할 단지가 확인되지 않았습니다.'}</p>}
          {detail.samples.length>0 && <ul className="mt-1 max-h-40 space-y-1 overflow-auto text-xs">
            {detail.samples.map(s=><li key={s.complex.id} className="flex justify-between gap-2">
              <a className="text-blue-800 underline" href={`/?view=map&complex=${encodeURIComponent(s.complex.id)}`}>{s.complex.name}</a>
              <span className="shrink-0 tabular-nums">{aptLivingPriceText(s.price)} · {s.sales}건</span>
            </li>)}
          </ul>}
        </section>}
        <input type="search" aria-label="생활권 이름 검색" placeholder="생활권 이름 검색" value={query} onChange={e=>setQuery(e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-2 text-sm"/>
        <ul aria-label="생활권 급지 목록" className="max-h-[40vh] space-y-1 overflow-auto">
          {list?.map(row=>{
            const band=aptLivingPriceColor(row.price);
            return <li key={row.name}><button type="button" aria-pressed={selected===row.name} onClick={()=>select(row.name)} className="flex w-full justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50">
              <span className="min-w-0">
                <strong className="block truncate">{row.name}<small className="ml-1 font-normal text-slate-500">{row.district}</small></strong>
                <small className="block text-slate-600">{row.tier !== null ? `${row.tier}급지 · ` : ''}{row.deals}건</small>
              </span>
              <span className="shrink-0 self-center whitespace-nowrap rounded px-1.5 py-1 text-xs font-semibold tabular-nums" style={{color:band.fg,backgroundColor:band.bg}}>{aptLivingPriceText(row.price)}</span>
            </button></li>;
          })}
        </ul>
        {list?.length===0 && <p className="text-xs text-slate-600">일치하는 생활권이 없습니다.</p>}
      </aside>
    </div>}
  </section>;
}
