export type FlowPeriod = {label:string;start:string;end:string};
export type FlowArea = {district:string;total:number;sample:[id:string,name:string,homes:number][];points:[won10kPerM2:number,sales:number][]};
export type TierFlow = {version:1;periods:FlowPeriod[];anchor:string;areas:Record<string,FlowArea>;sources:{seoul:string;molit:string}};
export const tierFlowAsset = '/apt-tier-flow-v1.json';

export function flowRelative(value:number, base:number) {
  return base>0 && value>0 ? value/base*100 : null;
}
export function flowChange(series:FlowArea, anchor:FlowArea, from:number, through:number) {
  const first = flowRelative(series.points[from]?.[0],anchor.points[from]?.[0]);
  const last = flowRelative(series.points[through]?.[0],anchor.points[through]?.[0]);
  return first!==null && last!==null ? last-first : null;
}

export function flowRanking(data:TierFlow,index:number) {
  const base = data.areas[data.anchor]?.points[index]?.[0];
  const sorted = Object.entries(data.areas).flatMap(([name,area])=>{
    const point=area.points[index];
    if (!point || !base) return [];
    const relative=flowRelative(point[0],base);
    return relative===null ? [] : [{name,area,price:point[0],sales:point[1],relative}];
  }).sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name,'ko'));
  let rank = 1;
  return sorted.map((row,i)=>{
    if (i>0 && sorted[i-1].price!==row.price) rank=i+1;
    return {...row,rank};
  });
}
