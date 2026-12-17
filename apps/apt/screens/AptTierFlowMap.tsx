import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { type TierFlow } from '../../../src/housing/aptTierFlow';
import { flowMapLocations, flowMapMarker, flowIndexBands } from '../../../src/housing/aptTierFlowMapBands';

const attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const initialSize:[number,number]=[22,22];

export default function AptTierFlowMap({data,focus}:{
  data:TierFlow;focus:number;
}) {
  const host=useRef<HTMLDivElement>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const layer=useRef<L.LayerGroup|null>(null);
  const markerNodes=useRef(new Map<string,{marker:L.Marker;dot:HTMLSpanElement;tooltip:HTMLSpanElement}>());
  const locations=useMemo(()=>flowMapLocations(data),[data]);
  const period=data.periods[focus];
  const selectedData=selected ? flowMapMarker(data,selected,focus) : null;
  const selectedArea=selected ? data.areas[selected] : undefined;
  const selectedRight=selectedArea?.rightPeriods?.[focus];
  const rightName=selectedArea?.rightSample?.[1];
  const rightObservations=selectedArea?.rightObservations?.[focus];
  const rightDetails=(['입주권','분양권'] as const).flatMap(kind=>{
    const point=rightObservations?.[kind];
    return point ? [{kind,index:point[0].toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1})}] : [];
  });
  const showsRights=Boolean(data.areas['둔촌']?.rightPeriods?.[focus]);
  const fallbackName=selectedArea?.fallbackPeriods?.includes(focus)
    ? selectedArea.periodSamples?.[focus]?.[0]?.[1] : undefined;

  useEffect(()=>{
    if (!host.current || locations.length===0) return;
    const map=L.map(host.current,{scrollWheelZoom:true,boxZoom:true,dragging:true,touchZoom:true,zoomControl:false,minZoom:7,maxZoom:18});
    const markers=L.layerGroup().addTo(map);
    layer.current=markers;
    const records=markerNodes.current;
    const surface=host.current;
    let zoomDrag:{id:number;y:number;zoom:number;at:L.Point;captured:boolean} | null=null;
    const startZoom=(ev:PointerEvent)=>{
      if (ev.button!==2 || ev.pointerType==='touch' || (ev.target as HTMLElement).closest('.leaflet-control')) return;
      const {left,top}=surface.getBoundingClientRect();
      zoomDrag={id:ev.pointerId,y:ev.clientY,zoom:map.getZoom(),at:L.point(ev.clientX-left,ev.clientY-top),captured:false};
    };
    const dragZoom=(ev:PointerEvent)=>{
      if (!zoomDrag || ev.pointerId!==zoomDrag.id) return;
      const delta=zoomDrag.y-ev.clientY;
      if (!zoomDrag.captured && Math.abs(delta)>=8) {
        surface.setPointerCapture(ev.pointerId);
        zoomDrag.captured=true;
      }
      if (!zoomDrag.captured) return;
      ev.preventDefault();
      const zoom=Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), zoomDrag.zoom+Math.trunc(delta/50)));
      if(zoom!==map.getZoom()) map.setZoomAround(zoomDrag.at,zoom,{animate:false});
    };
    let suppressMenuUntil=0;
    const stopZoom=(ev:PointerEvent)=>{
      if(ev.pointerId!==zoomDrag?.id)return;
      if(zoomDrag.captured) suppressMenuUntil=performance.now()+350;
      zoomDrag=null;
    };
    const contextMenu=(ev:MouseEvent)=>{
      if(zoomDrag?.captured || performance.now()<suppressMenuUntil)ev.preventDefault();
    };
    surface.addEventListener('pointerdown',startZoom);
    surface.addEventListener('pointermove',dragZoom);
    window.addEventListener('pointerup',stopZoom);
    window.addEventListener('pointercancel',stopZoom);
    surface.addEventListener('contextmenu',contextMenu);
    // Attribution is visible in the map; no guessed living-area polygons are drawn.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution}).addTo(map);
    map.attributionControl.setPrefix(false);
    L.control.zoom({position:'topright',zoomInTitle:'지도 확대',zoomOutTitle:'지도 축소'}).addTo(map);
    map.fitBounds(L.latLngBounds(locations.map(p=>p.coordinates)),{padding:[25,25],maxZoom:12});
    for (const {name,coordinates} of locations) {
      const dot=document.createElement('span');
      dot.className='block rounded-full border-[1.5px] border-slate-800 shadow-sm';
      dot.setAttribute('aria-hidden','true');
      const tooltip=document.createElement('span');
      tooltip.textContent=name;
      const marker=L.marker(coordinates,{
        icon:L.divIcon({className:'apt-flow-map-marker',html:dot,iconSize:initialSize,iconAnchor:[11,11]}),
        keyboard:true,riseOnHover:true,
      });
      marker.bindTooltip(tooltip,{direction:'top',offset:[0,-11]});
      marker.on('click',()=>setSelected(prev=>prev===name?null:name));
      marker.on('add',()=>{
        const el=marker.getElement();
        if (!el) return;
        el.dataset.flowArea=name;
        el.style.display='grid';
        el.style.placeItems='center';
        el.addEventListener('keydown',event=>{
          if (event.key===' ') {event.preventDefault();marker.fire('click');}
        });
      });
      records.set(name,{marker,dot,tooltip});
    }
    const sizeDots=()=>{
      const size=Math.min(20,10+Math.max(0,map.getZoom()-9)*2);
      for (const {dot} of records.values()) {
        dot.style.width=size+'px';
        dot.style.height=size+'px';
      }
    };
    sizeDots();
    map.on('zoomend',sizeDots);
    const resize=typeof ResizeObserver!=='undefined' ? new ResizeObserver(()=>map.invalidateSize({pan:false,debounceMoveend:true})) : null;
    resize?.observe(host.current);
    return ()=>{
      surface.removeEventListener('pointerdown',startZoom);
      surface.removeEventListener('pointermove',dragZoom);
      window.removeEventListener('pointerup',stopZoom);
      window.removeEventListener('pointercancel',stopZoom);
      surface.removeEventListener('contextmenu',contextMenu);
      resize?.disconnect();
      layer.current=null;
      records.clear();
      map.remove();
    };
  },[locations]);

  useEffect(()=>{
    const markers=layer.current;
    if (!markers) return;
    for (const [name,{marker,dot,tooltip}] of markerNodes.current) {
      const {band,label}=flowMapMarker(data,name,focus);
      if (band.id==='missing') {
        if (markers.hasLayer(marker)) markers.removeLayer(marker);
        continue;
      }
      if (!markers.hasLayer(marker)) markers.addLayer(marker);
      const right=data.areas[name]?.rightPeriods?.[focus];
      const accessibleLabel=right ? `${label} · ${right} 기준` : label;
      const isSelected=selected===name;
      dot.style.backgroundColor=band.color;
      dot.style.outline=isSelected?'3px solid #0f172a':'';
      dot.style.outlineOffset=isSelected?'2px':'';
      dot.style.borderStyle=right ? 'dashed' : 'solid';
      tooltip.textContent=accessibleLabel;
      marker.setZIndexOffset(isSelected?2_000:0);
      const el=marker.getElement();
      if (el) {
        el.dataset.indexBand=band.id;
        el.setAttribute('aria-label',accessibleLabel);
        if (right) el.dataset.rightKind=right; else delete el.dataset.rightKind;
        el.setAttribute('aria-pressed',String(isSelected));
      }
    }
    if (selectedData?.band.id==='missing') setSelected(null);
  },[data,focus,selected,selectedData?.band.id]);

  return <section aria-labelledby="flow-index-map" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 sm:px-5 sm:py-3">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 id="flow-index-map" className="text-sm font-bold">상대지수 지도</h2>
      <p className="text-[11px] font-medium text-slate-600">
        {period.coverage==='서울'?'서울 자료만':period.coverage}
        {period.months<6&&<span className="ms-1.5">{period.months}개월 참고</span>}
        {period.tradeMethodUnknown&&<span className="ms-1.5">거래유형 미공개 포함</span>}
        {period.verifiedAsOf&&<span className="ms-1.5">일반 매매 원본 조회 {period.verifiedFrom!==period.verifiedAsOf&&period.verifiedFrom ? period.verifiedFrom+'~' : ''}{period.verifiedAsOf} · 정정 가능</span>}
      </p>
    </div>
    {locations.length>0 ? <div ref={host} role="region" aria-label="생활권 실거래 상대지수 지도" className="isolate h-[clamp(16rem,calc(100dvh-17rem),52rem)] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"/> :
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">지도로 표시할 생활권 좌표가 아직 없습니다.</p>}
    <div aria-label="상대지수 범례" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] leading-tight text-slate-700">
      <span className="font-bold">{data.anchor}=100</span>
      {flowIndexBands.map(b=><span key={b.id} className="inline-flex items-center gap-1 whitespace-nowrap">
        <span aria-hidden="true" className="size-3 rounded-full border border-slate-700" style={{backgroundColor:b.color}}/>{b.label}</span>)}
      {showsRights&&<span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-full border border-dashed border-slate-700"/>권리 거래</span>}
      <a className="whitespace-nowrap underline underline-offset-2" href={data.sources.molit}>국토부 실거래</a>
    </div>
    {selected && selectedData && selectedData.band.id!=='missing'&&<div className="flex flex-wrap items-center gap-x-2 rounded-lg bg-slate-50 px-3 py-2 text-sm" aria-live="polite">
      <strong>{selected}</strong><span className="tabular-nums text-slate-700">{selectedData.indexText}</span>
      {selectedRight&&<span className="text-xs text-slate-600">{selectedRight} 기준</span>}
      {rightDetails.length>0&&<span className="basis-full text-xs text-slate-600">
        {rightName} 권리 거래 참고: {rightDetails.map(({kind,index})=>`${kind} ${index}`).join(' · ')}
      </span>}
      {fallbackName&&<span className="text-xs text-slate-500">{fallbackName} · 최고 ㎡당 실거래 기준</span>}
    </div>}
  </section>;
}
