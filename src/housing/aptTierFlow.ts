export type FlowPeriod = {label:string;start:string;end:string;months:number;anchorMissing?:boolean;observedSales?:number;coverage?:string;tradeMethodUnknown?:boolean};
export type FlowRightKind = '분양권' | '입주권';
export type FlowPoint = [relativeIndex:number,sales:number];
export type FlowArea = {district:string;region?:'서울'|'경기'|'인천';total:number;sample:[id:string,name:string,homes:number][];points:(FlowPoint|null)[];periodSamples?:([id:string,name:string,homes:number][]|null)[];fallbackPeriods?:number[];rightPeriods?:Partial<Record<number,FlowRightKind>>;coordinates?:[lat:number,lng:number]};
export type TierFlow = {version:5;periods:FlowPeriod[];anchor:string;areas:Record<string,FlowArea>;sources:{seoul:string;molit:string;historicalSeoul?:string}};
export const tierFlowAsset = '/apt-tier-flow-observed-v5.json';

type PackedFlow = Omit<TierFlow,'areas'> & {
  representatives: FlowArea['sample'];
  areas: Record<string,Omit<FlowArea,'sample'|'periodSamples'> & {sampleIndices:(number[]|null)[]}>;
};
export function unpackTierFlow(raw:PackedFlow):TierFlow {
  if (raw.version!==5 || !raw.areas?.[raw.anchor] || raw.periods.length<2 ||
      !Array.isArray(raw.representatives)) throw Error('APT_TIER_FLOW_INVALID');
  const areas=Object.fromEntries(Object.entries(raw.areas).map(([name,area])=>{
    const {sampleIndices,...rest}=area;
    if (rest.points.length!==sampleIndices.length || (rest.points.length && rest.points.length!==raw.periods.length)) throw Error('APT_TIER_FLOW_INDEX_MISMATCH');
    const periodSamples=sampleIndices.map(row=>row?.map(id=>{
      const entry=raw.representatives[id];
      if (!entry) throw Error('APT_TIER_FLOW_SAMPLE_MISSING');
      return entry;
    }) ?? null);
    return [name,{...rest,sample:periodSamples.at(-1) ?? [],periodSamples}];
  }));
  return {version:5,areas,anchor:raw.anchor,periods:raw.periods,sources:raw.sources};
}

export function fullWindowStart(data:TierFlow) {
  return Math.max(0,data.periods.findIndex(period=>period.months===6));
}

export function flowPointAt(area:FlowArea|undefined,index:number) {
  const point=area?.points[index];
  return point && Number.isFinite(point[0]) && point[0]>0 ? point : null;
}

export function flowRelative(value:number|undefined, base:number|undefined) {
  return value!==undefined && base!==undefined && Number.isFinite(value) && Number.isFinite(base) && base>0 && value>0 ? value/base*100 : null;
}
export function flowChange(series:FlowArea, anchor:FlowArea|undefined, from:number, through:number) {
  const first = flowRelative(flowPointAt(series,from)?.[0],flowPointAt(anchor,from)?.[0]);
  const last = flowRelative(flowPointAt(series,through)?.[0],flowPointAt(anchor,through)?.[0]);
  return first!==null && last!==null ? last-first : null;
}

export function flowRanking(data:TierFlow,index:number) {
  const base = flowPointAt(data.areas[data.anchor],index)?.[0];
  const sorted = Object.entries(data.areas).flatMap(([name,area])=>{
    const point=flowPointAt(area,index);
    return point ? [{name,area,price:point[0],sales:point[1],relative:flowRelative(point[0],base)}] : [];
  }).sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name,'ko'));
  let rank = 1;
  return sorted.map((row,i)=>{
    if (i>0 && sorted[i-1].price!==row.price) rank=i+1;
    return {...row,rank};
  });
}

export const poreonRightsAsset = '/apt-flow-poreon-rights-20261210.json';
type FlowRightOverlay = {
  area:'둔촌';
  sample:FlowArea['sample'][number];
  periods: Record<string,{start:string;end:string;kind:FlowRightKind;point:FlowPoint}>;
};

/** Display verified same-window rights where the ordinary index has no value; don't change the anchor. */
export function withPoreonFlowRights(data:TierFlow,raw:FlowRightOverlay|null):TierFlow {
  const normal=data.areas['둔촌'];
  if (!raw || raw.area!=='둔촌' || raw.sample?.[0]!=='A10021122' ||
      !normal || !data.areas[data.anchor] || !raw.periods) return data;
  const points=[...normal.points];
  const periodSamples=[...(normal.periodSamples ?? [])];
  const rightPeriods:NonNullable<FlowArea['rightPeriods']>={};
  for (const [i,{label,start,end,anchorMissing}] of data.periods.entries()) {
    const row=raw.periods[label];
    if (!row || row.start!==start || row.end!==end || anchorMissing
      || !flowPointAt(data.areas[data.anchor],i) || flowPointAt(normal,i)
      || (row.kind!=='입주권' && row.kind!=='분양권') || !Number.isFinite(row.point?.[0])
      || row.point[0]<=0 || !Number.isSafeInteger(row.point[1]) || row.point[1]<1) continue;
    points[i]=row.point;
    rightPeriods[i]=row.kind;
    periodSamples[i]=[raw.sample];
  }
  if (!Object.keys(rightPeriods).length) return data;
  return {...data,areas:{...data.areas,'둔촌':{...normal,points,periodSamples,rightPeriods}}};
}
