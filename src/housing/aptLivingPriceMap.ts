import { isReviewedAptSaleExclusion, type Sale } from './aptBudgetSales';

type Place = { name: string; district: string; dongs: readonly string[]; };
export type AptTierComplex = { id: string; name: string; district: string; dong: string; coordinates?: [number, number] };
type ReferenceBuckets=readonly (readonly [count:number,total59:number])[];
export type AptSmallReferenceRow=readonly [district:string,dong:string,month:string,identity:string,buckets:ReferenceBuckets];
type Feed<T extends AptTierComplex> = {
  directory: T[]; prices: Record<string, Sale[]>; months: string[];
  smallReference?: readonly AptSmallReferenceRow[];
};
type Definition = [district: string, names: Record<string, string[]>];
// The labels follow the reference map. A legal dong or a named planning area
// is the operational membership rule, not an implied official tier.
const definitions: Definition[] = [
 ['강남구', { 압구정:['압구정동'], 청담:['청담동'], 삼성:['삼성동'], 역삼:['역삼동'], 대치:['대치동'], 도곡:['도곡동'], 개포:['개포동'], 일원:['일원동'], 자곡:['자곡동'] }],
 ['서초구', { 반포:['반포동'], 잠원:['잠원동'], 서초:['서초동'], 방배:['방배동'] }],
 ['송파구', { 잠실:['잠실동'], 신천:['신천동'], 방이:['방이동'], 가락:['가락동'], 문정:['문정동'], 거여:['거여동','마천동'] }],
 ['강동구', { 고덕:['고덕동'], 명일:['명일동'], 둔촌:['둔촌동'], 암사:['암사동'], 천호:['천호동','성내동'] }],
 ['광진구', { 자양:['자양동'], 구의:['구의동'], 광장:['광장동'] }],
 ['성동구', { 성수:['성수동1가','성수동2가'], 옥수:['옥수동'], 금호:['금호동1가','금호동2가','금호동3가','금호동4가'], 왕십리:['행당동','하왕십리동','상왕십리동'] }],
 ['용산구', { 한남:['한남동'], 한강로:['한강로1가','한강로2가','한강로3가'], 이촌:['이촌동'] }],
 ['마포구', { 아현:['아현동'], 마포:['도화동','용강동','대흥동','염리동','신수동'], 상암:['상암동'] }],
 ['서대문구', { 북아현:['북아현동'], 가재울:['남가좌동','북가좌동'], 홍제:['홍제동'] }],
 ['은평구', { 연신내:['대조동','갈현동','불광동'], 녹번:['녹번동'] }],
 ['노원구', { 월계:['월계동'], 광운대:[] }],
 ['성북구', { 길음:['길음동'], 보문:['보문동1가','보문동2가','보문동3가','보문동4가','보문동5가','보문동6가','보문동7가'] }],
 ['동대문구', { 이문:['이문동'], 청량리:['청량리동'], 답십리:['답십리동'] }],
 ['중랑구', { 상봉:['상봉동'] }],
 ['강서구', { 방화:['방화동'], 마곡:['마곡동'], 가양:['가양동'], 염창:['염창동'] }],
 ['양천구', { 목동:['목동'], 신정:['신정동'] }],
 ['영등포구', { 여의도:['여의도동'], 당산:['당산동','당산동1가','당산동2가','당산동3가','당산동4가','당산동5가','당산동6가'], 신길:['신길동'] }],
 ['구로구', { 신도림:['신도림동'] }],
 ['동작구', { 노량진:['노량진동'], 상도:['상도동','상도1동'], 흑석:['흑석동'], 사당:['사당동'] }],
 ['관악구', { 봉천:['봉천동'], 신림:['신림동'] }],
 ['고양시 덕양구', { 덕은:['덕은동'] }],
 ['과천시', { 과천:['별양동','부림동','원문동','중앙동','갈현동','문원동','주암동'] }],
];
export const aptReferenceLivingPlaces: readonly Place[] = definitions.flatMap(([district, names]) =>
  Object.entries(names).map(([name,dongs]) => ({name,district,dongs})));

// Label anchors only: the four rail stations and the publicly listed 덕은10 park.
// These do not assign membership, add transactions, or describe market boundaries.
const labelAnchors: Partial<Record<string,[number,number]>> = {
  성수:[37.54457,127.05610], // https://mapcarta.com/25946648
  한남:[37.52936,127.00898], // https://k-raildex.com/stations/stn-hannam/
  광운대:[37.62357,127.06181], // https://k-raildex.com/stations/stn-kwangwoon-univ/
  염창:[37.5470335,126.8753972], // https://www.openstreetmap.org/node/9181579790
  덕은:[37.578062,126.863956], // https://fcyk.purpleo.co.kr/view/6229
};

export const aptLivingRankAnchor = '압구정';

export function aptLivingPriceColor(score: number | null, highestScore: number) {
  if (score === null) return {bg:'#f1f5f9', fg:'#475569', stroke:'#94a3b8'};
  const fraction = Math.min(1,Math.max(0,(score - 1) / Math.max(0.1,highestScore - 1)));
  const hue = Math.round(fraction <= 0.5 ? 350 + fraction*146 : 423 + (fraction-0.5)*164) % 360;
  return {bg:`hsl(${hue} 82% 87%)`,fg:`hsl(${hue} 80% 23%)`,stroke:`hsl(${hue} 65% 49%)`};
}

export function aptLivingRankText(score: number | null) {
  return score === null ? '—' : score.toFixed(1);
}

