export type FlowPeriod = {label:string;start:string;end:string;months:number;anchorMissing?:boolean;observedSales?:number;coverage?:string;tradeMethodUnknown?:boolean;verifiedAsOf?:string;verifiedFrom?:string};
export type FlowRightKind = '분양권' | '입주권';
export type FlowPoint = [relativeIndex:number,sales:number];
export type FlowOlderSale = {saleDate:string; since?:string};
export type FlowArea = {district:string;region?:'서울'|'경기'|'인천';total:number;sample:[id:string,name:string,homes:number][];points:(FlowPoint|null)[];periodSamples?:([id:string,name:string,homes:number][]|null)[];fallbackPeriods?:number[];olderSalePeriods?:Partial<Record<number,FlowOlderSale>>;rightPeriods?:Partial<Record<number,FlowRightKind>>;rightObservations?:Partial<Record<number,Partial<Record<FlowRightKind,FlowPoint>>>>;rightSample?:FlowArea['sample'][number];coordinates?:[lat:number,lng:number]};
export type TierFlow = {version:5;periods:FlowPeriod[];anchor:string;revision?:string;areas:Record<string,FlowArea>;sources:{seoul:string;molit:string;historicalSeoul?:string}};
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
  return {version:5,areas,anchor:raw.anchor,periods:raw.periods,sources:raw.sources,revision:raw.revision};
}

export const tierFlowHistoricalReviewAsset = '/apt-tier-flow-reviewed-history-20261221.json';
type HistoricalWindow = {
  area:string; label:string; start:string; end:string; anchorSales:number;
  point:FlowPoint; sample:FlowArea['sample'];
  olderSaleDate?:string; olderSalesSince?:string;
};
type FlowHistoryReview = {version:1; baseSha256:string; windows:HistoricalWindow[]};

function isContractDate(value:unknown):value is string {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function applyTierFlowHistoricalReview(data:TierFlow, windows:unknown[]):TierFlow {
  const periods = new Map(data.periods.map(({label}, index) => [label, index]));
  const added = new Map<string, FlowArea>();
  for (const fullWindow of windows) {
    if (!fullWindow || typeof fullWindow!=='object') continue;
    const {area:name,label,start,end,anchorSales,point,sample,olderSaleDate,olderSalesSince} = fullWindow as HistoricalWindow;
    const index = periods.get(label);
    if (index===undefined || name===data.anchor) continue;
    const period = data.periods[index];
    const area = added.get(name) ?? (Object.hasOwn(data.areas,name) ? data.areas[name] : undefined);
    const anchor = flowPointAt(data.areas[data.anchor],index);
    if (!area || flowPointAt(area,index) || period.anchorMissing || !anchor || anchor[1]!==anchorSales ||
        period.start!==start || period.end!==end) continue;
    if (!Array.isArray(point) || point.length!==2 || !Number.isFinite(point[0]) || point[0]<=0 ||
        !Number.isSafeInteger(point[1]) || !Array.isArray(sample) || sample.length<1 ||
        sample.length>5 || point[1]<sample.length || !sample.every(row=>Array.isArray(row) &&
        row.length===3 && typeof row[0]==='string' && row[0] && typeof row[1]==='string' &&
        row[1] && Number.isSafeInteger(row[2]) && row[2]>=400)) continue;
    if (olderSaleDate!==undefined || olderSalesSince!==undefined) {
      if (!isContractDate(olderSaleDate) || olderSaleDate>=start ||
          (olderSalesSince!==undefined && (!isContractDate(olderSalesSince) || olderSalesSince>olderSaleDate))) continue;
    }
    const occupied = new Set(Object.entries(data.areas).flatMap(([key,original]) =>
      (added.get(key) ?? original).periodSamples?.[index]?.map(row=>row[0]) ?? []));
    const wanted = sample.map(row=>row[0]);
    if (new Set(wanted).size!==sample.length || wanted.some(id=>occupied.has(id))) continue;
    const points = data.periods.map((_,i) => area.points[i] ?? null);
    const periodSamples = data.periods.map((_,i) => area.periodSamples?.[i] ?? null);
    points[index]=point;
    periodSamples[index]=sample;
    const fallbackPeriods = [...new Set([...(area.fallbackPeriods ?? []), index])].sort((a,b)=>a-b);
    const olderSalePeriods = olderSaleDate===undefined ? area.olderSalePeriods :
      {...area.olderSalePeriods,[index]:{saleDate:olderSaleDate,since:olderSalesSince}};
    added.set(name,{...area,points,periodSamples,sample:periodSamples.at(-1) ?? [],fallbackPeriods,olderSalePeriods});
  }
  return added.size ? {...data,areas:{...data.areas,...Object.fromEntries(added)}} : data;
}

/** Reviewed ratios belong only to the exact observed archive used to establish the benchmark. */
export async function unpackTierFlowWithHistory(raw:string, review:unknown):Promise<TierFlow> {
  const data=unpackTierFlow(JSON.parse(raw));
  if (!review || typeof review!=='object' || !globalThis.crypto?.subtle) return data;
  const {version,baseSha256,windows}=review as FlowHistoryReview;
  if (version!==1 || typeof baseSha256!=='string' || !/^[0-9a-f]{64}$/.test(baseSha256) || !Array.isArray(windows)) return data;
  const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)).catch(()=>null);
  const hex=digest ? Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('') : null;
  return hex===baseSha256 ? applyTierFlowHistoricalReview(data,windows) : data;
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
const rightKinds = ['입주권','분양권'] as const;
type FlowRightOverlay = {
  area:'둔촌';
  sample:FlowArea['sample'][number];
  baseRevision?:string;
  periods: Record<string,{start:string;end:string;kind:FlowRightKind;point:FlowPoint}>;
  typedPeriods?: Record<string,{start:string;end:string;byKind:Partial<Record<FlowRightKind,FlowPoint>>}>;
};
function validRightPoint(point:FlowPoint|undefined):point is FlowPoint {
  return Array.isArray(point) && point.length===2 && Number.isFinite(point[0]) &&
    point[0]>0 && Number.isSafeInteger(point[1]) && point[1]>=1;
}

