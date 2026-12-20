import { useEffect, useState } from 'react';
import { flowPointAt, unpackTierFlowWithHistory, tierFlowAsset, tierFlowHistoricalReviewAsset, poreonRightsAsset, withPoreonFlowRights, type TierFlow } from '../../../src/housing/aptTierFlow';
import { flowMapLocations } from '../../../src/housing/aptTierFlowMapBands';
import AptTierFlowMap from './AptTierFlowMap';

const flowMonthLabel=(key:string)=>`${key.slice(0,4)}년 ${Number(key.slice(5))}월`;

function TierFlowBody({data,available}:{data:TierFlow;available:readonly number[]}) {
  const last=available.length-1;
  const [position,setPosition]=useState(last);
  const focus=available[position];
  const currentLabel=flowMonthLabel(data.periods[focus].label);
  return <div className="mx-auto max-w-7xl space-y-2 text-slate-950 sm:space-y-3">
    <section aria-label="기준 시점 선택" className="rounded-2xl border border-slate-200 bg-white px-3 pt-2.5 pb-2 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="flow-time-slider" className="text-sm font-semibold">기준 시점</label>
        <output htmlFor="flow-time-slider" className="rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-bold tabular-nums text-blue-900">{currentLabel}</output>
      </div>
      <input id="flow-time-slider" type="range" min={0} max={last} step={1} value={position}
        onChange={event=>setPosition(Number(event.currentTarget.value))} aria-valuetext={currentLabel}
        className="block h-10 w-full cursor-ew-resize accent-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"/>
      <div aria-hidden="true" className="flex justify-between gap-2 text-[11px] tabular-nums text-slate-500">
        <span>{flowMonthLabel(data.periods[available[0]].label)}</span>
        <span>{flowMonthLabel(data.periods[available[last]].label)}</span>
      </div>
    </section>
    <AptTierFlowMap data={data} focus={focus}/>
  </div>;
}

export default function AptTierFlow() {
  const [flow,setFlow]=useState<{data:TierFlow;available:number[]}|null>(null);
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(12_000)]);
    const get=(path:string)=>fetch(path,{signal}).then(r=>{if(!r.ok) throw Error('APT_TIER_FLOW_UNAVAILABLE');return r;});
    const optional=(path:string)=>get(path).then(r=>r.json()).catch(()=>null);
    Promise.all([get(tierFlowAsset).then(r=>r.text()),optional(poreonRightsAsset),optional(tierFlowHistoricalReviewAsset)])
      .then(async ([raw,rights,review])=>{
        const data=withPoreonFlowRights(await unpackTierFlowWithHistory(raw,review),rights);
        if (abort.signal.aborted) return;
        const mapped=flowMapLocations(data).map(({name})=>data.areas[name]);
        const available=data.periods.flatMap((period,i)=>
          !period.anchorMissing && flowPointAt(data.areas[data.anchor],i) && mapped.some(area=>flowPointAt(area,i)) ? [i] : []);
        if (!available.length) throw Error('APT_TIER_FLOW_NO_OBSERVED_PERIOD');
        setFlow({data,available});
      })
      .catch(()=>{if(!abort.signal.aborted)setError(true);});
    return()=>abort.abort();
  },[attempt]);
  if(error) return <section className="rounded-xl border bg-white p-4 text-sm" role="status">급지 흐름 자료를 불러오지 못했습니다. <button type="button" className="font-bold text-blue-800" onClick={()=>{setError(false);retry(i=>i+1);}}>다시 시도</button></section>;
  return flow?<TierFlowBody {...flow}/>:<p role="status" className="text-sm text-slate-600">급지 흐름을 불러오는 중입니다.</p>;
}
