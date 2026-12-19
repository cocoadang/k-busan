import { useEffect, useState } from 'react';
import type { AptLocationGrade } from '../../../src/housing/aptLocationScores';
import type { MascotPoint } from './aptPinWalk';

export type AptPinAnchor = {x:number;y:number;width:number;height:number};
type Rect = Pick<DOMRect,'left'|'top'|'width'|'height'>;
export function aptPinAnchor(pin: Rect, host: Rect): AptPinAnchor {
  return {x:Math.max(0,Math.min(host.width,pin.left+pin.width/2-host.left)),
    y:Math.max(0,Math.min(host.height,pin.top+pin.height/2-host.top)),width:host.width,height:host.height};
}

export function aptPinSchoolDialogue(school?:AptLocationGrade) {
  // A mapped boundary, even if adjacent, is not an observed no-road access.
  return school?.distanceBasis==='walk' && school.adjacentSchool===true && school.crossings===0 &&
    Boolean(school.source) && !school.pending && /통학로|출입구|교문/.test(school.label??'') &&
    !/추정|미확인|경계|직선거리/.test(school.label??'');
}

export function AptPinPreview({name,anchor,stops,school,onDetails}:{name:string;anchor:AptPinAnchor;stops?:MascotPoint[];school?:AptLocationGrade;onDetails:()=>void}) {
  const [step,setStep]=useState(0);
  const [paused,setPaused]=useState(false);
  useEffect(()=>{
    if(!stops?.length || paused || step>=stops.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const clock=window.setTimeout(()=>setStep(s=>s+1), step===0?520:860);
    return ()=>window.clearTimeout(clock);
  },[stops,step,paused]);
  const point=stops?.[step-1]??anchor;
  const line=step===0 ? `여기가 ${name}야!` : step===1 ? '단지 안을 같이 둘러볼까?' : aptPinSchoolDialogue(school)?'여기는 초품아야!':'더 자세히 볼래?';
  const half=Math.min(126,Math.max(0,anchor.width/2-8));
  const dx=Math.max(half+8,Math.min(anchor.width-half-8,point.x))-point.x;
  return <div className="apt-pin-preview" style={{left:point.x,top:point.y}} data-below={point.y<82} data-mascot-left={point.x>anchor.width-48}
    data-step={step} aria-label="두숨이 단지 안내" onFocus={()=>setPaused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setPaused(false);}}>
    <svg aria-hidden="true" className="apt-pin-mascot" width="42" height="40" viewBox="0 0 36 34">
      <path d="M2 25V13l8-7 8 7v12z" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="1.5"/>
      <path d="M14 26V11l9-8 9 8v15z" fill="#d1fae5" stroke="#065f46" strokeWidth="1.5"/>
      <path d="M10 26v5m10-5v5" stroke="#1e3a8a" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="20" cy="16" r="1" fill="#0f172a"/><circle cx="26" cy="16" r="1" fill="#0f172a"/>
      <path d="M31 18a4 4 0 0 1 4 4c0 3-4 6-4 6s-4-3-4-6a4 4 0 0 1 4-4z" fill="#fb7185" stroke="#9f1239"/>
      <path d="M21 20q2 2 4 0" fill="none" stroke="#065f46" strokeWidth="1" strokeLinecap="round"/>
      <circle cx="31" cy="22" r="1" fill="#fff"/>
    </svg>
    <div className="apt-pin-bubble" style={{left:dx}}>
      <p className="min-w-0 truncate text-xs font-semibold" title={line} aria-live="polite">{line}</p>
      <button type="button" className="min-h-9 shrink-0 rounded-full px-2 text-xs font-bold text-blue-800 focus-visible:outline-2" onClick={onDetails}>자세히</button>
    </div>
  </div>;
}
