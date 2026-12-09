import { useEffect, useState } from 'react';

const formatter=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,minimumFractionDigits:1});
const chartColors=['#1d4ed8','#0f766e','#b45309','#7c3aed'];
const asset='/apt-legacy-price-index-v2.json';
type SurveySeries={name:string;values:(number|null)[]};
type LegacySurvey={label:string;source:string;methodSource:string;provider:string;baseline:string;dates:string[];series:SurveySeries[];frequency:'month'|'quarter';note:string;key:string};
type LegacyAsset={version:2;surveys:LegacySurvey[]};
const monthLabel=(m:string)=>m.replace('-','년 ').replace(/ 0/,' ')+'월';

function HistoryChart({survey}:{survey:LegacySurvey}) {
  const end=survey.dates.length-1;
  const dateLabel=(m:string)=>survey.frequency==='quarter' ? m.slice(0,4)+'년 '+Math.ceil(Number(m.slice(5))/3)+'분기' : monthLabel(m);
  const [focus,setFocus]=useState(end);
  const hasValue=survey.series.filter(row=>row.values.some(n=>n!==null));
  const values=hasValue.flatMap(row=>row.values).filter((n):n is number=>n!==null);
  const lo=Math.min(...values), hi=Math.max(...values);
  const step=Math.max(5,Math.ceil((hi-lo)/30)*5);
  const min=Math.max(0,Math.floor(lo/step)*step-step),max=Math.ceil(hi/step)*step+step;
  const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step);
  const x=(i:number)=>46+i/Math.max(1,end)*294;
  const y=(n:number)=>128-(n-min)/(max-min)*107;
  return <>
    <div className="flex flex-wrap justify-between gap-1 text-xs text-slate-600">
      <span>{dateLabel(survey.dates[0])} ~ {dateLabel(survey.dates[end])}</span><span className="font-semibold">{dateLabel(survey.baseline)} 각 지역 = 100</span>
    </div>
    <svg role="img" aria-label={survey.label+" 추이"} viewBox="0 0 360 151" className="mx-auto block w-full max-w-3xl">
      {ticks.map(n=><g key={n}><line x1="46" x2="340" y1={y(n)} y2={y(n)} stroke={n===100?'#94a3b8':'#e2e8f0'}/><text x="40" y={y(n)+3} textAnchor="end" fill="#64748b" fontSize="9">{n}</text></g>)}
      <line x1={x(focus)} x2={x(focus)} y1="16" y2="128" stroke="#94a3b8" strokeDasharray="3 3"/>
      {hasValue.map((row,j)=><g key={row.name}>
        <path d={row.values.map((n,i)=>n===null?'':(i>0&&row.values[i-1]!==null?'L':'M')+x(i)+','+y(n)).join(' ')} fill="none" stroke={chartColors[j%chartColors.length]} strokeWidth="1.65" strokeLinejoin="round"/>
        {row.values[focus]!==null&&<circle cx={x(focus)} cy={y(row.values[focus]!)} r="2.5" fill={chartColors[j%chartColors.length]}><title>{row.name} {formatter.format(row.values[focus]!)}</title></circle>}
      </g>)}
      {Array.from({length:5},(_,i)=>Math.round(end*i/4)).map(i=><text key={i} x={x(i)} y="144" fill="#64748b" fontSize="8" textAnchor="middle">{end<40?(survey.frequency==='quarter'?survey.dates[i].slice(2,4)+'Q'+Math.ceil(Number(survey.dates[i].slice(5))/3):survey.dates[i].slice(2).replace('-','.')):survey.dates[i].slice(0,4)}</text>)}
    </svg>
    <div className="rounded-lg bg-slate-50 px-2 py-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold"><label htmlFor="apt-legacy-month">{survey.frequency==='quarter'?'기준 분기':'기준월'}</label><output htmlFor="apt-legacy-month">{dateLabel(survey.dates[focus])}</output></div>
      <input id="apt-legacy-month" type="range" min={0} max={end} value={focus} onChange={e=>setFocus(Number(e.currentTarget.value))} aria-valuetext={dateLabel(survey.dates[focus])}
        className="h-10 w-full cursor-ew-resize accent-indigo-700"/>
    </div>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
      {hasValue.map((row,i)=><div className="rounded-lg bg-slate-50 p-2" key={row.name}>
        <dt className="text-xs font-semibold" style={{color:chartColors[i%chartColors.length]}}>{row.name}</dt>
        <dd className="text-sm font-bold tabular-nums">{row.values[focus]===null?'자료 없음':formatter.format(row.values[focus]!)}</dd>
      </div>)}
    </dl>
    <p className="text-xs leading-5 text-slate-600">{survey.note} 각 지역이 기준 시점에서 얼마나 달라졌는지를 보여주며, 같은 시점의 절대 가격이나 생활권 순위는 아닙니다. 단지 실거래 지도에 합산하지 않습니다.</p>
    <p className="text-xs text-slate-600"><a className="text-blue-800 underline" href={survey.source}>{survey.provider} {survey.label} 원본</a> · <a className="underline" href={survey.methodSource}>조사 방법</a></p>
  </>;
}

export default function AptLegacyPriceIndex() {
  const [open,setOpen]=useState(false);
  const [data,setData]=useState<LegacyAsset|null>(null);
  const [selected,select]=useState(0);
  const survey=data?.surveys[selected];
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!open||data)return;
    const controller=new AbortController();
    fetch(asset,{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error('APT_LEGACY_SURVEY_UNAVAILABLE');
      const made = await response.json() as LegacyAsset;
      if(made.version!==2 || !made.surveys?.length || made.surveys.some(s=>!s.dates?.length || !s.series?.length || !s.dates.includes(s.baseline)
        || s.series.some(r=>r.values.length!==s.dates.length || !r.values.some(n=>Number.isFinite(n))))) throw Error('APT_LEGACY_SURVEY_INVALID');
      if(!controller.signal.aborted)setData(made);
    }).catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[open,data]);
  return <details onToggle={e=>{setOpen(e.currentTarget.open);setError(false);}} className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-3 sm:p-5">
    <summary className="cursor-pointer text-sm font-bold text-indigo-900">2006년 이전 가격 흐름 <span className="ml-1 text-xs font-normal text-slate-600">실거래 아님 · 시세·가격지수</span></summary>
    {open&&data&&data.surveys.length>1&&<div aria-label="과거 가격 자료 선택" className="flex flex-wrap gap-1">
      {data.surveys.map((row,i)=><button type="button" key={row.key} aria-pressed={i===selected} onClick={()=>select(i)}
        className="rounded-lg border border-indigo-200 px-2.5 py-1.5 text-xs font-semibold aria-pressed:bg-indigo-50">{row.label}</button>)}
    </div>}
    {open&&(survey?<div key={survey.key} className="space-y-3"><HistoryChart survey={survey}/></div>:error?<p role="status" className="text-xs text-slate-600">과거 자료를 불러오지 못했습니다. 닫았다가 다시 열어주세요.</p>:<p role="status" className="text-xs text-slate-600">공개 자료를 불러오는 중입니다.</p>)}
  </details>;
}
