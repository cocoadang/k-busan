import { useMemo } from 'react';
import { type FlowSurvey, flowSurveyLabel, surveyBand, surveyBands, surveyFocusIndex, surveyPeriodKey } from '../../../src/housing/aptUnifiedFlow';

const fmt=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,minimumFractionDigits:1});
const palette=['#1d4ed8','#0f766e','#b45309'];

function HistoricalSurvey({survey,month,compact=false}:{survey:FlowSurvey;month:string;compact?:boolean}) {
  const focus=surveyFocusIndex(survey,month);
  const observed=useMemo(()=>survey.series.flatMap(row=>row.values).filter((n):n is number=>n!==null),[survey]);
  const x=(i:number)=>24+i/(survey.dates.length-1)*310;
  const min=Math.min(100,...observed)-4, max=Math.max(100,...observed)+4;
  const y=(n:number)=>78-(n-min)/(max-min)*62;
  const first=flowSurveyLabel(survey,survey.baseline);
  const end=flowSurveyLabel(survey,survey.dates[survey.dates.length-1]);
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
      <h4 className="text-sm font-semibold">{survey.label}</h4>
      <span className="text-xs text-slate-600">{first} = 100</span>
    </div>
    {!compact&&<svg role="img" aria-label={survey.label+' 장기 변화'} viewBox="0 0 356 100" className="mx-auto block w-full max-w-lg">
      <line x1="24" x2="334" y1={y(100)} y2={y(100)} stroke="#cbd5e1"/>
      <text x="20" y={y(100)+3} textAnchor="end" fill="#475569" fontSize="8">100</text>
      {focus>=0&&<line x1={x(focus)} x2={x(focus)} y1="12" y2="80" stroke="#94a3b8" strokeDasharray="3 3"/>}
      {survey.series.map((row,j)=>{
        const stroke=palette[j%palette.length], current=row.values[focus];
        return <g key={row.name}>
          <path d={row.values.map((n,i)=>n===null?'':(i>0&&row.values[i-1]!==null?'L':'M')+x(i)+','+y(n)).join(' ')} fill="none" stroke={stroke} strokeWidth="1.5"/>
          {current!=null&&<circle cx={x(focus)} cy={y(current)} r="3" fill={stroke}/>}
        </g>;
      })}
      <text x="24" y="93" fill="#475569" fontSize="8">{first}</text><text x="334" y="93" textAnchor="end" fill="#475569" fontSize="8">{end}</text>
    </svg>}
    {compact&&<p className="mt-1 text-xs text-slate-600">{focus>=0?flowSurveyLabel(survey,survey.dates[focus]):'선택월 자료 없음 · 최신 '+end}</p>}
    <dl className="mt-1.5 grid grid-cols-1 gap-1 min-[340px]:grid-cols-3">
      {survey.series.map(row=>{
        const value=row.values[focus]??null, band=surveyBand(value);
        return <div key={row.name} data-survey-band={band.id} className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5 rounded-lg border border-black/10 px-1.5 py-1 text-slate-950" style={{backgroundColor:band.color}}>
          <dt className="text-xs font-semibold">{row.name}</dt><dd className="text-xs font-bold tabular-nums">{value===null?'자료 없음':fmt.format(value)}</dd>
        </div>;
      })}
    </dl>
    <details className="mt-2 text-xs leading-5 text-slate-600">
      <summary className="cursor-pointer">출처와 조사 기준</summary>
      <p>{survey.note} <a className="underline" href={survey.source}>{survey.provider} 원본</a> · <a className="underline" href={survey.methodSource}>조사 방법</a></p>
    </details>
  </div>;
}

export default function AptHistoricalFlow({surveys,month,compact=false}:{surveys:FlowSurvey[];month:string;compact?:boolean}) {
  const active=surveys.filter(s=>compact?s.key==='bis-all-dwellings':month>=surveyPeriodKey(s,s.dates[0])&&month<=surveyPeriodKey(s,s.dates[s.dates.length-1]));
  if(!active.length)return null;
  return <section aria-labelledby="flow-historical-title" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
    <h3 id="flow-historical-title" className="text-sm font-bold">{compact?'전국 주택 장기 참고':'과거 상대지수'}</h3>
    {!compact&&<p className="text-xs leading-5 text-slate-700">공개 단지 실거래가 없어 생활권 지도와 순위는 표시하지 않습니다. 색은 각 자료의 첫 시점 대비 변화이며 지역 간 가격 순위는 아닙니다.</p>}
    <div className={compact?'':'grid gap-2 lg:grid-cols-3'}>
      {active.map(s=><div key={s.key} className="min-w-0"><HistoricalSurvey survey={s} month={month} compact={compact}/></div>)}
    </div>
    {!compact&&<div aria-label="과거 상대지수 범례" className="flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-slate-700">
      {surveyBands.map(b=><span key={b.id} className="flex items-center gap-1"><span className="size-2.5 rounded-sm border border-black/25" style={{backgroundColor:b.color}}/>{b.label}</span>)}
    </div>}
  </section>;
}
