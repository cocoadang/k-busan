import { flowChange, flowPointAt, flowRelative, type TierFlow } from './aptTierFlow';
import { aptMarketMapColor } from './aptMarketMapStyle';

const fmt=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,minimumFractionDigits:1});
export const missingFlowBand={id:'missing',color:'#94a3b8',label:'자료 없음'} as const;
// Fixed relative index bands; neither period nor map bounds reclassify them.
export const flowIndexBands=[
  {id:'below20',max:20,color:aptMarketMapColor(.1).fill,label:'20 미만'},
  {id:'20',max:40,color:aptMarketMapColor(.3).fill,label:'20~40 미만'},
  {id:'40',max:60,color:aptMarketMapColor(.5).fill,label:'40~60 미만'},
  {id:'60',max:80,color:aptMarketMapColor(.7).fill,label:'60~80 미만'},
  {id:'80',max:100,color:aptMarketMapColor(.9).fill,label:'80~100 미만'},
  {id:'100',max:Infinity,color:aptMarketMapColor(1).fill,label:'100 이상'},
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
  const color=band.id==='missing' || index===null ? missingFlowBand.color : aptMarketMapColor(index/100).fill;
  return {band,color,index,indexText,label:`${name} · ${indexText}`};
}

// Red/blue refers to the change in the relative index, not the sale price.
export const flowChangeBands=[
  {id:'fall-10',color:'#1d4ed8',label:'−10p 이하'},
  {id:'fall',color:'#60a5fa',label:'하락'},
  {id:'flat',color:'#f8fafc',label:'변화 없음'},
  {id:'rise',color:'#f87171',label:'상승'},
  {id:'rise-10',color:'#b91c1c',label:'+10p 이상'},
] as const;

export function formatFlowChange(change:number) {
  const rounded=Math.round((Math.abs(change)+Number.EPSILON)*10)/10;
  return (rounded===0?'':change<0?'−':'+')+fmt.format(rounded)+'p';
}

export function flowComparison(data:TierFlow,name:string,from:number,to:number) {
  const area=data.areas[name];
  if (!area || from<0 || from>=to || data.periods[from]?.months!==6 || data.periods[to]?.months!==6) return null;
  return flowChange(area,data.areas[data.anchor],from,to);
}

export function flowChangeBand(change:number|null) {
  if (change===null || !Number.isFinite(change)) return missingFlowBand;
  return flowChangeBands[change<=-9.95?0:change<=-.05?1:change<.05?2:change<9.95?3:4];
}

export function flowChangeMarker(data:TierFlow,name:string,from:number,to:number) {
  const change=flowComparison(data,name,from,to);
  const band=flowChangeBand(change);
  const indexText=change===null ? '비교 자료 없음' : formatFlowChange(change);
  return {band,indexText,label:`${name} · ${indexText}`};
}
