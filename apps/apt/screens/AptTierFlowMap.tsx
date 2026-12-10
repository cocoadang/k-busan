import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { type TierFlow } from '../../../src/housing/aptTierFlow';
import { flowMapLocations, flowMapMarker, flowIndexBands, missingFlowBand } from '../../../src/housing/aptTierFlowMapBands';

import { type historicalMapIndices, flowSurveyLabel, surveyBands, surveyBand } from '../../../src/housing/aptUnifiedFlow';

const attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const longMonth=(label:string)=>label.replace('-','년 ').replace(/ 0([1-9])$/,' $1')+'월';
const initialSize:[number,number]=[22,22];
const fmt=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,minimumFractionDigits:1});
type MapHistory=ReturnType<typeof historicalMapIndices>&{label:string};
type MarkerNode={marker:L.Marker;dot:HTMLSpanElement;tooltip:HTMLSpanElement};
const surveyCenters=[['서울','종로'],['경기','광교'],['인천','인천시청역']] as const;

export default function AptTierFlowMap({data,focus,historical,picks,onAdd}:{
  data:TierFlow;focus:number;historical:MapHistory|null;picks:string[];onAdd:(name:string)=>void;
}) {
  const host=useRef<HTMLDivElement>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [selectedRegion,setSelectedRegion]=useState<string|null>(null);
  const layers=useRef<{map:L.Map;market:L.LayerGroup;survey:L.LayerGroup}|null>(null);
  const markerNodes=useRef(new Map<string,MarkerNode>());
  const surveyNodes=useRef(new Map<string,MarkerNode>());
  const surveyLocations=useMemo(()=>surveyCenters.flatMap(([name,reference])=>{
    const coordinates=data.areas[reference]?.coordinates;
    return coordinates?[{name,coordinates}]:[];
  }),[data.areas]);
  const locations=useMemo(()=>flowMapLocations(data),[data]);
  const month=historical?.label??longMonth(data.periods[focus].label);
  const coverage=data.periods[focus].coverage;
  const months=data.periods[focus].months;
  const selectedData=!historical&&selected ? flowMapMarker(data,selected,focus) : null;
  const selectedSurvey=historical?.regions.find(row=>row.name===selectedRegion);

  useEffect(()=>{
    if (!host.current || locations.length===0) return;
    const map=L.map(host.current,{scrollWheelZoom:true,boxZoom:true,dragging:true,touchZoom:true,zoomControl:false,minZoom:7,maxZoom:18});
    const records=markerNodes.current;
    const regionalRecords=surveyNodes.current;
    const market=L.layerGroup(), survey=L.layerGroup();
    layers.current={map,market,survey};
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
    const addMarker=({name,coordinates}:{name:string;coordinates:[number,number]},regional:boolean)=>{
      const dot=document.createElement('span');
      dot.className=regional
        ? 'block whitespace-nowrap rounded-full border border-slate-700 bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-950 shadow-sm'
        : 'block rounded-full border-[1.5px] border-slate-800 bg-slate-400 shadow-sm';
      dot.setAttribute('aria-hidden','true');
      const tooltip=document.createElement('span');
      tooltip.textContent=name;
      const marker=L.marker(coordinates,{
        icon:L.divIcon({className:'apt-flow-map-marker',html:dot,iconSize:initialSize,iconAnchor:[11,11]}),
        keyboard:true,riseOnHover:true,
      });
      marker.bindTooltip(tooltip,{direction:'top',offset:[0,-11]});
      marker.on('click',()=>{
        const select=regional?setSelectedRegion:setSelected;
        select(prev=>prev===name?null:name);
      });
      marker.on('add',()=>{
        const el=marker.getElement();
        if(!el)return;
        if(regional)el.dataset.surveyArea=name;
        else el.dataset.flowArea=name;
        el.style.display='grid';
        el.style.placeItems='center';
        if(regional)el.style.justifyContent='center';
        el.setAttribute('aria-label',name);
        el.addEventListener('keydown',event=>{
          if (event.key===' ') {event.preventDefault();marker.fire('click');}
        });
      });
      if(!regional)market.addLayer(marker);
      (regional?regionalRecords:records).set(name,{marker,dot,tooltip});
    };
    for(const location of locations)addMarker(location,false);
    for(const location of surveyLocations)addMarker(location,true);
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
      records.clear();
      regionalRecords.clear();
      layers.current=null;
      map.remove();
    };
  },[locations,surveyLocations]);

  useEffect(()=>{
    const layer=layers.current;
    if(!layer)return;
    if(historical){
      layer.map.removeLayer(layer.market);
      if(!layer.map.hasLayer(layer.survey))layer.survey.addTo(layer.map);
      for(const [name,{marker,dot,tooltip}] of surveyNodes.current){
        const row=historical.regions.find(point=>point.name===name);
        if(!row){layer.survey.removeLayer(marker);continue;}
        const band=surveyBand(row.value), label=name+' 광역 시세 '+fmt.format(row.value);
        dot.textContent=name+' '+fmt.format(row.value);
        dot.style.backgroundColor=band.color;
        dot.style.outline=selectedRegion===name?'2px solid #0f172a':'';
        tooltip.textContent=label;
        if(!layer.survey.hasLayer(marker))layer.survey.addLayer(marker);
        const el=marker.getElement();
        el?.setAttribute('aria-label',label);
        el?.setAttribute('aria-pressed',String(selectedRegion===name));
        if(el)el.dataset.indexBand=band.id;
      }
      return;
    }
    layer.map.removeLayer(layer.survey);
    if(!layer.map.hasLayer(layer.market))layer.market.addTo(layer.map);
    for (const [name,{marker,dot,tooltip}] of markerNodes.current) {
      const {band,label}=flowMapMarker(data,name,focus);
      const isSelected=selected===name;
      dot.style.backgroundColor=band.color;
      dot.style.outline=isSelected?'3px solid #0f172a':'';
      dot.style.outlineOffset=isSelected?'2px':'';
      tooltip.textContent=label;
      marker.setZIndexOffset(isSelected?2_000:band.id==='missing'?-1_000:0);
      const el=marker.getElement();
      if (el) {
        el.dataset.indexBand=band.id;
        el.setAttribute('aria-label',label);
        el.setAttribute('aria-pressed',String(isSelected));
      }
    }
  },[data,focus,selected,historical,selectedRegion]);

  return <section aria-labelledby="flow-index-map" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 id="flow-index-map" className="text-sm font-bold">상대지수 지도</h3>
      <p className="rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-bold tabular-nums text-blue-900">{month}{historical&&<span className="ml-1.5 text-[10px] font-semibold">가격 조사</span>}{!historical&&coverage&&<span className="ml-1.5 text-[10px] font-semibold text-slate-500">{coverage==='서울'?'서울 자료만':coverage}</span>}{!historical&&months<6&&<span className="ml-1.5 text-[10px] font-semibold text-amber-800">{months}개월 참고</span>}{!historical&&data.periods[focus].tradeMethodUnknown&&<span className="ml-1.5 text-[10px] font-semibold text-slate-500">거래유형 미공개 포함</span>}</p>
    </div>
    {!historical&&data.periods[focus].anchorMissing&&<p className="text-xs text-slate-600">확인한 단지 거래 {new Intl.NumberFormat('ko-KR').format(data.periods[focus].observedSales ?? 0)}건 · {data.anchor} 기준 거래가 없어 상대지수는 표시하지 않습니다.</p>}
    <div className="relative isolate">
      <div ref={host} role="region" aria-label="가격 흐름 지도" className="h-[20rem] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-[26rem]"/>
      {historical?.nationwide&&<div data-national-index className="absolute left-2 top-2 z-[600] max-w-[70%] rounded-lg border border-slate-600/30 px-2 py-1 text-xs text-slate-950 shadow-sm" style={{backgroundColor:surveyBand(historical.nationwide.value).color}}>
        <div><strong>전국 주택</strong> <strong className="tabular-nums">{fmt.format(historical.nationwide.value)}</strong></div>
        <p className="text-[10px]">{flowSurveyLabel(historical.nationwide.survey,historical.nationwide.survey.baseline)}=100</p>
      </div>}
    </div>
    {historical&&<p className="text-xs leading-5 text-slate-600">{historical.regions.length?'광역 조사 지수 · 핀은 지역의 대표 위치이며 단지별 실거래나 경계를 뜻하지 않습니다.':'이 시점에 확보한 자료는 전국 주택 지수뿐이라 지역별 색은 표시하지 않습니다.'}</p>}
    {selectedSurvey&&<div className="rounded-lg bg-slate-50 px-2 py-1 text-xs" aria-live="polite">
      <strong>{selectedSurvey.name} {fmt.format(selectedSurvey.value)}</strong> · {flowSurveyLabel(selectedSurvey.survey,selectedSurvey.survey.baseline)}=100 · <a className="underline" href={selectedSurvey.survey.source}>{selectedSurvey.survey.provider}</a>
    </div>}
    {selected && selectedData&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm" aria-live="polite">
      <span className="flex flex-wrap items-center gap-x-2"><strong>{selected}</strong><span className="tabular-nums text-slate-700">{selectedData.indexText}</span></span>
      {!picks.includes(selected)&&picks.length<4&&data.areas[selected]?.points.some(point=>point && point[0]>0)&&
        <button type="button" onClick={()=>onAdd(selected)} className="font-semibold text-blue-800 underline underline-offset-2">{selected} 비교에 추가</button>}
    </div>}
    <div aria-label="상대지수 범례" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] leading-tight text-slate-700">
      <span className="font-bold">{historical?'조사 시작 시점=100':data.anchor+'=100'}</span>
      {(historical?surveyBands:[...flowIndexBands,missingFlowBand]).map(b=><span key={b.id} className="inline-flex items-center gap-1 whitespace-nowrap">
        <span aria-hidden="true" className="size-3 rounded-full border border-slate-700" style={{backgroundColor:b.color}}/>{b.label}</span>)}
    </div>
    <p className="text-xs text-slate-500"><span className="hidden sm:inline">드래그로 이동 · 오른쪽 버튼을 위아래로 끌거나 휠로 확대·축소</span><span className="sm:hidden">드래그로 이동 · 두 손가락으로 확대·축소</span></p>
  </section>;
}
