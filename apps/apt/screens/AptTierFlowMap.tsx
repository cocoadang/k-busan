import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { type TierFlow } from '../../../src/housing/aptTierFlow';
import { flowMapLocations, flowMapMarker, flowIndexBands } from '../../../src/housing/aptTierFlowMapBands';
import { aptMarketMapCenter, aptMarketMapKakaoLevel } from '../../../src/housing/aptMarketMapStyle';
import { loadAptKakaoMaps } from './AptKakaoMap';

type Maps = NonNullable<Awaited<ReturnType<typeof loadAptKakaoMaps>>>;
type MapView = InstanceType<Maps['Map']>;
type Overlay = InstanceType<Maps['CustomOverlay']>;
type FlowMarker = {overlay:Overlay;button:HTMLButtonElement;dot:HTMLSpanElement;visible:boolean};
const closest = 1;
const farthest = 12;
const clampLevel = (level:number) => Math.max(closest,Math.min(farthest,level));
const zoomButtonClass = 'grid size-10 place-items-center bg-white text-slate-800 hover:bg-slate-100 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-blue-700 sm:size-9';

function bindRightDragZoom(element:HTMLElement,map:MapView,sdk:Maps) {
  let drag:{id:number;y:number;level:number;anchor:InstanceType<Maps['LatLng']>;captured:boolean}|null=null;
  let suppressMenuUntil=0;
  const start=(event:PointerEvent)=>{
    if (event.button!==2 || event.pointerType==='touch') return;
    const {left,top}=element.getBoundingClientRect();
    const anchor=map.getProjection().coordsFromContainerPoint(new sdk.Point(event.clientX-left,event.clientY-top));
    drag={id:event.pointerId,y:event.clientY,level:map.getLevel(),anchor,captured:false};
  };
  const move=(event:PointerEvent)=>{
    if (!drag || event.pointerId!==drag.id) return;
    const delta=drag.y-event.clientY;
    if (!drag.captured && Math.abs(delta)>=8) {
      element.setPointerCapture(event.pointerId);
      drag.captured=true;
    }
    if (!drag.captured) return;
    event.preventDefault();
    const level=clampLevel(drag.level-Math.trunc(delta/50));
    if (level!==map.getLevel()) map.setLevel(level,{anchor:drag.anchor});
  };
  const end=(event:PointerEvent)=>{
    if (event.pointerId!==drag?.id) return;
    if (drag.captured) suppressMenuUntil=performance.now()+350;
    drag=null;
  };
  const contextMenu=(event:MouseEvent)=>{
    if (drag?.captured || performance.now()<suppressMenuUntil) event.preventDefault();
  };
  element.addEventListener('pointerdown',start);
  element.addEventListener('pointermove',move);
  element.addEventListener('contextmenu',contextMenu);
  window.addEventListener('pointerup',end);
  window.addEventListener('pointercancel',end);
  return ()=>{
    element.removeEventListener('pointerdown',start);
    element.removeEventListener('pointermove',move);
    element.removeEventListener('contextmenu',contextMenu);
    window.removeEventListener('pointerup',end);
    window.removeEventListener('pointercancel',end);
  };
}

