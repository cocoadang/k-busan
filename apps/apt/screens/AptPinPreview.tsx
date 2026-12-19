import { useEffect, useState, type CSSProperties } from 'react';
import type { AptLocationGrade } from '../../../src/housing/aptLocationScores';
import type { MascotPoint } from './aptPinWalk';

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
  const lines = [`여기가 ${name}야!`];
  if (typeof homes==='number' && Number.isInteger(homes) && homes>0) lines.push(`여긴 ${homes.toLocaleString('ko-KR')}세대 규모야!`);
  if (aptPinSchoolDialogue(school)) lines.push('여기는 초품아야!');
  else if (schoolName) lines.push(`학구도에는 ${schoolName}로 나와!`);
  if (lines.length===1 && stops?.length) lines.push('단지 안을 같이 둘러볼까?');
  useEffect(()=>{
    if(stationary || !stops?.length || paused || step>=stops.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const clock=window.setTimeout(()=>{setStep(s=>s+1);setSpoken(s=>Math.min(s+1,lines.length-1));}, step===0?520:860);
    return ()=>window.clearTimeout(clock);
  },[stops,step,paused,stationary,lines.length]);
  const point=(stationary?undefined:stops?.[step-1])??anchor;
  const line=lines[spoken % lines.length];
  const half=Math.min(126,Math.max(0,anchor.width/2-8));
  const dx=Math.max(half+8,Math.min(anchor.width-half-8,point.x))-point.x;
  return <div className="apt-pin-preview" style={{left:point.x,top:point.y,visibility:point.x<0||point.y<0||point.x>anchor.width||point.y>anchor.height?'hidden':undefined}} data-below={point.y<82} data-mascot-left={point.x>anchor.width-48}
    data-step={step} data-stationary={stationary} aria-label="두숨이 단지 안내" onFocus={()=>setPaused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setPaused(false);}}>
    <svg aria-hidden="true" className="apt-pin-mascot" width="42" height="40" viewBox="0 0 36 34">
      <path d="M2 25V13l8-7 8 7v12z" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="1.5"/>
      <path d="M14 26V11l9-8 9 8v15z" fill="#d1fae5" stroke="#065f46" strokeWidth="1.5"/>
      <path d="M10 26v5m10-5v5" stroke="#1e3a8a" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="20" cy="16" r="1" fill="#0f172a"/><circle cx="26" cy="16" r="1" fill="#0f172a"/>
      <path d="M31 18a4 4 0 0 1 4 4c0 3-4 6-4 6s-4-3-4-6a4 4 0 0 1 4-4z" fill="#fb7185" stroke="#9f1239"/>
      <path d="M21 20q2 2 4 0" fill="none" stroke="#065f46" strokeWidth="1" strokeLinecap="round"/>
      <circle cx="31" cy="22" r="1" fill="#fff"/>
    </svg>
    <div className="apt-pin-bubble" style={{left:dx,'--apt-pin-tail':`clamp(14px, calc(50% - ${dx}px), calc(100% - 14px))`} as CSSProperties}>
      <p className="min-w-0 break-keep [overflow-wrap:anywhere] text-xs font-semibold" title={line} aria-live="polite">{line}</p>
      {lines.length>1 && <button type="button" aria-label="다음 말풍선" className="min-h-9 shrink-0 px-2 text-blue-800" onClick={()=>setSpoken(i=>i+1)}>›</button>}
    </div>
  </div>;
}
