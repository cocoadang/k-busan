import type { Sale } from './aptBudgetSales';

export type RecentMarketPeak = { price: number; area: number; date: string };
export type RecentMarketPeaks = Readonly<Record<string, RecentMarketPeak>>;
export const recentMarketPeakDays = 90;
const day = 86_400_000;
const iso = (time:number) => new Date(time).toISOString().slice(0,10);

export function recentMarketPeakWindow(now = Date.now()) {
  const kst = now + 9 * 3_600_000;
  const through=iso(kst), since=iso(kst-(recentMarketPeakDays-1)*day);
  const months=new Set<string>();
  for(let i=0;i<recentMarketPeakDays;++i) months.add(iso(kst-i*day).slice(0,7).replace('-',''));
  return {since,through,months:[...months].sort()};
}

// Official exclusive-area values commonly include decimals (e.g., 59.96㎡).
export function recentMarketPeakPriority(area:number) {
  return area>=59 && area<60 ? 2 : area>=84 && area<85 ? 1 : 0;
}

function preferred(candidate:RecentMarketPeak,current:RecentMarketPeak) {
  const family=recentMarketPeakPriority(candidate.area), old=recentMarketPeakPriority(current.area);
  if(family!==old)return family>old;
  // 59/84: use the largest actual contract amount. Other types: compare ₩/㎡.
  const diff=family ? candidate.price-current.price : candidate.price*current.area-current.price*candidate.area;
  return diff>0 || (diff===0 && (candidate.price>current.price || (candidate.price===current.price &&
    (candidate.date>current.date || (candidate.date===current.date && candidate.area>current.area)))));
}

export function calculateRecentMarketPeaks(
  sources: ReadonlyArray<Readonly<Record<string, Sale[]>>>,
  cancellations: ReadonlyArray<Readonly<Record<string, string[]>>>,
  {since,through}: ReturnType<typeof recentMarketPeakWindow>,
): {peaks:RecentMarketPeaks;latestObservedContractDate:string|null} {
  const cancelled=new Map<string,Set<string>>();
  for(const source of cancellations) for(const [id,keys] of Object.entries(source)) {
    const rejected=cancelled.get(id) ?? new Set<string>();
    for(const key of keys)rejected.add(key);
    cancelled.set(id,rejected);
  }
  let latestObservedContractDate:string|null=null;
  const peaks:Record<string,RecentMarketPeak>=Object.create(null);
  for(const source of sources) for(const [id,rows] of Object.entries(source)) {
    if(!/^A\d{8}$|^catalog-[a-f0-9]{24}$/.test(id))continue;
    for(const row of rows) {
      const [date,area,price]=row;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || date<since || date>through || !Number.isFinite(area) || area<=0 ||
        !Number.isSafeInteger(price) || price<=0 || cancelled.get(id)?.has(row.join('|'))) continue;
      if(latestObservedContractDate===null || date>latestObservedContractDate)latestObservedContractDate=date;
      const current=peaks[id];
      const candidate={price,area,date};
      if(!current || preferred(candidate,current))peaks[id]=candidate;
    }
  }
  return {peaks,latestObservedContractDate};
}

export function recentMarketPeakLabel(peak:RecentMarketPeak) {
  const whole=Math.floor(peak.price/10_000), fraction=String(peak.price%10_000).padStart(4,'0').replace(/0+$/,'');
  return {price:whole ? whole+(fraction?'.'+fraction:'')+'억' : peak.price.toLocaleString('ko-KR')+'만',area:peak.area+'㎡'};
}
