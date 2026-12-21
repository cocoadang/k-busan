import { aptLivingMinimumArea, aptLivingPriceArea, type AptTierVerifiedRow } from './aptLivingPriceMap';
import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import type { Sale } from './aptBudgetSales';
import reviewedStations from './aptStationTierReview.json';
import reviewedSeoul from './aptRegionalTierReviewSeoul.json';
import reviewedGyeonggi from './aptRegionalTierReviewGyeonggi.json';
import reviewedRepresentatives from './aptTierRepresentativeReviewDec21.json';

type ReviewedStationComplex = {
  area:string; id:string; name:string; district:string; dong:string;
  homes:number; coordinates:[number,number]; sales:Sale[];
  registrationSource:string; tradeSources:string[];
  outline?:AptOutline; outlineSource?:AptOutlineSource; outlineReference?:string;
};
export const aptStationTierReviews = [...reviewedStations,...reviewedSeoul,...reviewedGyeonggi,...reviewedRepresentatives] as unknown as readonly ReviewedStationComplex[];

export function aptStationTierSourceKey(id:string) {
  return (id.startsWith('A') ? 'large:' : 'reference:') + id;
}

export function aptStationTierSaleRows(review:ReviewedStationComplex):AptTierVerifiedRow[] {
  const key = aptStationTierSourceKey(review.id);
  const buckets = new Map<string,{month:string;band:number;count:number;peak:number}>();
  for (const [date,area,price,floor] of review.sales) {
    if (area<aptLivingMinimumArea || floor<=0) continue;
    const month = date.slice(0,7).replace('-','');
    const band = Math.floor(area);
    const bucket = buckets.get(month+'/'+band) ?? {month,band,count:0,peak:0};
    bucket.count++;
    bucket.peak=Math.max(bucket.peak,price*aptLivingPriceArea/area);
    buckets.set(month+'/'+band,bucket);
  }
  return [...buckets.values()].map(({month,band,count,peak})=>[review.district,review.dong,key,review.name,month,band,0,count,peak]);
}
