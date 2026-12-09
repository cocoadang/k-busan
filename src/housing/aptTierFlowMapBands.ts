import { flowPointAt, flowRelative, type TierFlow } from './aptTierFlow';

const fmt=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,minimumFractionDigits:1});
export const missingFlowBand={id:'missing',color:'#94a3b8',label:'자료 없음'} as const;
// Fixed relative index bands; neither period nor map bounds reclassify them.
export const flowIndexBands=[
  {id:'below20',max:20,color:'#bfdbfe',label:'20 미만'},
  {id:'20',max:40,color:'#60a5fa',label:'20~40 미만'},
  {id:'40',max:60,color:'#2563eb',label:'40~60 미만'},
  {id:'60',max:80,color:'#6d28d9',label:'60~80 미만'},
  {id:'80',max:100,color:'#be185d',label:'80~100 미만'},
  {id:'100',max:Infinity,color:'#991b1b',label:'100 이상'},
] as const;

export function flowIndexBand(index?:number|null) {
  if (index==null || !Number.isFinite(index) || index<=0) return missingFlowBand;
  return flowIndexBands.find(band=>index<band.max) ?? missingFlowBand;
}

export function flowMapLocations(data:TierFlow) {
  return Object.entries(data.areas).flatMap(([name,{coordinates}])=>{
    if (!coordinates || coordinates.length!==2) return [];
    const [lat,lng]=coordinates;
    return Number.isFinite(lat) && Number.isFinite(lng) && lat>=36.5 && lat<=38.5 && lng>=125.5 && lng<=128.5
      ? [{name,coordinates}] : [];
  });
}

export function flowMapMarker(data:TierFlow,name:string,period:number) {
  const point=flowPointAt(data.areas[name],period);
  const anchor=flowPointAt(data.areas[data.anchor],period);
  const index=flowRelative(point?.[0],anchor?.[0]);
  const band=flowIndexBand(index);
  const indexText=index===null ? '자료 없음' : fmt.format(index);
  return {band,index,indexText,label:`${name} · ${indexText}`};
}