const median = (values: number[]) => {
  const sorted = values.slice().sort((a,b)=>a-b);
  return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
};
export const aptLivingPriceMinimum = 10;
export const aptLivingComplexMinimum = 5;
export const aptLivingTieBand = 5000; // 0.5억원 expressed in 만원.
export const aptLivingPriceArea = 59;
export const aptLivingPriceWindowMonths = 12;
export function aptLivingPriceMonths(now: number) {
  const kst = new Date(now + 9 * 3_600_000);
  return Array.from({ length: aptLivingPriceWindowMonths }, (_, index) =>
    new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - aptLivingPriceWindowMonths + index, 1))
      .toISOString().slice(0,7).replace('-', ''));
}

export function matchesAptReferencePlace(c: Pick<AptTierComplex, 'district'|'dong'>) {
  return aptReferenceLivingPlaces.some(place => place.district === c.district && place.dongs.includes(c.dong));
}

export function aptLivingPriceRows<T extends AptTierComplex>(feed: Feed<T>) {
  const months = [...new Set(feed.months)].sort();
  const window = new Set(months);
  const rows = aptReferenceLivingPlaces.map(place => {
    const members = feed.directory.filter(c => c.district === place.district && place.dongs.includes(c.dong));
    const records = members.flatMap(complex => {
      const unique = new Map((feed.prices[complex.id] ?? []).map(sale => [sale.join('|'), sale] as const));
      return [...unique].flatMap(([key,[date,area,price,floor]]) =>
        window.has(date.slice(0,7).replace('-','')) && Number.isFinite(area) && area > 0 &&
        Number.isSafeInteger(price) && price > 0 && floor > 0 && !isReviewedAptSaleExclusion(complex.id,key)
        ? [{complex,area,amount:price * aptLivingPriceArea / area}] : []);
    });
    const compare = ([minimum,maximum]: readonly [number,number], band: number) => {
      const large = new Map<string,{complex:T;sales:number;sum:number}>();
      for (const {complex,amount,area} of records) {
        if (area < minimum || area >= maximum) continue;
        const current = large.get(complex.id) ?? {complex,sales:0,sum:0};
        current.sales++;
        current.sum+=amount;
        large.set(complex.id,current);
      }
      const largeDeals = [...large.values()].reduce((n,x)=>n+x.sales,0);
      const reference = new Map<string,{count:number;sum:number}>();
      if (large.size < aptLivingComplexMinimum || largeDeals < aptLivingPriceMinimum) {
        for (const [district,dong,month,identity,buckets] of feed.smallReference ?? []) {
          if (district!==place.district || !place.dongs.includes(dong) || !window.has(month)) continue;
          const [count,sum] = buckets[band] ?? [0,0];
          if (!count) continue;
          const partial = reference.get(identity) ?? {count:0,sum:0};
          partial.count+=count;
          partial.sum+=sum;
          reference.set(identity,partial);
        }
      }
      const referenceDeals = [...reference.values()].reduce((n,x)=>n+x.count,0);
      const deals = largeDeals+referenceDeals;
      const complexCount = large.size+reference.size;
      const valid = deals>=aptLivingPriceMinimum && complexCount>=aptLivingComplexMinimum;
      // Each complex contributes one mean; the busiest development cannot dominate the locality.
      const means = [...[...large.values()].map(x=>x.sum/x.sales), ...[...reference.values()].map(x=>x.sum/x.count)];
      const price = valid ? Math.round(means.reduce((n,value)=>n+value,0)/complexCount) : null;
      const samples = [...large.values()].map(({complex,sales,sum})=>({complex,sales,price:Math.round(sum/sales)}))
        .sort((a,b)=>b.sales-a.sales || a.complex.name.localeCompare(b.complex.name,'ko'));
      return {samples,price,deals,referenceDeals,complexCount,referenceComplexes:reference.size,areaBasis:{minimum,maximum}};
    };
    const standard = compare([59,60],0);
    const alternate = compare([84,85],1);
    const chosen = standard.price!==null ? standard : alternate.price!==null ? alternate
      : alternate.complexCount>standard.complexCount || (alternate.complexCount===standard.complexCount && alternate.deals>standard.deals) ? alternate : standard;
    const estimated = chosen.price!==null && chosen.areaBasis.minimum===84;
    const points = members.flatMap(c => c.coordinates && c.coordinates.every(Number.isFinite) ? [c.coordinates] : []);
    const anchor = points.length ? [median(points.map(p=>p[0])), median(points.map(p=>p[1]))] as [number,number] : labelAnchors[place.name] ?? null;
    return {...place,...chosen,anchor,estimated,coverage:{standard:[standard.complexCount,standard.deals],alternate:[alternate.complexCount,alternate.deals]}};
  }).sort((a,b)=>Number(b.name===aptLivingRankAnchor)-Number(a.name===aptLivingRankAnchor)
    || (b.price ?? -1)-(a.price ?? -1) || a.name.localeCompare(b.name,'ko'));
  let tick=10;
  let previous: number | null=null;
  const ranked = rows.map(row=>{
    if (row.name===aptLivingRankAnchor) return {...row,score:1};
    if (row.price===null) return {...row,score:null};
    const band = Math.round(row.price / aptLivingTieBand);
    if (band!==previous) tick++;
    previous=band;
    return {...row,score:tick/10};
  });
  return {months,rows:ranked,highestScore:tick/10};
}
export type AptLivingPriceResult = ReturnType<typeof aptLivingPriceRows<AptTierComplex>>;
export function aptLivingPriceText(price: number | null) {
  if (price === null) return '표본 부족';
  return `${(Math.floor(price / 100) / 100).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:2})}억`;
}
