import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AptLocationGrade } from '../../../src/housing/aptLocationScores';
import { aptMascotAdvance, aptMascotDisplay, type MascotPolygons, aptMascotPathLength, aptMascotPhasePosition, type MascotPoint } from './aptPinWalk';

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

type PinFacts = {
  name:string; homes?:number; schoolName?:string; school?:AptLocationGrade;
  station?:AptLocationGrade; terrain?:AptLocationGrade; terrainSample?:AptLocationGrade;
};

const metricNumber = '([0-9]+(?:,[0-9]{3})*(?:[.][0-9]+)?)';
const routeMetres = new RegExp('(직선거리|경계|보행망|도보망?|도보거리)\\s+' + metricNumber + '\\s*m\\b');
const reliefMetres = new RegExp('고도차\\s+' + metricNumber + '\\s*m\\b');
const metresText = (metres:number) => metres.toLocaleString('ko-KR', {maximumFractionDigits:2}) + 'm';

function distanceDialogue(metric: AptLocationGrade | undefined, axis: 'station'|'school', officialSchool?:string) {
  if (!metric?.source || !metric.label) return;
  const segments=metric.label.split(' · ');
  const schoolSegment=axis==='school' ? segments.find(part=>/^[^\n·]+?초(?:등학교)?(?: (?:정문|교문|배정구역 기준))?$/.test(part)) : undefined;
  let name=axis==='station'
    ? (segments[0]==='버스' && segments[1] ? segments[1] : segments[0]==='BRT' && segments[1] ? 'BRT '+segments[1] : segments[0]).replace(/^(.+?)(?<!역) (\d+번 출구)$/, '$1역 $2')
    : schoolSegment;
  if (!name) return;
  if (axis==='school') {
    const schoolKey=(value:string)=>value.replace(/ (?:정문|교문|배정구역 기준)$/,'').replace(/등학교$/,'').replace(/\s+/g,'');
    if (officialSchool && schoolKey(name)!==schoolKey(officialSchool)) return;
    // A split-zone distance belongs only to the portion assigned to that school.
    if (name.endsWith(' 배정구역 기준')) name=name.replace(' 배정구역 기준','(해당 배정구역 기준)');
  }
  if (metric.distanceBasis==='boundary-touch' && axis==='school') return `${name}와 단지 경계가 맞닿아 있어!`;
  const match=metric.label.match(routeMetres);
  const straight=metric.distanceBasis==='boundary' || match?.[1]==='직선거리' || match?.[1]==='경계';
  if (!straight && /단지 기준 경로 미확인/.test(metric.label)) return;
  const metres=axis==='school' && straight && metric.schoolDistanceMetres!==undefined
    ? metric.schoolDistanceMetres : match ? Number(match[2].replaceAll(',','')) : NaN;
  if (!Number.isFinite(metres) || metres<0 || (metres===0 && !straight)) return;
  if (metres===0) return `지도상 ${name}까지 직선거리 0m야!`;
  const basis=straight ? '직선거리'
    : /보행망|도보망/.test(match?.[1]??'') ? '보행망 기준' : '도보';
  return `${name}까지 ${basis} ${metresText(metres)}야!`;
}

function terrainDialogue(terrain?:AptLocationGrade, sample?:AptLocationGrade) {
  for (const metric of [terrain,sample]) {
    if (!metric?.source || !metric.label) continue;
    const relief=metric.label.match(reliefMetres);
    const metres=relief ? Number(relief[1].replaceAll(',','')) : NaN;
    if (Number.isFinite(metres) && metres>=0) {
      // Relief measures elevation range around the property, not a route gradient.
      return `단지 주변 고도차는 ${metresText(metres)}야!`;
    }
  }
  if (!terrain?.source) return;
  const grade=terrain.label?.match(/^(평탄|완만|일부 경사|언덕|가파른 언덕) · 공개 지형 자료$/)?.[1];
  const description=grade==='평탄' ? '평탄한 편이야' : grade==='완만' ? '완만한 편이야' :
    grade==='일부 경사' ? '일부 경사가 있어' : grade==='언덕' ? '언덕 지형이야' : grade==='가파른 언덕' ? '가파른 언덕 지형이야' : undefined;
  if (description) return `공개 지형 자료에선 ${description}!`;
}

export function aptPinDialogue({name,homes,schoolName,school,station,terrain,terrainSample}:PinFacts) {
  const lines=[`여기가 ${name}야!`];
  const stationLine=distanceDialogue(station,'station');
  const schoolLine=distanceDialogue(school,'school',schoolName);
  const groundLine=terrainDialogue(terrain,terrainSample);
  if (stationLine) lines.push(stationLine);
  if (schoolLine) lines.push(schoolLine);
  if (groundLine) lines.push(groundLine);
  if (typeof homes==='number' && Number.isInteger(homes) && homes>0) lines.push(`여긴 ${homes.toLocaleString('ko-KR')}세대 규모야!`);
  if (aptPinSchoolDialogue(school)) lines.push('여기는 초품아야!');
  else if (schoolName) lines.push(`학구도에는 ${schoolName}로 나와!`);
  return lines;
}