export default function AptTierFlowMap({data,focus}:{data:TierFlow;focus:number}) {
  const host=useRef<HTMLDivElement>(null);
  const activeMap=useRef<MapView|null>(null);
  const markerNodes=useRef(new Map<string,FlowMarker>());
  const [selected,setSelected]=useState<string|null>(null);
  const [sdk,setSdk]=useState<Maps|null>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'failed'>('loading');
  const locations=useMemo(()=>flowMapLocations(data),[data]);
  const selectedData=selected ? flowMapMarker(data,selected,focus) : null;
  const selectedArea=selected ? data.areas[selected] : undefined;
  const selectedSamples=selectedArea?.periodSamples?.[focus] ?? [];
  const olderSale=selectedArea?.olderSalePeriods?.[focus];
  const selectedRight=selectedArea?.rightPeriods?.[focus];
  const rightName=selectedArea?.rightSample?.[1];
  const rightObservations=selectedArea?.rightObservations?.[focus];
  const rightDetails=(['입주권','분양권'] as const).flatMap(kind=>{
    const point=rightObservations?.[kind];
    return point ? [{kind,index:point[0].toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1})}] : [];
  });
  const showsRights=Boolean(data.areas['둔촌']?.rightPeriods?.[focus]);
  const showsOlderSales=Object.values(data.areas).some(area=>area.olderSalePeriods?.[focus]);

  useEffect(()=>{
    let live=true;
    void loadAptKakaoMaps().then(maps=>{
      if (!live) return;
      if (maps) setSdk(maps);
      else setStatus('failed');
    });
    return ()=>{live=false;};
  },[]);

  useEffect(()=>{
    const element=host.current;
    if (!element || !sdk || !locations.length) return;
    const records=markerNodes.current;
    let observer:ResizeObserver|undefined;
    let removeMapListeners=()=>{};
    let removeRightDrag=()=>{};
    try {
      const map=new sdk.Map(element,{center:new sdk.LatLng(...aptMarketMapCenter),level:aptMarketMapKakaoLevel});
      activeMap.current=map;
      map.setMinLevel(closest);
      map.setMaxLevel(farthest);
      for (const {name,coordinates} of locations) {
        const position=new sdk.LatLng(...coordinates);
        const button=document.createElement('button');
        button.type='button';
        button.className='apt-flow-map-marker grid size-6 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950';
        button.dataset.flowArea=name;
        button.addEventListener('click',()=>setSelected(prev=>prev===name ? null : name));
        const dot=document.createElement('span');
        dot.className='pointer-events-none block rounded-full border-[1.5px] border-slate-800 shadow-sm';
        dot.setAttribute('aria-hidden','true');
        button.append(dot);
        const overlay=new sdk.CustomOverlay({position,content:button,clickable:true,zIndex:30,xAnchor:0.5,yAnchor:0.5});
        records.set(name,{overlay,button,dot,visible:false});
      }
      const sizeDots=()=>{
        const size=Math.min(20,10+Math.max(0,10-map.getLevel())*2);
        for (const {dot} of records.values()) {
          dot.style.width=`${size}px`;
          dot.style.height=`${size}px`;
        }
      };
      sizeDots();
      let width=element.clientWidth;
      let height=element.clientHeight;
      let lastCenter=map.getCenter();
      const rememberCenter=()=>{
        if (width===element.clientWidth && height===element.clientHeight) lastCenter=map.getCenter();
      };
      sdk.event.addListener(map,'zoom_changed',sizeDots);
      sdk.event.addListener(map,'bounds_changed',rememberCenter);
      removeMapListeners=()=>{
        sdk.event.removeListener(map,'zoom_changed',sizeDots);
        sdk.event.removeListener(map,'bounds_changed',rememberCenter);
      };
      removeRightDrag=bindRightDragZoom(element,map,sdk);
      if (typeof ResizeObserver!=='undefined') {
        observer=new ResizeObserver(()=>{
          const nextWidth=element.clientWidth;
          const nextHeight=element.clientHeight;
          if (width===nextWidth && height===nextHeight) return;
          // Kakao can already report a shifted center once the element resizes.
          const center=lastCenter;
          map.relayout();
          const after=map.getCenter();
          if (Math.abs(center.getLat()-after.getLat())>1e-9 || Math.abs(center.getLng()-after.getLng())>1e-9) map.setCenter(center);
          width=nextWidth;
          height=nextHeight;
          lastCenter=map.getCenter();
        });
        observer.observe(element);
      }
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
    return ()=>{
      observer?.disconnect();
      removeMapListeners();
      removeRightDrag();
      for (const {overlay} of records.values()) overlay.setMap(null);
      records.clear();
      activeMap.current=null;
      element.replaceChildren();
    };
  },[locations,sdk]);

  useEffect(()=>{
    const map=activeMap.current;
    if (!map || status!=='ready') return;
    for (const [name,item] of markerNodes.current) {
      const {band,color,label}=flowMapMarker(data,name,focus);
      const visible=band.id!=='missing';
      if (visible!==item.visible) {
        item.overlay.setMap(visible ? map : null);
        item.visible=visible;
      }
      if (!visible) continue;
      const {button,dot,overlay}=item;
      const area=data.areas[name];
      const right=area?.rightPeriods?.[focus];
      const older=area?.olderSalePeriods?.[focus];
      const accessibleLabel=right ? `${label} · ${right} 기준` : older ? `${label} · 과거 실거래` : label;
      const isSelected=selected===name;
      dot.style.backgroundColor=color;
      dot.style.outline=isSelected?'3px solid #0f172a':'';
      dot.style.outlineOffset=isSelected?'2px':'';
      dot.style.borderStyle=right ? 'dashed' : older ? 'dotted' : 'solid';
      button.title=accessibleLabel;
      button.dataset.indexBand=band.id;
      button.setAttribute('aria-label',accessibleLabel);
      button.setAttribute('aria-pressed',String(isSelected));
      if (right) button.dataset.rightKind=right; else delete button.dataset.rightKind;
      overlay.setZIndex(isSelected ? 40 : 30);
    }
    if (selectedData?.band.id==='missing') setSelected(null);
  },[data,focus,selected,selectedData?.band.id,status]);

  function zoomBy(delta:number) {
    const map=activeMap.current;
    if (map) map.setLevel(clampLevel(map.getLevel()+delta));
  }

  return <section aria-label="생활권 실거래 흐름" className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" onKeyDown={event=>{if(event.key==='Escape')setSelected(null);}}>
    {locations.length>0 ? <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-slate-100">
      {status==='failed' ? <p role="alert" className="p-4 text-sm text-slate-700">카카오 지도를 불러오지 못했습니다.</p> :
        <div ref={host} role="region" aria-label="생활권 실거래 상대지수 지도" aria-busy={status==='loading'} data-map-provider="kakao" className="absolute inset-0"/>}
      {status==='ready'&&<div role="group" aria-label="지도 확대·축소" className="absolute end-2 top-2 z-10 grid overflow-hidden rounded-md border border-slate-300 shadow-sm">
        <button type="button" aria-label="지도 확대" title="지도 확대" className={zoomButtonClass+' border-b border-slate-200'} onClick={()=>zoomBy(-1)}><Plus aria-hidden="true" className="size-4"/></button>
        <button type="button" aria-label="지도 축소" title="지도 축소" className={zoomButtonClass} onClick={()=>zoomBy(1)}><Minus aria-hidden="true" className="size-4"/></button>
      </div>}
      {status==='ready'&&<div role="group" aria-label="상대지수 범례" className="pointer-events-none absolute start-2 top-2 z-10 flex w-max max-w-[calc(100%-4rem)] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] leading-tight text-slate-700 shadow-sm">
        {flowIndexBands.map(b=><span key={b.id} className="inline-flex items-center gap-1 whitespace-nowrap">
          <span aria-hidden="true" className="size-2.5 rounded-full border border-slate-700" style={{backgroundColor:b.color}}/>{b.label}</span>)}
        {showsRights&&<span className="inline-flex items-center gap-1 whitespace-nowrap"><span aria-hidden="true" className="size-2.5 rounded-full border border-dashed border-slate-700"/>권리 거래</span>}
        {showsOlderSales&&<span className="inline-flex items-center gap-1 whitespace-nowrap"><span aria-hidden="true" className="size-2.5 rounded-full border border-dotted border-slate-700"/>과거 실거래</span>}
      </div>}
    </div> : <p className="p-4 text-sm text-slate-600">지도로 표시할 생활권 좌표가 아직 없습니다.</p>}
    {selected && selectedData && selectedData.band.id!=='missing'&&<aside aria-label={selected+' 실거래 상세'} aria-live="polite" className="z-20 flex max-h-[min(42dvh,20rem)] min-h-0 shrink-0 flex-col overflow-hidden rounded-t-xl border-t border-slate-200 bg-white shadow-md lg:absolute lg:bottom-4 lg:start-4 lg:w-[min(22rem,calc(100%-2rem))] lg:rounded-xl lg:border">
      <div className="flex items-center justify-between gap-x-2 px-3 pt-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-sm">{selected}</strong><span className="text-sm tabular-nums text-slate-700">{selectedData.indexText}</span>
        </div>
        <button type="button" aria-label="흐름 상세 닫기" onClick={()=>setSelected(null)} className="grid size-10 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"><X aria-hidden="true" className="size-5"/></button>
      </div>
      <div className="min-h-0 space-y-1.5 overflow-y-auto overscroll-contain px-3 pb-3" tabIndex={0}>
        {selectedRight&&<p className="text-xs text-slate-600">{selectedRight} 기준</p>}
        {olderSale&&<p className="text-xs text-slate-600">과거 실거래 · 최근 계약일 {olderSale.saleDate}</p>}
        {selectedSamples.length>0&&<div>
          <h3 className="text-xs font-semibold text-slate-700">대표 단지 {selectedSamples.length}곳</h3>
          <ol aria-label="선택 시점 대표 단지" className="mt-1 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-1">
            {selectedSamples.map(([id,name,homes])=><li key={id} className="min-w-0">
              <span className="font-semibold text-slate-900">{name}</span>
              {homes>0&&<span className="ms-1.5 whitespace-nowrap tabular-nums text-slate-600">{homes.toLocaleString('ko-KR')}세대</span>}
            </li>)}
          </ol>
        </div>}
        {rightDetails.length>0&&<p className="text-xs text-slate-600">
          {rightName} 권리 거래 참고 · {rightDetails.map(({kind,index})=>`${kind} ${index}`).join(' · ')}
        </p>}
      </div>
    </aside>}
  </section>;
}
