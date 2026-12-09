import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Search, TrendingUp } from 'lucide-react';
import { flowChange, flowPointAt, flowRanking, flowRelative, tierFlowAsset, type TierFlow } from '../../../src/housing/aptTierFlow';
import AptTierFlowMap from './AptTierFlowMap';

const colors=['#334155','#1d4ed8','#0f766e','#b45309'];
const whole=new Intl.NumberFormat('ko-KR');
const decimal=new Intl.NumberFormat('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1});
const short=(value:string) => value.slice(2).replace('-','.');
const delta=(v:number|null) => v===null ? '—' : decimal.format(Math.abs(v)<.05?0:v).replace(/^-/,'−').replace(/^([^−])/,(s)=>v>=.05?'+'+s:s);
const price=(p:number)=>whole.format(p)+'만';
const hasPrices=(data:TierFlow,name:string)=>data.areas[name]?.points.some(point=>point && point[0]>0);

function FlowHistory({data,picks,mode,focus,onFocus}:{
  data:TierFlow;picks:string[];mode:'relative'|'price';focus:number;onFocus:(i:number)=>void;
}) {
  const series=picks.map(name=>({name,values:data.periods.map((_,i)=>{
    const point=flowPointAt(data.areas[name],i);
    if (!point) return null;
    return mode==='relative'?flowRelative(point[0],flowPointAt(data.areas[data.anchor],i)?.[0]):point[0]/10_000;
  })}));
  const values=series.flatMap(s=>s.values).filter((value):value is number=>value!==null);
  if (!values.length) return <p className="py-8 text-center text-sm text-slate-500">{picks.length?'이 기준으로 비교할 수 있는 거래 자료가 없습니다.':'비교할 생활권을 선택하세요.'}</p>;
  const smallest=Math.min(...values),largest=Math.max(...values);
  const tickStep=mode==='relative'?Math.max(5,Math.ceil((largest-smallest)/5/5)*5):Math.max(.25,Math.ceil((largest-smallest)/4/.25)*.25);
  const low=Math.max(0,Math.floor(smallest/tickStep)*tickStep-tickStep);
  const high=Math.ceil(largest/tickStep)*tickStep+tickStep;
  const ticks=Array.from({length:Math.round((high-low)/tickStep)+1},(_,i)=>low+i*tickStep);
  const dates=data.periods.map(p=>Date.parse(p.end+'T00:00:00Z'));
  const elapsed=dates[dates.length-1]-dates[0];
  const useDates=elapsed>0&&dates.every(Number.isFinite);
  const x=(i:number)=>46+294*(useDates?(dates[i]-dates[0])/elapsed:i/(data.periods.length-1));
  const y=(p:number)=>136-(p-low)/(high-low)*113;
  const shownTicks=new Set([0,data.periods.length-1]);
  let lastTick=0;
  for (let i=1;i<data.periods.length-1;i++) {
    if (x(i)-x(lastTick)>=43 && x(data.periods.length-1)-x(i)>=43) {shownTicks.add(i);lastTick=i;}
  }
  return <>
    <div className="mx-auto max-w-4xl">
      <svg viewBox="0 0 360 163" className="block w-full" role="img" aria-label={'생활권 실거래 '+(mode==='relative'?'상대 수준':'제곱미터당 가격')+' 변화'}>
        <line x1={x(focus)} y1="16" x2={x(focus)} y2="136" stroke="#94a3b8" strokeDasharray="3 3" />
        {ticks.map(t=><g key={t}>
          <line x1="46" x2="340" y1={y(t)} y2={y(t)} stroke={t===100&&mode==='relative'?'#94a3b8':'#e2e8f0'} />
          <text x="39" y={y(t)+3} fontSize="8" textAnchor="end" fill="#64748b">{mode==='relative'?whole.format(t):new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(t)+'억'}</text>
        </g>)}
        {series.map((s,j)=><g key={s.name}>
          <path fill="none" stroke={colors[j]} strokeWidth="1.8" strokeLinejoin="round"
            d={s.values.map((v,i)=>v===null?'':(i>0&&s.values[i-1]!==null?'L':'M')+x(i)+','+y(v)).join(' ')} />
          {s.values.map((v,i)=>v!==null&&<circle key={i} cx={x(i)} cy={y(v)} r={i===focus?3.25:Math.min(2,12/data.periods.length)} fill={i===focus?colors[j]:'white'} stroke={colors[j]} strokeWidth="1.35"><title>{s.name} {data.periods[i].label}: {decimal.format(v)}</title></circle>)}
        </g>)}
        {data.periods.map((p,i)=>shownTicks.has(i)&&<g key={p.label} onClick={()=>onFocus(i)} className="cursor-pointer">
          <rect x={x(i)-20} y="137" width="40" height="24" fill="transparent" />
          <text x={x(i)} y="153" textAnchor="middle" fontSize="9" fill={i===focus?'#1e3a8a':'#64748b'} fontWeight={i===focus?700:400}>{short(p.label)}</text>
        </g>)}
      </svg>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
      {series.map((s,j)=><div key={s.name} className="rounded-xl bg-slate-50 px-3 py-2 text-left">
        <p className="truncate text-xs font-semibold" style={{color:colors[j]}}>{s.name}</p>
        <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">{s.values[focus]===null?'자료 없음':mode==='relative'?decimal.format(s.values[focus]):price(flowPointAt(data.areas[s.name],focus)![0])}</p>
      </div>)}
    </div>
  </>;
}

function TierFlowBody({data}:{data:TierFlow}) {
  const final=data.periods.length-1;
  const [focus, setFocus]=useState(final);
  const [mode,setMode]=useState<'relative'|'price'>('relative');
  const [picks,setPicks]=useState(()=>[data.anchor,'반포','잠실','과천'].filter(k=>hasPrices(data,k)).slice(0,3));
  const [filter,setFilter]=useState('');
  const [chooser,setChooser]=useState('');
  const [details,setDetails]=useState<string|null>(null);
  const series=useMemo(()=>flowRanking(data,focus),[data,focus]);
  const compare=useMemo(()=>flowRanking(data,0),[data]);
  const ranks=new Map<string,number>(compare.map(row=>[row.name,row.rank]));
  const sameRankScope=compare.length===series.length && series.every(row=>ranks.has(row.name));
  const selectedRange=data.periods[focus];
  const unavailable=Object.keys(data.areas).filter(k=>!flowPointAt(data.areas[k],focus));
  const query=filter.trim().replace(/\s+/g,'');
  const match=(n:string)=>!query || (n+data.areas[n].district).replace(/\s+/g,'').includes(query);
  const displayed=series.filter(r=>match(r.name));
  const add=(name:string)=>{
    if (!name || picks.includes(name)) return;
    setPicks(list=>list.length<4?[...list,name]:list);setChooser('');
  };
  return <div className="mx-auto max-w-5xl space-y-3 text-slate-950">
    <header className="flex items-start justify-between gap-3 px-1 py-1">
      <div><p className="text-xs font-semibold text-blue-800">생활권 실거래</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">급지 흐름</h2>
        <p className="mt-1 text-sm text-slate-600">{data.periods[0].label} ~ {data.periods[final].label} · 비교 가능 {series.length}곳</p>
      </div>
      <TrendingUp aria-hidden="true" className="mt-2 size-6 text-blue-700"/>
    </header>
    <AptTierFlowMap data={data} focus={focus} onFocus={setFocus} picks={picks} onAdd={add}/>
    <section aria-labelledby="flow-compare" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="flow-compare" className="text-sm font-bold">생활권 비교</h3>
        <div aria-label="그래프 기준" className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          {[['relative','압구정=100'],['price','㎡당 가격']].map(([value,label])=><button type="button" key={value} onClick={()=>setMode(value as typeof mode)}
              aria-pressed={mode===value} className={'rounded-md px-2.5 py-1.5 '+(mode===value?'bg-white text-blue-800 shadow-sm':'text-slate-600')}>{label}</button>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {picks.map((name,i)=><button type="button" key={name} onClick={()=>setPicks(p=>p.filter(n=>n!==name))} aria-label={name+' 비교에서 빼기'} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold"
          style={{color:colors[i]}}>{name} ×</button>)}
        <label className="flex min-w-0 items-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-xs font-semibold text-slate-700">
          <select aria-label="비교할 생활권" disabled={picks.length===4} value={chooser} onChange={e=>{setChooser(e.target.value);add(e.target.value);}} className="max-w-36 appearance-none bg-white px-1">
            <option value="">{picks.length===4?'최대 4곳':'+ 생활권 비교'}</option>
            {Object.keys(data.areas).filter(k=>hasPrices(data,k)&&!picks.includes(k)).sort((a,b)=>a.localeCompare(b,'ko')).map(n=><option key={n}>{n}</option>)}
          </select><ChevronDown className="size-3" aria-hidden="true"/>
        </label>
      </div>
      <FlowHistory data={data} picks={picks} mode={mode} focus={focus} onFocus={setFocus}/>
    </section>
    <section aria-labelledby="flow-ranks" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 id="flow-ranks" className="text-sm font-bold">생활권 순위</h3>
        <p className="mt-0.5 text-xs text-slate-600">{selectedRange.start} ~ {selectedRange.end}</p></div>
        <label className="rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold">
          <select aria-label="급지 기준월" value={focus} onChange={e=>setFocus(Number(e.target.value))} className="px-1.5 py-2">
            {data.periods.map((p,i)=><option value={i} key={p.label}>{p.label.replace('-','년 ')}월</option>)}
          </select>
        </label>
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-600">
        <Search aria-hidden="true" className="size-4 shrink-0"/>
        <input value={filter} onChange={e=>setFilter(e.target.value)} aria-label="생활권 검색" placeholder="생활권 검색" className="min-w-0 flex-1 py-2 outline-none" />
      </label>
      <div className="mt-3 grid grid-cols-[2rem_minmax(0,1fr)_5.3rem_4.4rem] gap-1 px-1 pb-1.5 text-right text-[10px] font-bold text-slate-500 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_6rem] sm:text-xs">
        <span className="text-left">순위</span><span className="text-left">생활권</span><span>㎡당 가격</span><span>격차 변화</span>
      </div>
      {displayed.map(r=>{
        const baselineRank=ranks.get(r.name);
        const diff=!sameRankScope||baselineRank===undefined?null:baselineRank-r.rank;
        const d=flowChange(r.area,data.areas[data.anchor],0,focus);
        return <div key={r.name} className="border-t border-slate-100">
          <button type="button" aria-expanded={details===r.name} onClick={()=>setDetails(k=>k===r.name?null:r.name)}
            className="grid w-full grid-cols-[2rem_minmax(0,1fr)_5.3rem_4.4rem] items-center gap-1 px-1 py-2.5 text-xs tabular-nums hover:bg-slate-50 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_6rem] sm:text-sm">
            <span className="text-left font-bold">{r.rank}</span><span className="truncate text-left font-semibold">{r.name} <span className="ml-1 hidden text-xs font-normal text-slate-500 sm:inline">{r.area.sample.length}개 단지</span></span>
            <span className="text-right font-bold">{price(r.price)}</span><span className={'text-right '+(d===null||Math.abs(d)<.05?'text-slate-600':d>0?'text-teal-700':'text-rose-700')}>{delta(d)}{d!==null?'p':''}</span>
          </button>
          {details===r.name&&<div className="rounded-lg bg-slate-50 p-2.5 text-xs leading-5 text-slate-600">
            <p>{r.area.sample.length}/{r.area.total}개 단지 · {r.sales}건 · {focus===0?'기준 구간':diff===null?(!sameRankScope?'비교 대상이 달라 순위 변화 미산정':'첫 구간 자료 없음'):diff===0?'순위 유지':Math.abs(diff)+'계단 '+(diff>0?'상승':'하락')}</p>
            <p>{r.area.sample.map(x=>x[1]).join(', ')}</p>
            {picks.length<4&&!picks.includes(r.name)&&<button type="button" onClick={()=>add(r.name)} className="font-semibold text-blue-800">그래프에 추가</button>}
          </div>}
        </div>;
      })}
      {!displayed.length&&<p className="py-4 text-sm text-slate-600">{unavailable.some(match)?'이 시점에 비교할 수 있는 거래 자료가 없습니다.':'일치하는 생활권이 없습니다.'}</p>}
      {!query&&unavailable.length>0&&<details className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs leading-5 text-slate-600">
        <summary className="cursor-pointer font-semibold">이 시점에 자료 없음 {unavailable.length}곳</summary>{unavailable.join(', ')}
      </details>}
    </section>
    <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600">
      <summary className="cursor-pointer font-semibold text-slate-800">산정 기준과 출처</summary>
      <p className="mt-1">현재 대표단지 중 같은 대표단지 묶음으로 비교하되, 해당 구간에 묶음 전체의 거래가 확인되지 않으면 비워 둡니다. 매 기준월 직전 6개월(기준월 포함)의 전용 59㎡ 이상 일반 중개매매 중 단지별 최고 ㎡당 가격을 세대수로 가중평균합니다. 취소·직거래·분양권·입주권은 제외합니다.</p>
      <p>격차 변화는 첫 구간 대비 압구정과의 상대 수준 차이입니다. 비교 대상이 다른 시점끼리는 순위 변화를 계산하지 않습니다. 순위는 이 화면의 비교 가능 생활권 기준이며, 당시 공식 급지나 현재 급지표와는 다를 수 있습니다.</p>
      <p><a className="underline" href={data.sources.molit}>국토부 실거래가</a> · <a className="underline" href={data.sources.seoul}>서울시 실거래 공개자료</a>{data.sources.historicalSeoul && <> · <a className="underline" href={data.sources.historicalSeoul}>서울부동산정보광장 과거 거래</a></>}</p>
    </details>
  </div>;
}

export default function AptTierFlow() {
  const [data,setData]=useState<TierFlow|null>(null);
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    fetch(tierFlowAsset,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12_000)])})
      .then(r=>{if(!r.ok) throw Error('APT_TIER_FLOW_UNAVAILABLE');return r.json() as Promise<TierFlow>;})
      .then(d=>{if(d.version!==2||!d.areas[d.anchor]||d.periods.length<2)throw Error('APT_TIER_FLOW_INVALID'); if(!abort.signal.aborted)setData(d);})
      .catch(()=>{if(!abort.signal.aborted)setError(true);});
    return()=>abort.abort();
  },[attempt]);
  if(error) return <section className="rounded-xl border bg-white p-4 text-sm" role="status">급지 흐름 자료를 불러오지 못했습니다. <button type="button" className="font-bold text-blue-800" onClick={()=>{setError(false);retry(i=>i+1);}}>다시 시도</button></section>;
  return data?<TierFlowBody data={data}/>:<p role="status" className="text-sm text-slate-600">급지 흐름을 불러오는 중입니다.</p>;
}
