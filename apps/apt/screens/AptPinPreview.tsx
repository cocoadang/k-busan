import { useEffect, useState, type CSSProperties } from 'react';
import type { AptLocationGrade } from '../../../src/housing/aptLocationScores';
import type { MascotPoint } from './aptPinWalk';

const DIALOGUE_INTERVAL_MS = 5_000;

export type AptPinAnchor = {x:number;y:number;width:number;height:number};
type Rect = Pick<DOMRect,'left'|'top'|'width'|'height'>;
export function aptPinAnchor(pin: Rect, host: Rect): AptPinAnchor {
  return {x:Math.max(0,Math.min(host.width,pin.left+pin.width/2-host.left)),
    y:Math.max(0,Math.min(host.height,pin.top+pin.height/2-host.top)),width:host.width,height:host.height};
}

export function aptPinSchoolDialogue(school?:AptLocationGrade) {
  if (!school?.adjacentSchool || school.crossings!==0 || !school.source || school.pending ||
      (school.distanceBasis!==undefined && school.distanceBasis!=='walk')) return false;
  const label=school.label??'';
  if (/추정|미확인|경계|직선거리/.test(label)) return false;
  if (school.distanceBasis==='walk') return /통학로|출입구|교문/.test(label);
  const summary=school.summary??'';
  return /단지 인접 · 차도 횡단 없음$/.test(label) && /보행|통학|등하교|등교/.test(summary) &&
    /무횡단 등교를 확인|차도 횡단 없이 등하교|차도를 건너지 않고|차량 통행로와 교차하지 않는다/.test(summary);
}

export function AptPinPreview({name,anchor,stops,stationary,school,homes,schoolName}:{name:string;anchor:AptPinAnchor;stops?:MascotPoint[];stationary?:boolean;school?:AptLocationGrade;homes?:number;schoolName?:string}) {
  const [step,setStep]=useState(0);
  const [spoken,setSpoken]=useState(0);
  const [paused,setPaused]=useState(false);
  const [bubbleFocused,setBubbleFocused]=useState(false);
  const lines = [`여기가 ${name}야!`];
  if (typeof homes==='number' && Number.isInteger(homes) && homes>0) lines.push(`여긴 ${homes.toLocaleString('ko-KR')}세대 규모야!`);
  if (aptPinSchoolDialogue(school)) lines.push('여기는 초품아야!');
  else if (schoolName) lines.push(`학구도에는 ${schoolName}로 나와!`);
  if (lines.length===1 && stops?.length) lines.push('단지 안을 같이 둘러볼까?');
  useEffect(()=>{
    if(stationary || !stops?.length || bubbleFocused || step>=stops.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const clock=window.setTimeout(()=>setStep(s=>s+1), step===0?520:860);
    return ()=>window.clearTimeout(clock);
  },[stops,step,bubbleFocused,stationary]);
  const lineCount=lines.length;
  useEffect(()=>{
    if(paused || lineCount<2)return;
    const clock=window.setInterval(()=>setSpoken(s=>(s+1)%lineCount),DIALOGUE_INTERVAL_MS);
    return ()=>window.clearInterval(clock);
  },[paused,lineCount]);
  const point=(stationary?undefined:stops?.[step-1])??anchor;
  const line=lines[spoken % lines.length];
  const half=Math.min(126,Math.max(0,anchor.width/2-8));
  const dx=Math.max(half+8,Math.min(anchor.width-half-8,point.x))-point.x;
  return <div className="apt-pin-preview" style={{left:point.x,top:point.y}} data-offscreen={point.x<0||point.y<0||point.x>anchor.width||point.y>anchor.height} data-below={point.y<82} data-mascot-left={point.x>anchor.width-48}
    data-step={step} data-stationary={stationary} aria-label="두숨이 단지 안내" onFocus={()=>setBubbleFocused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setBubbleFocused(false);}}>
    <img aria-hidden="true" alt="" className="apt-pin-mascot" width="42" height="40"
      src="/assets/dsoom-lime-mascot-v1.webp" draggable={false}/>
    <div className="apt-pin-bubble" style={{left:dx,'--apt-pin-tail':`clamp(14px, calc(50% - ${dx}px), calc(100% - 14px))`} as CSSProperties}>
      {lineCount>1 ? <button type="button" className="apt-pin-bubble-copy min-w-0 break-keep [overflow-wrap:anywhere] text-xs font-semibold"
        aria-pressed={paused} title={paused?'말풍선 자동 전환 재생':'말풍선 자동 전환 일시정지'} onClick={()=>setPaused(p=>!p)}>
        {line}<span className="sr-only"> (말풍선 자동 전환 일시정지)</span>
      </button> : <p className="apt-pin-bubble-copy min-w-0 break-keep [overflow-wrap:anywhere] text-xs font-semibold">{line}</p>}
    </div>
  </div>;
}
