import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Search, TrendingUp } from 'lucide-react';
import { flowChange, fullWindowStart, flowPointAt, flowRanking, unpackTierFlow, flowRelative, tierFlowAsset, type TierFlow } from '../../../src/housing/aptTierFlow';
import { flowComparison, formatFlowChange } from '../../../src/housing/aptTierFlowMapBands';
import AptTierFlowMap from './AptTierFlowMap';

const colors=['#334155','#1d4ed8','#0f766e','#b45309'];
const whole=new Intl.NumberFormat('ko-KR');
const decimal=new Intl.NumberFormat('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1});
const flowMonthLabel=(key:string)=>`${key.slice(0,4)}년 ${Number(key.slice(5))}월`;
const short=(value:string) => value.slice(2).replace('-','.');
const delta=(v:number|null) => v===null ? '—' : decimal.format(Math.abs(v)<.05?0:v).replace(/^-/,'−').replace(/^([^−])/,(s)=>v>=.05?'+'+s:s);
const hasIndex=(data:TierFlow,name:string)=>data.periods.some((_,i)=>flowRelative(flowPointAt(data.areas[name],i)?.[0],flowPointAt(data.areas[data.anchor],i)?.[0])!==null);

function FlowHistory({data,picks,focus,onFocus}:{
  data:TierFlow;picks:string[];focus:number;onFocus:(i:number)=>void;
}) {
  const series=picks.map(name=>({name,values:data.periods.map((_,i)=>{
    const point=flowPointAt(data.areas[name],i);
    if (!point) return null;
    return flowRelative(point[0],flowPointAt(data.areas[data.anchor],i)?.[0]);
  })}));
  const values=series.flatMap(s=>s.values).filter((value):value is number=>value!==null);
  if (!values.length) return <p className="py-8 text-center text-sm text-slate-500">{picks.length?'이 기준으로 비교할 수 있는 거래 자료가 없습니다.':'비교할 생활권을 선택하세요.'}</p>;
  const smallest=Math.min(...values),largest=Math.max(...values);
  const tickStep=Math.max(5,Math.ceil((largest-smallest)/25)*5);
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
      <svg viewBox="0 0 360 163" className="block w-full" role="img" aria-label={`생활권 상대지수 변화 (${data.anchor}=100)`}>
        <line x1={x(focus)} y1="16" x2={x(focus)} y2="136" stroke="#94a3b8" strokeDasharray="3 3" />
        {ticks.map(t=><g key={t}>
          <line x1="46" x2="340" y1={y(t)} y2={y(t)} stroke={t===100?'#94a3b8':'#e2e8f0'} />
          <text x="39" y={y(t)+3} fontSize="8" textAnchor="end" fill="#64748b">{whole.format(t)}</text>
        </g>)}
        {series.map((s,j)=><g key={s.name}>
          <path fill="none" stroke={colors[j]} strokeWidth="1.8" strokeLinejoin="round"
            d={s.values.map((v,i)=>v===null?'':(i>0&&s.values[i-1]!==null&&data.periods[i-1].months===data.periods[i].months?'L':'M')+x(i)+','+y(v)).join(' ')} />
          {s.values.map((v,i)=>v!==null&&<circle key={i} cx={x(i)} cy={y(v)} r={i===focus?3.25:data.periods[i].months<6?1.2:Math.min(2,12/data.periods.length)} fill={i===focus?colors[j]:'white'} stroke={colors[j]} strokeWidth="1.35"><title>{s.name} {data.periods[i].label}: {decimal.format(v)}{data.periods[i].months<6?' (기간이 짧은 참고값)':''}</title></circle>)}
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
        <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">{s.values[focus]===null?'자료 없음':decimal.format(s.values[focus])}</p>
      </div>)}
    </div>
  </>;
}

function TierFlowBody({data}:{data:TierFlow}) {
  const periods=data.periods, last=periods.length-1;
  const [focus,setFocus]=useState(last);
  const firstFull=fullWindowStart(data);
  const [base,setBase]=useState(firstFull);
  const [changeMode,setChangeMode]=useState(false);
  const [playing,setPlaying]=useState(false);
  const baseline=changeMode&&base<focus?base:firstFull;
  const currentLabel=flowMonthLabel(periods[focus].label);
  const milestones=useMemo(()=>[...new Set([firstFull,...['2011-06','2016-06','2021-06']
    .map(label=>periods.findIndex(period=>period.label===label)).filter(i=>i>=0),last])],[periods,firstFull,last]);
  const frames=useMemo(()=>milestones.filter(i=>!changeMode||i>base),[milestones,changeMode,base]);
  const goTo=(i:number)=>{setPlaying(false);if(i<=base)setBase(firstFull);setFocus(i);};
  useEffect(()=>{
    if (!playing) return;
    const next=frames.find(i=>i>focus);
    const timer=window.setTimeout(()=>{if(next===undefined)setPlaying(false);else setFocus(next);},1100);
    return()=>window.clearTimeout(timer);
  },[playing,frames,focus]);
  const movers=useMemo(()=>!changeMode?[]:Object.keys(data.areas).flatMap(name=>{
    const change=flowComparison(data,name,baseline,focus);
    return change===null?[]:[{name,change}];
  }).sort((a,b)=>b.change-a.change||a.name.localeCompare(b.name,'ko')),[data,baseline,focus,changeMode]);
  const [picks,setPicks]=useState(()=>[data.anchor,'반포','잠실','과천'].filter(k=>hasIndex(data,k)).slice(0,3));
  const [filter,setFilter]=useState('');
  const [chooser,setChooser]=useState('');
  const [details,setDetails]=useState<string|null>(null);
  const series=useMemo(()=>flowRanking(data,focus).filter(row=>row.relative!==null),[data,focus]);
  const compare=useMemo(()=>flowRanking(data,baseline).filter(row=>row.relative!==null),[data,baseline]);
  const ranks=new Map<string,number>(compare.map(row=>[row.name,row.rank]));
  const sameRankScope=focus>=baseline && compare.length===series.length && series.every(row=>ranks.has(row.name));
  const selectedRange=data.periods[focus];
  const unavailable=Object.keys(data.areas).filter(k=>flowRelative(flowPointAt(data.areas[k],focus)?.[0],flowPointAt(data.areas[data.anchor],focus)?.[0])===null);
  const query=filter.trim().replace(/\s+/g,'');
  const match=(n:string)=>!query || (n+data.areas[n].district+(data.areas[n].region ?? '')).replace(/\s+/g,'').includes(query);
  const displayed=series.filter(r=>match(r.name));
  const add=(name:string)=>{
    if (!name || picks.includes(name)) return;
    setPicks(list=>list.length<4?[...list,name]:list);setChooser('');
  };
  const extremes=[
    {label:'상승 상위',color:'text-red-800',rows:movers.filter(row=>row.change>=.05).slice(0,5)},
    {label:'하락 상위',color:'text-blue-800',rows:movers.filter(row=>row.change<=-.05).slice(-5).reverse()},
  ];
  return <div className="mx-auto max-w-5xl space-y-3 text-slate-950">
    <header className="flex items-start justify-between gap-3 px-1 py-1">
      <div><p className="text-xs font-semibold text-blue-800">국토교통부 아파트 실거래</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">급지 흐름</h2>
        <p className="mt-1 text-sm text-slate-600">{flowMonthLabel(periods[0].label)} ~ {flowMonthLabel(periods[last].label)}</p>
      </div>
      <TrendingUp aria-hidden="true" className="mt-2 size-6 text-blue-700"/>
    </header>
    <section aria-label="실거래 타임라인" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="flow-time-slider" className="text-sm font-semibold">{changeMode?'비교 시점':'기준 시점'}</label>
        <output htmlFor="flow-time-slider" className="rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-bold tabular-nums text-blue-900">{currentLabel}</output>
      </div>
      <input id="flow-time-slider" type="range" min={0} max={last} step={1} value={focus}
        onChange={e=>goTo(Number(e.currentTarget.value))} aria-valuetext={currentLabel}
        className="block h-11 w-full cursor-ew-resize accent-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"/>
      <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
        {milestones.map(i=><button type="button" key={i} onClick={()=>goTo(i)} aria-label={flowMonthLabel(periods[i].label)} aria-pressed={focus===i}
          className={'min-h-8 rounded-md px-2 py-1 '+(focus===i?'bg-blue-800 font-bold text-white':'bg-slate-100 font-semibold text-slate-800')}>{periods[i].label.slice(0,4)}</button>)}
        {frames.length>1&&<button type="button" className="min-h-8 rounded-md px-2 font-semibold text-blue-900 underline underline-offset-2"
          onClick={()=>{if(playing)setPlaying(false);else {setFocus(frames[0]);setPlaying(true);}}}>{playing?'정지':'시점 재생'}</button>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
        <div className="inline-flex gap-0.5 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold" role="group" aria-label="지도 보기">
          {['시점별','변화 지도'].map((label,i)=><button type="button" key={label} aria-pressed={changeMode===Boolean(i)}
            onClick={()=>{setPlaying(false);setChangeMode(Boolean(i));}} className={'min-h-8 rounded-md px-2.5 '+(changeMode===Boolean(i)?'bg-white text-blue-900 shadow-sm':'text-slate-600')}>{label}</button>)}
        </div>
        {changeMode&&<label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">비교 기준
          <select value={baseline} disabled={focus<=firstFull} aria-label="변화 지도 비교 기준" onChange={e=>{setPlaying(false);setBase(Number(e.target.value));}} className="min-h-8 rounded-md border border-slate-200 bg-white px-1.5 tabular-nums">
            {periods.map((period,i)=>period.months===6&&(i<focus||i===firstFull)&&<option key={period.label} value={i}>{period.label}</option>)}
          </select>
        </label>}
      </div>
    </section>
    <AptTierFlowMap data={data} focus={focus} baseline={baseline} changeMode={changeMode} picks={picks} onAdd={add}/>
    {changeMode&&<section aria-label="상대지수 변동 상위" className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:gap-5 sm:p-5">
      {extremes.map(({label,color,rows})=><div key={label} className="min-w-0">
        <h3 className={'mb-1.5 text-sm font-bold '+color}>{label}</h3>
        {rows.length?<ol className="divide-y divide-slate-100 text-xs sm:text-sm">{rows.map(({name,change})=>
          <li key={name} className="flex justify-between gap-2 py-1.5"><span className="min-w-0 break-keep">{name}</span><strong className={'shrink-0 tabular-nums '+color}>{formatFlowChange(change)}</strong></li>)}</ol>:<p className="text-xs text-slate-600">해당 생활권 없음</p>}
      </div>)}
    </section>}
    <section aria-labelledby="flow-compare" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="flow-compare" className="text-sm font-bold">생활권 비교</h3>
        <span className="rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">{data.anchor}=100</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {picks.map((name,i)=><button type="button" key={name} onClick={()=>setPicks(p=>p.filter(n=>n!==name))} aria-label={name+' 비교에서 빼기'} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold"
          style={{color:colors[i]}}>{name} ×</button>)}
        <label className="flex min-w-0 items-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-xs font-semibold text-slate-700">
          <select aria-label="비교할 생활권" disabled={picks.length===4} value={chooser} onChange={e=>{setChooser(e.target.value);add(e.target.value);}} className="max-w-36 appearance-none bg-white px-1">
            <option value="">{picks.length===4?'최대 4곳':'+ 생활권 비교'}</option>
            {Object.keys(data.areas).filter(k=>hasIndex(data,k)&&!picks.includes(k)).sort((a,b)=>a.localeCompare(b,'ko')).map(n=><option key={n}>{n}</option>)}
          </select><ChevronDown className="size-3" aria-hidden="true"/>
        </label>
      </div>
      <FlowHistory data={data} picks={picks} focus={focus} onFocus={goTo}/>
    </section>
    <section aria-labelledby="flow-ranks" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 id="flow-ranks" className="text-sm font-bold">생활권 순위</h3>
        <p className="mt-0.5 text-xs text-slate-600">{selectedRange.start} ~ {selectedRange.end} · 비교 가능 {series.length}곳</p></div>
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-600">
        <Search aria-hidden="true" className="size-4 shrink-0"/>
        <input value={filter} onChange={e=>setFilter(e.target.value)} aria-label="생활권 검색" placeholder="생활권 검색" className="min-w-0 flex-1 py-2 outline-none" />
      </label>
      <div className="mt-3 grid grid-cols-[2rem_minmax(0,1fr)_5.3rem_4.4rem] gap-1 px-1 pb-1.5 text-right text-[10px] font-bold text-slate-500 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_6rem] sm:text-xs">
        <span className="text-left">순위</span><span className="text-left">생활권</span><span>상대지수</span><span>격차 변화</span>
      </div>
      {displayed.map(r=>{
        const samples=r.area.periodSamples ? r.area.periodSamples[focus] : r.area.sample;
        const baselineRank=ranks.get(r.name);
        const diff=!sameRankScope||baselineRank===undefined?null:baselineRank-r.rank;
        const d=changeMode?flowComparison(data,r.name,baseline,focus):focus<firstFull?null:flowChange(r.area,data.areas[data.anchor],firstFull,focus);
        return <div key={r.name} className="border-t border-slate-100">
          <button type="button" aria-expanded={details===r.name} onClick={()=>setDetails(k=>k===r.name?null:r.name)}
            className="grid w-full grid-cols-[2rem_minmax(0,1fr)_5.3rem_4.4rem] items-center gap-1 px-1 py-2.5 text-xs tabular-nums hover:bg-slate-50 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_6rem] sm:text-sm">
            <span className="text-left font-bold">{r.rank}</span><span className="truncate text-left font-semibold">{r.name} <span className="ml-1 hidden text-xs font-normal text-slate-500 sm:inline">{samples?`${samples.length}개 단지`:''}</span></span>
            <span className="text-right font-bold">{r.relative===null?'자료 없음':decimal.format(r.relative)}</span><span className={'text-right '+(d===null||Math.abs(d)<.05?'text-slate-600':d>0?'text-teal-700':'text-rose-700')}>{delta(d)}{d!==null?'p':''}</span>
          </button>
          {details===r.name&&<div className="rounded-lg bg-slate-50 p-2.5 text-xs leading-5 text-slate-600">
            <p>{samples?`${samples.length}개 단지 · `:''}{r.sales}건 · {focus<firstFull?'기간이 짧은 참고값':focus===baseline?'비교 기준 구간':diff===null?(!sameRankScope?'비교 대상이 달라 순위 변화 미산정':'첫 구간 자료 없음'):diff===0?'순위 유지':Math.abs(diff)+'계단 '+(diff>0?'상승':'하락')}</p>
            <p>{samples?.map(x=>x[1]).join(', ')}</p>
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
      <p className="mt-1">국토교통부에 신고된 아파트 매매 실거래만 사용합니다.</p>
      <p className="mt-1">현재 확인된 생활권으로 각 시점을 비교합니다. 최근 6개월(기준월 포함)의 전용 59㎡ 이상 일반매매에서 단지별 최고 ㎡당 거래가를 구하고, 400세대 이상 상위 5곳까지 세대수로 가중평균합니다. 취소·확인된 직거래·분양권·입주권은 제외합니다.</p>
      <p>공개 실거래는 2006년 1월부터입니다. 2021년 10월 이전에는 공개 원본에 직거래·중개거래 구분이 없는 거래도 포함합니다. 지역·단지·기준 시점별 자료가 없으면 빈칸으로 둡니다.</p>
      <p>상대지수는 매 기준월의 {data.anchor}를 100으로 놓고 계산합니다. 2006년 1~5월은 1월부터 해당 월까지의 참고값입니다. 격차 변화는 기본적으로 첫 6개월 구간(2006년 6월) 대비입니다. 변화 지도에서는 비교 기준을 바꿀 수 있으며, 기간이 짧은 참고값과는 비교하지 않습니다. 비교 대상이 다른 시점끼리는 순위 변화를 계산하지 않습니다. 순위는 이 화면의 비교 가능 생활권 기준이며, 당시 공식 급지나 현재 급지표와는 다를 수 있습니다.</p>
      <p><a className="underline" href={data.sources.molit}>국토부 실거래가</a>{data.sources.historicalSeoul && <> · 서울 일부 과거분은 <a className="underline" href="https://land.seoul.go.kr/land/rtms/rtmsApartment.do">서울시가 연계 공개한 국토부 신고자료</a>입니다.</>}</p>
    </details>
  </div>;
}

export default function AptTierFlow() {
  const [data,setData]=useState<TierFlow|null>(null);
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(12_000)]);
    const get=(path:string)=>fetch(path,{signal}).then(r=>{if(!r.ok) throw Error('APT_TIER_FLOW_UNAVAILABLE');return r.json();});
    get(tierFlowAsset)
      .then(d=>{if(!abort.signal.aborted)setData(unpackTierFlow(d));})
      .catch(()=>{if(!abort.signal.aborted)setError(true);});
    return()=>abort.abort();
  },[attempt]);
  if(error) return <section className="rounded-xl border bg-white p-4 text-sm" role="status">급지 흐름 자료를 불러오지 못했습니다. <button type="button" className="font-bold text-blue-800" onClick={()=>{setError(false);retry(i=>i+1);}}>다시 시도</button></section>;
  return data?<TierFlowBody data={data}/>:<p role="status" className="text-sm text-slate-600">급지 흐름을 불러오는 중입니다.</p>;
}
