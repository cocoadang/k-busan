import { flowPointAt, type TierFlow } from './aptTierFlow';

const fmt=new Intl.NumberFormat('ko-KR');
export const missingFlowBand={id:'missing',color:'#94a3b8',label:'자료 없음'} as const;
// Fixed bands in 만원/㎡, never quantiles of the selected month or map bounds.
export const flowPriceBands=[
  {id:'below1000',max:1000,color:'#bfdbfe',label:'1,000 미만'},
  {id:'1000',max:2000,color:'#60a5fa',label:'1,000–1,999'},
  {id:'2000',max:3000,color:'#2563eb',label:'2,000–2,999'},
  {id:'3000',max:4000,color:'#6d28d9',label:'3,000–3,999'},
  {id:'4000',max:5000,color:'#be185d',label:'4,000–4,999'},
  {id:'5000',max:Infinity,color:'#991b1b',label:'5,000 이상'},
] as const;

export function flowPriceBand(price?:number|null) {
  if (price==null || !Number.isFinite(price) || price<=0) return missingFlowBand;
  return flowPriceBands.find(band=>price<band.max) ?? missingFlowBand;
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
  const price=point?.[0] ?? null;
  const band=flowPriceBand(price);
  const priceText=price===null ? '자료 없음' : fmt.format(price)+'만원/㎡';
  return {band,price,priceText,label:`${name} · ${priceText}`};
}