export function AptPinPreview({anchor,stops,segmentLengths,stationary,hidden,screenBoundary,...facts}:PinFacts & {anchor:AptPinAnchor;stops?:MascotPoint[];segmentLengths?:number[];stationary?:boolean;hidden?:boolean;screenBoundary?:MascotPolygons}) {
  const root=useRef<HTMLDivElement>(null);
  const bubble=useRef<HTMLDivElement>(null);
  const phase=useRef(0); // This preview is keyed by complex selection, not viewport.
  const [spoken,setSpoken]=useState(0);
  const [paused,setPaused]=useState(false);
  const [bubbleFocused,setBubbleFocused]=useState(false);
  const lines=aptPinDialogue(facts);
  if (lines.length===1 && stops?.length) lines.push('단지 안을 같이 둘러볼까?');
  const {x,y,width,height}=anchor;
  useLayoutEffect(()=>{
    const node=root.current, speech=bubble.current;
    if(!node || !speech)return;
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0, previous=0;
    const checkedPath=stops && stops.length>1 ? stops : undefined;
    const display=hidden ? {point:{x,y},hidden:true} : aptMascotDisplay({x,y},checkedPath,screenBoundary,width,height);
    if(display.hidden){
      node.dataset.offscreen='true';
      node.dataset.walking='false';
      return;
    }
    const path=display.path;
    const distances=path===checkedPath ? segmentLengths : undefined;
    const length=path ? aptMascotPathLength(path) : 0;
    const paint=(point:MascotPoint)=>{
      const half=Math.min(126,Math.max(0,width/2-8));
      const dx=Math.max(half+8,Math.min(width-half-8,point.x))-point.x;
      node.style.transform=`translate3d(${point.x}px,${point.y}px,0)`;
      const offscreen=String(point.x<0||point.y<0||point.x>width||point.y>height);
      const below=String(point.y<82);
      if(node.dataset.offscreen!==offscreen)node.dataset.offscreen=offscreen;
      if(node.dataset.below!==below)node.dataset.below=below;
      speech.style.left=`${dx}px`;
      speech.style.setProperty('--apt-pin-tail',`clamp(14px, calc(50% - ${dx}px), calc(100% - 14px))`);
    };
    const anchorPoint=display.point;
    const tick=(now:number)=>{
      if(previous) phase.current=aptMascotAdvance(phase.current,Math.min(now-previous,64),length);
      previous=now;
      paint(aptMascotPhasePosition(path!,phase.current,distances));
      frame=window.requestAnimationFrame(tick);
    };
    const update=()=>{
      window.cancelAnimationFrame(frame);
      previous=0;
      const onPath=!!path && length>0;
      const walking=onPath&&!hidden&&(!stationary||!!screenBoundary)&&!preference.matches&&!bubbleFocused;
      node.dataset.walking=String(walking);
      paint(onPath&&(!preference.matches||phase.current>0)
        ? aptMascotPhasePosition(path!,phase.current,distances) : anchorPoint);
      if(walking)frame=window.requestAnimationFrame(tick);
    };
    update();
    preference.addEventListener('change',update);
    return ()=>{window.cancelAnimationFrame(frame);preference.removeEventListener('change',update);};
  },[stops,segmentLengths,x,y,width,height,stationary,hidden,screenBoundary,bubbleFocused]);
  const lineCount=lines.length;
  useEffect(()=>{
    if(paused || lineCount<2)return;
    const clock=window.setInterval(()=>setSpoken(s=>(s+1)%lineCount),DIALOGUE_INTERVAL_MS);
    return ()=>window.clearInterval(clock);
  },[paused,lineCount]);
  const line=lines[spoken % lines.length];
  return <div ref={root} className="apt-pin-preview" style={hidden ? {visibility:'hidden'} : undefined} aria-hidden={hidden || undefined} aria-label="두숨이 단지 안내" onFocus={event=>setBubbleFocused(event.target.matches(':focus-visible'))} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setBubbleFocused(false);}}>
    <img aria-hidden="true" alt="" className="apt-pin-mascot" width="42" height="40"
      src="/assets/dsoom-lime-mascot-v1.webp" draggable={false}/>
    <div ref={bubble} className="apt-pin-bubble">
      {lineCount>1 ? <button type="button" className="apt-pin-bubble-copy min-w-0 break-keep [overflow-wrap:anywhere] text-xs font-semibold"
        aria-pressed={paused} title={paused?'말풍선 자동 전환 재생':'말풍선 자동 전환 일시정지'} onClick={()=>setPaused(p=>!p)}>
        {line}<span className="sr-only"> (말풍선 자동 전환 일시정지)</span>
      </button> : <p className="apt-pin-bubble-copy min-w-0 break-keep [overflow-wrap:anywhere] text-xs font-semibold">{line}</p>}
    </div>
  </div>;
}