/** Rights are supplemental, never the anchor or a substitute for an observed regular-sale point. */
export function withPoreonFlowRights(data:TierFlow,raw:FlowRightOverlay|null):TierFlow {
  const normal=data.areas['둔촌'];
  if (!raw || raw.area!=='둔촌' || raw.sample?.[0]!=='A10021122' ||
      !normal || !data.areas[data.anchor] || raw.baseRevision!==data.revision) return data;
  const points=[...normal.points];
  const periodSamples=[...(normal.periodSamples ?? [])];
  const rightPeriods:NonNullable<FlowArea['rightPeriods']>={};
  const rightObservations:NonNullable<FlowArea['rightObservations']>={};
  for (const [i,{label,start,end,anchorMissing}] of data.periods.entries()) {
    if (anchorMissing || !flowPointAt(data.areas[data.anchor],i)) continue;
    const typed=raw.typedPeriods?.[label];
    const legacy=raw.periods?.[label];
    const candidates:Partial<Record<FlowRightKind,FlowPoint>>={};
    if (raw.typedPeriods!==undefined) {
      if (typed?.start!==start || typed.end!==end) continue;
      for (const kind of rightKinds) {
        const point=typed.byKind?.[kind];
        if (validRightPoint(point)) candidates[kind]=point;
      }
    } else {
      if (legacy?.start!==start || legacy.end!==end || !rightKinds.includes(legacy.kind) ||
          !validRightPoint(legacy.point)) continue;
      candidates[legacy.kind]=legacy.point;
    }
    const entries=rightKinds.flatMap(kind=>{const point=candidates[kind];return point ? [{kind,point}] : [];});
    if (!entries.length) continue;
    rightObservations[i]=candidates;
    if (flowPointAt(normal,i)) continue;
    const best=entries.reduce((a,b)=>a.point[0]>=b.point[0]?a:b);
    points[i]=best.point;
    rightPeriods[i]=best.kind;
    periodSamples[i]=[raw.sample];
  }
  if (!Object.keys(rightObservations).length) return data;
  return {...data,areas:{...data.areas,'둔촌':{...normal,points,periodSamples,rightPeriods,rightObservations,rightSample:raw.sample}}};
}
