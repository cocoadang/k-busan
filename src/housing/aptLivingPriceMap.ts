import naesonReview from './aptTierNaesonReview.json';
import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import { aptExpansionLivingArea, aptReferenceExpansion, isAptReferenceExpansion } from './aptReferenceExpansion';
import yongsanTargets from './aptYongsanReviewedTargets.json';
import wiryeVerified from './aptWiryeVerifiedScope.json';
import reviewedTiers from './aptReviewedTierSelection.json';
import gyeonggiOwnerDec10 from './aptTierGyeonggiOwnerDec10.json';
import bundangHaanReview from './aptTierBundangHaanReview.json';
import uiwangReview from './aptTierUiwangReview.json';
import pyeongchon from './aptPyeongchonReviewed.json';
import indeogwon from './aptTierIndeogwonReview.json';
import bisan from './aptTierBisanReview.json';
import seoulRefresh from './aptTierSeoulRefresh.json';
import { excludeUnusuallyLowSales, type Sale } from './aptBudgetSales';
import { areas as metropolitanAreaDefinitions } from '../../ops/apt-flow-metropolitan-zones-20261209.json';

type Place = { name: string; district: string; dongs: readonly string[]; region?:string; minimumRepresentatives?:number };
import type { AptRecommendationTiers } from './aptWorkplaceRanking';

export type AptTierComplex = { id: string; name: string; district: string; dong: string; coordinates?: [number, number]; homes?:number; planningArea?:string };
type ReferenceBuckets=readonly (readonly [count:number,total59:number])[];
export type AptSmallReferenceRow=readonly [district:string,dong:string,month:string,identity:string,buckets:ReferenceBuckets,coordinates?:[number,number]|null,name?:string,
  otherBands?:readonly (readonly [area:number,count:number,total59:number])[]];
export type AptTierTradeKind = 0 | 1 | 2; // 일반 매매 / 입주권 / 분양권
export type AptTierVerifiedRow = readonly [district:string,dong:string,key:string,name:string,month:string,areaBand:number,kind:AptTierTradeKind,count:number,peak59:number];
type StockRow = readonly number[]; // min inclusive, max exclusive, representative households, total households
export type AptOfficialStock = {
  asOf:string;
  large:Readonly<Record<string, StockRow>>;
  reference:Readonly<Record<string, StockRow>>;
};
export type AptTierRepresentativeLocation = {
  id?: string;
  sourceKey?: string;
  name: string;
  homes?: number;
  coordinates?: [number, number];
};
type Feed<T extends AptTierComplex> = {
  directory: T[]; prices: Record<string, Sale[]>; months: string[];
  metropolitanRecentMonths?: number;
  olderMonths?: readonly string[];
  smallReference?: readonly AptSmallReferenceRow[];
  centers?: AptLivingCenters;
  officialStock?: AptOfficialStock;
  householdWeight?:boolean;
  minimumHouseholds?:number;
  referenceHouseholds?: Readonly<Record<string,number>>;
  verifiedSupplement?: readonly AptTierVerifiedRow[];
  representativeLocations?: Readonly<Record<string, number[]>>;
  referencePeaks?: Readonly<Record<number,readonly number[]>>;
  priceBasis?: 'highest-unit-price';
  excludedRentalIds?: ReadonlySet<string>;
  representativeSeparationMetres?: number;
  representativePriceRatio?: number;
  representativeHouseholdRatio?: number;
  resolveRepresentativeLocation?: (name: string, candidate: AptTierRepresentativeLocation) => [number, number] | undefined;
  isRentalRepresentative?: (name: string, candidate: AptTierRepresentativeLocation) => boolean;
};
type Definition = [district: string, names: Record<string, string[]>];
// The labels follow the reference map. A legal dong or a named planning area
// is the operational membership rule, not an implied official tier.
const definitions: Definition[] = [
 ['강남구', { 압구정:['압구정동'], 청담:['청담동'], 삼성:['삼성동'], 역삼:['역삼동'], 대치:['대치동'], 도곡:['도곡동'], 개포:['개포동'], 일원:['일원동'], 자곡:['자곡동'] }],
 ['서초구', { 반포:['반포동'], 잠원:['잠원동'], 서초:['서초동'], 방배:['방배동'] }],
 ['송파구', { 잠실:['잠실동'], 신천:['신천동'], 방이:['방이동'], 가락:['가락동'], 문정:['문정동'], 가락시장:[], '거여·마천':['거여동','마천동'] }],
 ['강동구', { 고덕:['고덕동'], 명일:['명일동'], 둔촌:['둔촌동'], 암사:['암사동'], 천호:['천호동','성내동'] }],
 ['광진구', { 자양:['자양동'], 구의:['구의동'], 광장:['광장동'] }],
 ['성동구', { 성수:['성수동1가','성수동2가'], 옥수:['옥수동'], 금호:['금호동1가','금호동2가','금호동3가','금호동4가'], 왕십리:['행당동','하왕십리동','상왕십리동'] }],
 ['용산구', { 한남:['한남동'], 한강로:['한강로1가','한강로2가','한강로3가'], 이촌:['이촌동'] }],
 ['마포구', { 아현:['아현동'], 마포:['도화동','용강동','대흥동','염리동','신수동'], 상암:['상암동'] }],
 ['서대문구', { 북아현:['북아현동'], 가재울:['남가좌동','북가좌동'], 홍제:['홍제동'] }],
 ['은평구', { 연신내:['대조동','갈현동','불광동'], 녹번:['녹번동'] }],
 ['노원구', { 월계:['월계동'], 광운대:[] }],
 ['성북구', { 장위:['장위동'], 길음:['길음동'], 보문:['보문동1가','보문동2가','보문동3가','보문동4가','보문동5가','보문동6가','보문동7가'] }],
 ['동대문구', { 이문:['이문동'], 청량리:['청량리동'], 답십리:['답십리동'] }],
 ['중랑구', { 상봉:['상봉동'] }],
 ['종로구', { 종로:[] }],
 ['강서구', { 방화:['방화동'], 마곡:['마곡동'], 가양:['가양동'], 염창:['염창동'] }],
 ['양천구', { 목동:['목동'], 신정:['신정동'] }],
 ['영등포구', { 여의도:['여의도동'], 당산:['당산동','당산동1가','당산동2가','당산동3가','당산동4가','당산동5가','당산동6가'], 신길:['신길동'] }],
 ['구로구', { 신도림:['신도림동'] }],
 ['동작구', { 노량진:['노량진동'], 상도:['상도동','상도1동'], 흑석:['흑석동'], 사당:['사당동'] }],
 ['관악구', { 봉천:['봉천동'], 신림:['신림동'] }],
 ['고양시 덕양구', { 덕은:['덕은동'] }],
 ['과천시', { 과천:['별양동','부림동','원문동','중앙동','갈현동','문원동','주암동'] }],
];
const establishedLivingPlaces: readonly Place[] = definitions.flatMap(([district, names]) =>
  Object.entries(names).map(([name,dongs]) => ({name,district,dongs}))).concat([{name:'위례',district:'송파·성남·하남',dongs:[]}],
    aptReferenceExpansion.map(([name,district,scopes])=>({name,district,dongs:scopes.flatMap(([,dongs])=>[...dongs])})));
const compactDistrict = (district:string) => district.replace(/\s/g,'');
type MetropolitanAreaDefinition = {
  name:string; district:string; region:string; anchor:number[]; scopeAliases:string[]; radiusKm:number;
  scopeDongs?:string[]; minimumRepresentatives?:number; reviewedMemberIds?:string[];
};
const metropolitanZones = (metropolitanAreaDefinitions as readonly MetropolitanAreaDefinition[]).map(({name,district,region,anchor,scopeAliases,radiusKm,scopeDongs,minimumRepresentatives,reviewedMemberIds})=>({
  name,district,region,anchor:anchor as [number,number],scope:scopeAliases.map(compactDistrict),radius:radiusKm*1000,
  scopeDongs,minimumRepresentatives,reviewedMemberIds:reviewedMemberIds && new Set(reviewedMemberIds),
}));
const metropolitanNames = new Set(metropolitanZones.map(zone=>zone.name));
export const aptStationArchiveSeedAreas = new Set(metropolitanZones.filter(zone=>zone.minimumRepresentatives && !zone.reviewedMemberIds).map(zone=>zone.name));
export const aptReferenceLivingPlaces: readonly Place[] = [...establishedLivingPlaces,
  ...metropolitanZones.map(({name,district,region,minimumRepresentatives})=>({name,district,region,dongs:[],minimumRepresentatives}))];

// Label anchors only; otherwise the center is derived from located members.
// These do not assign membership, add transactions, or describe market boundaries.
const labelAnchors: Partial<Record<string,[number,number]>> = {
  성수:[37.54457,127.05610], // https://mapcarta.com/25946648
  한남:[37.52936,127.00898], // https://k-raildex.com/stations/stn-hannam/
  광운대:[37.623803,127.061764], // Apt transit network, Gyeongwon line station
  월계:[37.632992,127.058866], // Apt transit network, Gyeongwon line station
  청량리:[37.580096,127.044893], // Apt transit network, Line 1 station
  염창:[37.5470335,126.8753972], // https://www.openstreetmap.org/node/9181579790
  위례:[37.4739395,127.145714], // median of the 12 verified registry anchors
  '거여·마천':[37.495211,127.148414], // median of 거여2-1/2-2 licensed-project positions
  종로:[37.569205424,126.964152408], // OA-15818, 경희궁자이 2단지
  가락:[37.497609869,127.10249742], // OA-15818, 헬리오시티; fallback only
  가락시장:[37.4885215,127.1143761], // OA-15818, 해당 단지
  덕은:[37.578062,126.863956], // https://fcyk.purpleo.co.kr/view/6229
};

export const aptLivingRankAnchor = '압구정';

// Use fixed rank bands so a given score keeps its color as new areas are added.
const aptLivingPriceBands = [
  [1.5, { bg:'#a30e15', fg:'#ffffff', stroke:'#76090e' }],
  [2.0, { bg:'#d52126', fg:'#ffffff', stroke:'#a30e15' }],
  [2.5, { bg:'#f36b63', fg:'#39080a', stroke:'#b91c1c' }],
  [3.0, { bg:'#ffaaa4', fg:'#541014', stroke:'#d52126' }],
  [3.5, { bg:'#b7dcff', fg:'#092c64', stroke:'#2459ab' }],
  [4.0, { bg:'#78b7fb', fg:'#082c61', stroke:'#2459ab' }],
  [4.5, { bg:'#3b82ec', fg:'#061638', stroke:'#1e40af' }],
  [5.0, { bg:'#245bc4', fg:'#ffffff', stroke:'#163878' }],
  [6.0, { bg:'#184494', fg:'#ffffff', stroke:'#102e65' }],
] as const;
const aptLivingPriceNavy = { bg:'#102e65', fg:'#ffffff', stroke:'#071b42' };
const aptLivingPriceMissing = { bg:'#f1f5f9', fg:'#475569', stroke:'#94a3b8' };

export function aptLivingPriceColor(score: number | null) {
  if (score === null || !Number.isFinite(score)) return aptLivingPriceMissing;
  return aptLivingPriceBands.find(([upperBound]) => score < upperBound)?.[1] ?? aptLivingPriceNavy;
}

export function aptLivingRankText(score: number | null) {
  return score === null ? '—' : score.toFixed(1);
}

const median = (values: number[]) => {
  const sorted = values.slice().sort((a,b)=>a-b);
  return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
};
export function aptRepresentativeMedian(rows: ReadonlyArray<{coordinates?: [number, number]}>) {
  const points = rows.flatMap(row => row.coordinates ? [row.coordinates] : []);
  return points.length ? [median(points.map(([lat]) => lat)), median(points.map(([,lng]) => lng))] as [number,number] : undefined;
}
export const aptLivingPriceMinimum = 10;
export const aptRepresentativeSaleMinimum = 2; // legacy stock-only preview
export const aptLivingTypeSaleMinimum = 1;
export const aptLivingRepresentativeLimit = 5;
export const aptLivingRepresentativeSeparation = 2000;
export const aptLivingRepresentativePriceRatio = 1.75;
export const aptLivingRepresentativeHouseholdRatio = 6.5;

function largestComparableGroup<T>(ordered: readonly T[], compatible: (a: T, b: T) => boolean, limit: number): T[] {
  // Earlier candidates win ties. Prune a branch as soon as it cannot improve
  // the best group, and stop once the requested number has been filled.
  let best: T[] = [];
  const chosen: T[] = [];
  const search = (remaining: readonly T[]) => {
    if (chosen.length > best.length) best = [...chosen];
    for (let i = 0; best.length < limit && chosen.length + remaining.length - i > best.length; i++) {
      const next = remaining[i];
      chosen.push(next);
      search(remaining.slice(i + 1).filter(row => compatible(next, row)));
      chosen.pop();
    }
  };
  search(ordered);
  return best;
}

function withinRepresentativeRatio(a: number | undefined, b: number | undefined, ratio?: number) {
  if (ratio === undefined) return true;
  return a !== undefined && b !== undefined && a > 0 && b > 0 && Math.max(a, b) <= Math.min(a, b) * ratio;
}
export const aptLivingMinimumHouseholds = 400;
const aptLivingPriceBandRatio = 1.05;

export function aptLivingPriceRanks(areas: readonly {name:string; price:number | null}[]) {
  const priced = areas.flatMap(({name,price})=>price !== null && Number.isFinite(price) && price > 0 ? [{name,price}] : []);
  const reference = priced.find(area=>area.name===aptLivingRankAnchor)?.price ?? Math.max(0,...priced.map(area=>area.price));
  const priceBands = priced.map(({name, price})=>({
    name,
    band: price >= reference ? 0 : Math.max(1, Math.round(Math.log(reference / price) / Math.log(aptLivingPriceBandRatio))),
  }));
  const occupiedLowerBands = [...new Set(priceBands.map(({band})=>band).filter(band=>band > 0))].sort((a,b)=>a-b);
  const rankByBand = new Map(occupiedLowerBands.map((band,index)=>[band,(11+index)/10]));
  rankByBand.set(0, 1);
  return new Map(priceBands.map(({name,band})=>[name,{rank:rankByBand.get(band)!,priceBandRank:(10+band)/10}]));
}
export const aptLivingPriceArea = 59;
export const aptLivingMinimumArea = 59;
export const aptLivingPriceWindowMonths = 12;
export function aptLivingPriceMonths(now: number) {
  const kst = new Date(now + 9 * 3_600_000);
  return Array.from({ length: aptLivingPriceWindowMonths }, (_, index) =>
    new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - aptLivingPriceWindowMonths + index, 1))
      .toISOString().slice(0,7).replace('-', ''));
}

export const aptLivingCrossDongRadius = 1000;
export const aptLivingLargeFringeRadius = 2000;
export const aptLivingLargeFringeHomes = 1000;
const wiryeMembers:Readonly<Record<string,string[]>>=wiryeVerified.members;
// Yangcheon official project scope: Mokdong Shinshigaji 1–14, including 8–14 in Sinjeong-dong.
const mokdongIds = new Set(['A15875101','A15875102','A15805003','A15805503','A15805504','A15875103',
  'A15805115','A15807604','A15807101','A15873701','A15807705','A15807706','A15807605','A15807606']);
type Location = Pick<AptTierComplex,'district'|'dong'|'coordinates'|'planningArea'|'homes'> & {id?:string;name?:string};
export type AptLivingCenters = Readonly<Record<string,[number,number] | null>>;

export function aptLivingCenters(directory: readonly Location[]): AptLivingCenters {
  const established = establishedLivingPlaces.map(place=>{
    const points = directory.flatMap(c=>(isAptReferenceExpansion(place.name)
      ? aptExpansionLivingArea(c.district,c.dong,c.name)===place.name
      : c.district===place.district && place.dongs.includes(c.dong))
      && isAptPoint(c.coordinates) ? [c.coordinates] : []);
    const center = (place.name==='가락' ? undefined : labelAnchors[place.name]) ?? (points.length
      ? [median(points.map(p=>p[0])),median(points.map(p=>p[1]))] as [number,number]
      : null);
    return [place.name,center] as const;
  });
  return Object.fromEntries([...established,...metropolitanZones.map(({name,anchor})=>[name,anchor] as const)]);
}

function isAptPoint(point?: readonly number[]): point is [number,number] {
  return !!point && point.length === 2 && point.every(Number.isFinite)
    && point[0]>=33 && point[0]<=39 && point[1]>=124 && point[1]<=132;
}

export function aptLivingDistance(a:[number,number],b:[number,number]) {
  const rad = Math.PI/180;
  const hav = Math.sin((a[0]-b[0])*rad/2)**2
    + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((a[1]-b[1])*rad/2)**2;
  return 12_742_000*Math.asin(Math.sqrt(Math.min(1,hav)));
}

function metropolitanLivingArea({district,dong,id}:Location, coordinates:[number,number]) {
  const addressDistrict = compactDistrict(district);
  const memberId = id?.replace(/^reference:/,'');
  const nearby = metropolitanZones.flatMap(zone=>{
    if (!zone.scope.some(scope=>addressDistrict.startsWith(scope)) || (zone.scopeDongs && !zone.scopeDongs.includes(dong))) return [];
    if (zone.reviewedMemberIds && (!memberId || !zone.reviewedMemberIds.has(memberId))) return [];
    const distance = aptLivingDistance(coordinates,zone.anchor);
    const priority = zone.reviewedMemberIds ? 2 : zone.minimumRepresentatives ? 1 : 0;
    return distance<=zone.radius ? [{name:zone.name,distance,priority}] : [];
  });
  // New reviews expand coverage while keeping earlier living-area assignments.
  nearby.sort((a,b)=>a.priority-b.priority || a.distance-b.distance || a.name.localeCompare(b.name,'ko'));
  return nearby[0]?.name;
}

// User-confirmed living-zone allocation. Keep legal addresses in 삼성동.
const cheongdamEdgeIds = new Set(['A10020826','A13509009',
  'reference:f62fb402d90fbeb653c2c356', // 아크로삼성, 삼성동 79
  'reference:f7fbb37734d488722b2cff06', // 아이파크삼성동, 삼성동 87
]);

// An official planning label can override the legal-dong fallback when it
// identifies the same tier unambiguously. Composite plans like 반포/잠원,
// 개포/일원 and 잠실's distinct zones are intentionally not collapsed.
const verifiedSameLivingAreas: Readonly<Record<string,string>> = {
  '가락':'가락','가좌생활권':'가재울','거여마천':'거여·마천','길음':'길음','노량진':'노량진','당산':'당산',
  '왕십리행당':'왕십리','용강생활권':'마포','이문휘경':'이문','천호성내':'천호','청량리':'청량리',
};

type UnpricedTierRepresentative = {
  name:string; homes:number; price:null; sales:0; projectReference:string; moveIn:string; parcel:string; source:string; rightsCheckedThrough:string;
  marketId?:string; coordinates?:[number,number]; outline?:AptOutline; outlineSource?:AptOutlineSource; outlineReference?:string;
  supply?:{notice:string;bands:readonly (readonly [area:number,min:number,max:number])[]};
};
type ReviewedTierSelectionRule = {exclude?:string[];only?:string[];include?:string[][];householdExceptions?:string[];unpricedRepresentatives?:UnpricedTierRepresentative[]};

type ExactComparison = {
  name:string; tier:string; district:string; dong:string; homes:number;
  kaptId?:string; referenceId:string; coordinates?:[number,number]; canonicalRights?:boolean; canonicalOrdinary?:boolean;
  rows:readonly (readonly [date:string, area:number, price:number, floor:number, kind:AptTierTradeKind])[];
};
const exactComparisonArchive = {
  ...reviewedTiers.exactComparisons,
  complexes: [...reviewedTiers.exactComparisons.complexes, ...seoulRefresh.exactComparisons, ...uiwangReview.complexes,...naesonReview.complexes,...pyeongchon.complexes,...indeogwon.complexes,...bisan.complexes,...gyeonggiOwnerDec10.complexes,...bundangHaanReview.complexes],
} as unknown as {
  start:string; end:string; complexes:readonly ExactComparison[];
};
const exactComparisonKey = (complex:ExactComparison) => 'reference:'+complex.referenceId;
const matchesExactKey = (complex:ExactComparison, key?:string) =>
  key !== undefined && (key===complex.kaptId || key===exactComparisonKey(complex));
const includesExactMonth = (month:string) => month>=exactComparisonArchive.start && month<=exactComparisonArchive.end;

export function aptLivingAssignment(location: Location, centers: AptLivingCenters) {
  // An explicitly reviewed comparable belongs to only its named tier; its legal district stays unchanged.
  const exact = exactComparisonArchive.complexes.find(complex=>
    matchesExactKey(complex,location.id) && complex.district===location.district && complex.dong===location.dong);
  if (exact) return exact.tier;
  const scope=location.id ? wiryeMembers[location.id.startsWith('reference:') ? location.id : 'large:'+location.id] : undefined;
  if (scope && scope[0]===location.district && scope[1]===location.dong) return '위례';
  if (location.district==='송파구' && location.dong==='거여동' &&
      (location.id==='A10023887' || location.id==='A10024787')) return '거여·마천';
  if (location.district==='종로구' && ((location.dong==='홍파동' &&
      (location.id==='A10027118' || location.id==='reference:48cb03121b4b11f77f6f8d51')) ||
      (location.dong==='평동' && (location.id==='A10027105' || location.id==='reference:8bec8b8c7a8fd2957c175844'))))
    return '종로';
  if (location.district==='송파구' && location.dong==='문정동' &&
      (location.id==='A13820201' || location.id==='reference:1e53571385fb07e3a6ec72fc'))
    return '가락시장';
  // User-reviewed transfer: Prestige Xi is counted in Ahyeon only.
  if (location.district==='마포구' && location.dong==='염리동' &&
      (location.id==='A10024347' || location.id==='reference:527fb3df7a67b4a44cca174a')) return '아현';
  // User-reviewed riverfront complexes join Mapo without changing legal addresses.
  if (location.district==='마포구' && location.id && reviewedTiers.complexes.some(c=>
      'tier' in c && c.tier==='마포' && c.dong===location.dong &&
      (location.id===c.kaptId || location.id==='reference:'+c.referenceId))) return '마포';
  if (location.district==='강남구' && location.dong==='삼성동' && location.id && cheongdamEdgeIds.has(location.id)) return '청담';
  // Cheongnyangni station renewal sites straddle Jeonnong and Yongdu.
  if (location.district==='동대문구' && (
      (location.id==='A10023083' && location.dong==='전농동') ||
      (location.id==='A10023188' && location.dong==='용두동'))) return '청량리';
  // Nowon designates the former rail logistics site (Wolgye 85-7) as the
  // Gwangundae station mixed-use development: nowon.kr/www/info/info8/info8_2.jsp.
  if (location.district==='노원구' && location.dong==='월계동'
      && (location.id==='reference:598ce860ac986c697efa8996' || location.id==='A13984005')) return '광운대';
  if (location.district==='양천구' && location.id && mokdongIds.has(location.id)) return '목동';
  const expanded = aptExpansionLivingArea(location.district,location.dong,location.name);
  if (expanded) return expanded;
  const planningTier=location.planningArea ? verifiedSameLivingAreas[location.planningArea] : undefined;
  if (planningTier && establishedLivingPlaces.some(p=>p.name===planningTier && !isAptReferenceExpansion(p.name) && p.district===location.district)) return planningTier;
  const named = establishedLivingPlaces.find(p=>!isAptReferenceExpansion(p.name) && p.district===location.district && p.dongs.includes(location.dong))?.name;
  const coordinates = location.coordinates;
  if (!isAptPoint(coordinates)) return named;
  const candidates = Object.entries(centers).flatMap(([name,center])=>{
    // Avoid drawing neighbors into tightly scoped areas just because a center is close.
    if (!center || metropolitanNames.has(name) || isAptReferenceExpansion(name) || ['위례','종로','가락시장','장위'].includes(name) || (name==='거여·마천' && location.district!=='송파구')) return [];
    const distance = aptLivingDistance(coordinates,center);
    const radius=(location.homes ?? 0)>=aptLivingLargeFringeHomes ? aptLivingLargeFringeRadius : aptLivingCrossDongRadius;
    return distance<=radius ? [{name,distance}] : [];
  }).sort((a,b)=>a.distance-b.distance || a.name.localeCompare(b.name,'ko'));
  const nearest = candidates[0];
  if (!nearest) return named ?? metropolitanLivingArea(location,coordinates);
  // Keep established names, including 반포자이 in 반포 rather than the
  // neighboring 잠원 center. 월계 and 광운대 share a legal dong by design,
  // so that one pair uses two station centers to separate the catchments.
  if (named && !(named==='월계' && nearest.name==='광운대')) return named;
  return nearest.name;
}

type SizeBand = {minimum:number;maximum:number};
type AreaStat = {sales:number;sum:number;band:SizeBand;peak?:number;peakSales?:number;peakKind?:AptTierTradeKind};
const band59 = {minimum:59,maximum:60} as const;
const band84 = {minimum:84,maximum:85} as const;
const reviewedRepresentative: Readonly<Record<string,SizeBand>> = {
  // Lotte's unit table: 84A–J together total 1,232 residential units.
  // https://www.lottecastle.co.kr/APT/AT00174/1449/summary/view.do
  A10023083: band84,
  // Same supply-type group per the owner's reference, using the verified sale areas.
  A15805115: {minimum:66,maximum:75},
};
const bandIdentity=(b:SizeBand)=>`${b.minimum}/${b.maximum}`;
export function aptRepresentativeBandText(b:SizeBand) {
  return b.maximum===b.minimum+1 ? `${b.minimum}㎡대` : `${b.minimum}~${b.maximum-1}㎡대`;
}

export function chooseAptRepresentativeArea(areas:readonly AreaStat[], review?:SizeBand): (AreaStat & {areaSource:'reviewed'|'sales'}) | undefined {
  if (review) {
    const possible=areas.filter(r=>r.band.minimum>=review.minimum && r.band.maximum<=review.maximum);
    const sales=possible.reduce((n,x)=>n+x.sales,0);
    if (sales) return {band:review,sales,sum:possible.reduce((n,x)=>n+x.sum,0),areaSource:'reviewed'};
    // A known main type with no qualifying sale must not be priced from a rare other type.
    return undefined;
  }
  // When verified housing supply composition is unavailable, choose the most
  // observed clean apartment sale band, independent of standard-size labels.
  // One isolated sale cannot establish a usual type. The smaller area wins an
  // exact count tie; the price is not a tiebreaker.
  const choice=areas.filter(row=>row.sales>=2).sort((a,b)=>b.sales-a.sales ||
    a.band.minimum-b.band.minimum || a.band.maximum-b.band.maximum)[0];
  return choice ? {...choice,areaSource:'sales'} : undefined;
}

function officialBand(stock:StockRow|undefined):SizeBand|undefined {
  if (!stock || stock.length!==4 || !stock.every(Number.isSafeInteger)) return;
  const [minimum,maximum,homes,total]=stock;
  if (minimum<0 || maximum>1000 || maximum<=minimum || homes<1 || homes>total) return;
  return {minimum,maximum};
}

export function aptStockSample(areas:readonly AreaStat[], stock:StockRow|undefined) {
  const representativeArea=officialBand(stock);
  const rows=representativeArea ? areas.filter(r=>r.band.minimum>=representativeArea.minimum && r.band.maximum<=representativeArea.maximum) : [];
  const sales=rows.reduce((n,row)=>n+row.sales,0);
  const cleanSales=areas.reduce((n,row)=>n+row.sales,0);
  const status= !representativeArea ? 'type_unverified' : !cleanSales ? 'no_sales' :
    sales<aptRepresentativeSaleMinimum ? 'sample_short' : 'eligible';
  return {representativeArea,sales,cleanSales,status,homes:representativeArea ? stock?.[2] : undefined,
    sum:rows.reduce((n,row)=>n+row.sum,0)} as const;
}

// A documented multi-metre type (e.g. 84.94–85.00㎡) is pooled once;
// all other types compete independently using each sale's exact area.
export function aptHighestUnitPriceSample(areas:readonly AreaStat[], stock:StockRow|undefined) {
  // Individual sales enter integer bands by floor(exact exclusive area), so
  // a 58.99㎡ home never enters the 59㎡ band.
  const eligibleAreas=areas.filter(r=>r.band.minimum>=aptLivingMinimumArea);
  const checked=officialBand(stock);
  const verified=checked && checked.minimum>=aptLivingMinimumArea ? checked : undefined;
  const inside=(r:AreaStat)=>Boolean(verified && r.band.minimum>=verified.minimum && r.band.maximum<=verified.maximum);
  const types=verified && verified.maximum>verified.minimum+1
    ? [...eligibleAreas.filter(r=>!inside(r)), {
      band:verified,sales:eligibleAreas.filter(inside).reduce((n,r)=>n+r.sales,0),
      sum:eligibleAreas.filter(inside).reduce((n,r)=>n+r.sum,0),
      ...(() => {
        const peakRow=eligibleAreas.filter(inside).sort((a,b)=>(b.peak ?? 0)-(a.peak ?? 0) || (a.peakKind ?? 0)-(b.peakKind ?? 0))[0];
        return {peak:peakRow?.peak,peakKind:peakRow?.peakKind};
      })(),
      peakSales:eligibleAreas.filter(inside).reduce((n,r)=>n+(r.peakSales ?? 0),0),
    }] : [...eligibleAreas];
  const best=types.filter(r=>(r.peakSales ?? 0)>=aptLivingTypeSaleMinimum && (r.peak ?? 0)>0)
    .sort((a,b)=>(b.peak ?? 0)-(a.peak ?? 0) || (b.peakSales ?? 0)-(a.peakSales ?? 0) || a.band.minimum-b.band.minimum)[0];
  const cleanSales=areas.reduce((n,r)=>n+r.sales,0);
  const status=best ? 'eligible' : cleanSales ? 'sample_short' : 'no_sales';
  const bestAvailable=types.slice().sort((a,b)=>b.sales-a.sales || a.band.minimum-b.band.minimum)[0];
  return {representativeArea:(best ?? bestAvailable)?.band,sales:best?.peakSales ?? bestAvailable?.sales ?? 0,
    cleanSales,status,homes:best && verified && bandIdentity(best.band)===bandIdentity(verified)
      ? stock?.[2] : undefined, sum:best?.sum ?? 0,peak:best?.peak,peakKind:best?.peakKind} as const;
}

const tierDisplayNames: Readonly<Record<string,string>> = {
  A10020716:'장위자이 레디언트',
  A10022268:'평촌트리지아',
  A43171701:'인덕원삼성',
  A13984004:'한화그랑빌',
  A13984005:'월계미성·미륭·삼호',
};

function aptLivingRowsInWindow<T extends AptTierComplex>(feed: Feed<T>, places:readonly Place[], months:string[], ordinaryOnlyWindow=false) {
  const window = new Set(months);
  const rentalIds = feed.excludedRentalIds ?? new Set<string>();
  const rentalKeys = new Set([
    ...[...rentalIds].map(id => 'large:' + id),
    ...[...exactComparisonArchive.complexes, ...reviewedTiers.complexes]
      .flatMap(row => row.kaptId && rentalIds.has(row.kaptId) ? ['reference:' + row.referenceId] : []),
  ]);
  const directory = feed.directory.filter(item => !rentalIds.has(item.id));
  const centers = feed.centers ?? aptLivingCenters(directory);
  const memberGroups = new Map<string,T[]>();
  for (const complex of new Map(directory.map(item=>[item.id,item])).values()) {
    const name = aptLivingAssignment(complex,centers);
    if (!name) continue;
    const group = memberGroups.get(name) ?? [];
    group.push(complex);
    memberGroups.set(name,group);
  }
  const yongsanTargetIds = new Set(yongsanTargets.filter(t=>!t.aptId).map(t=>t.referenceId));
  const referenceGroups = new Map<string,{row:AptSmallReferenceRow;index:number}[]>();
  const referencePlaceByID = new Map<string,string | undefined>();
  const referencePoints = new Map<string,[number, number]>();
  for (const [index,row] of (feed.smallReference ?? []).entries()) {
    const [district,dong,month,identity,,coordinates,referenceName] = row;
    if (rentalKeys.has('reference:' + identity)) continue;
    if (isAptPoint(coordinates ?? undefined)) referencePoints.set('reference:'+identity,coordinates!);
    if (!window.has(month)) continue;
    if (!referencePlaceByID.has(identity)) {
      referencePlaceByID.set(identity,district==='용산구' && yongsanTargetIds.has(identity)
        ? '한강로' : aptLivingAssignment({district,dong,id:'reference:'+identity,name:referenceName,homes:feed.referenceHouseholds?.[identity] ?? feed.officialStock?.reference[identity]?.[3],coordinates:coordinates ?? undefined},centers));
    }
    const name = referencePlaceByID.get(identity);
    if (!name) continue;
    const group = referenceGroups.get(name) ?? [];
    group.push({row,index});
    referenceGroups.set(name,group);
  }
  const supplementGroups=new Map<string,AptTierVerifiedRow[]>();
  // The additive archive is enabled only in the verified-max mode. Legacy
  // sample averages cannot use supplemental peak-only buckets.
  const assignedById=new Map([...memberGroups].flatMap(([place,cs])=>cs.map(c=>[c.id,place] as const)));
  for (const row of feed.priceBasis==='highest-unit-price' ? feed.verifiedSupplement ?? [] : []) {
    const [district,dong,key,label,month]=row;
    if (rentalKeys.has(key) || !window.has(month) || (ordinaryOnlyWindow && row[6]!==0)) continue;
    const point=referencePoints.get(key) ?? feed.representativeLocations?.[key];
    const place=key.startsWith('large:') ? assignedById.get(key.slice(6))
      : referencePlaceByID.get(key.slice(10)) ?? aptLivingAssignment({district,dong,id:key,name:label,
        coordinates:isAptPoint(point) ? point : undefined},centers);
    if (!place) continue;
    const group=supplementGroups.get(place) ?? [];
    group.push(row);
    supplementGroups.set(place,group);
  }
  return places.map(place => {
    const ordinaryOnly = ordinaryOnlyWindow || place.minimumRepresentatives!==undefined;
    const members = memberGroups.get(place.name) ?? [];
    const verifiedWiryeMonths=new Set(wiryeVerified.archiveMonths);
    const useWiryeArchive=place.name==='위례' && (supplementGroups.get(place.name)?.length ?? 0)>0;
    const selectionRules: Record<string,ReviewedTierSelectionRule> = {...reviewedTiers.selection as Record<string,ReviewedTierSelectionRule>,...uiwangReview.selection,...naesonReview.selection,...indeogwon.selection,...bisan.selection,평촌:pyeongchon.selection,...gyeonggiOwnerDec10.selection,...bundangHaanReview.selection};
    const reviewedSelection = feed.priceBasis==='highest-unit-price' &&
      (feed.minimumHouseholds ?? 0)>=aptLivingMinimumHouseholds ? (selectionRules[place.name] ?? (seoulRefresh.exactComparisons.some(complex=>complex.tier===place.name) ? {} : undefined)) : undefined;
    const scopedExact = reviewedSelection ? exactComparisonArchive.complexes.filter(complex=>
      complex.tier===place.name && !rentalKeys.has(exactComparisonKey(complex))) : [];
    const canonicalExactKeys = new Set(scopedExact.filter(complex=>
      members.some(member=>member.id===complex.kaptId)).map(exactComparisonKey));
    const exactComparisons = scopedExact.filter(complex=>complex.canonicalRights || complex.canonicalOrdinary || !canonicalExactKeys.has(exactComparisonKey(complex)));
    const comparisonKey = (complex:ExactComparison) =>
      canonicalExactKeys.has(exactComparisonKey(complex)) ? 'large:'+complex.kaptId : exactComparisonKey(complex);
    const exactTreatments = new Map(exactComparisons.map(complex=>[
      comparisonKey(complex), new Set(complex.rows.filter(row=>!comparisonKey(complex).startsWith('large:') || complex.canonicalOrdinary || row[4]!==0).map(row=>row[4]===0 ? 'ordinary' : 'rights')),
    ]));
    const references = (referenceGroups.get(place.name) ?? []).filter(({row})=>
      (!useWiryeArchive || !verifiedWiryeMonths.has(row[2])) && !canonicalExactKeys.has('reference:'+row[3]) &&
      (!(exactTreatments.get('reference:'+row[3])?.has('ordinary')) || !includesExactMonth(row[2])));
    const supplements = (supplementGroups.get(place.name) ?? []).filter(row=>
      (!ordinaryOnly || row[6]===0) && !canonicalExactKeys.has(row[2]) &&
      (!exactTreatments.get(row[2])?.has(row[6]===0 ? 'ordinary' : 'rights') || !includesExactMonth(row[4])));
    const scopedTradeEvidence = new Map<string,(typeof reviewedTiers.complexes)[number] | ExactComparison>();
    for (const complex of exactComparisons) {
      const key=comparisonKey(complex);
      scopedTradeEvidence.set(key,complex);
      const buckets = new Map<string,{month:string; band:number; kind:AptTierTradeKind; count:number; peak:number}>();
      for (const [date,area,price,floor,kind] of complex.rows) {
        if (ordinaryOnly && kind!==0) continue;
        if (key.startsWith('large:') && kind===0 && !complex.canonicalOrdinary) continue; // Prefer canonical ordinary rows unless the archive explicitly covers an identity gap.
        const month=date.slice(0,7).replace('-','');
        if (!window.has(month) || !includesExactMonth(month) || area<aptLivingMinimumArea || floor<=0) continue;
        const band=Math.floor(area);
        const group=month+'/'+band+'/'+kind;
        const sample=buckets.get(group) ?? {month,band,kind,count:0,peak:0};
        sample.count++;
        sample.peak=Math.max(sample.peak,price*aptLivingPriceArea/area);
        buckets.set(group,sample);
      }
      for (const {month,band,kind,count,peak} of buckets.values())
        supplements.push([complex.district,complex.dong,key,complex.name,month,band,kind,count,peak]);
    }
    if (reviewedSelection) {
      const archiveBuckets = new Set(references.map(({row})=>row[3]+'/'+row[2]));
      const salesBuckets = new Set(supplements.filter(row=>row[6]===0).map(row=>row[2]+'/'+row[4]+'/'+row[5]));
      for (const complex of reviewedTiers.complexes.filter(candidate=>
        'tier' in candidate ? candidate.tier===place.name : place.dongs.includes(candidate.dong))) {
        // These official trades cover complexes absent from the regular archive.
        // Prefer the canonical directory if it later adds the same K-apt identity.
        if (members.some(member=>member.id===complex.kaptId)) continue;
        const key='reference:'+complex.referenceId;
        if (rentalKeys.has(key)) continue;
        scopedTradeEvidence.set(key,complex);
        for (const [month,area,count,peak] of complex.rows) {
          if (typeof month!=='string' || typeof area!=='number' || typeof count!=='number' || typeof peak!=='number') continue;
          if (!window.has(month) || archiveBuckets.has(complex.referenceId+'/'+month) ||
              salesBuckets.has(key+'/'+month+'/'+area)) continue;
          supplements.push([place.district,complex.dong,key,complex.name,month,area,0,count,peak]);
        }
      }
    }
    const memberById=new Map(members.map(c=>[c.id,c]));
    const records = members.flatMap(complex => {
      const cleaned = excludeUnusuallyLowSales(complex.id, (feed.prices[complex.id] ?? []).filter(([date,area,price,floor])=>
        window.has(date.slice(0,7).replace('-',''))
          && !(exactTreatments.get('large:'+complex.id)?.has('ordinary') && includesExactMonth(date.slice(0,7).replace('-','')))
          && (!useWiryeArchive || !verifiedWiryeMonths.has(date.slice(0,7).replace('-',''))) && Number.isFinite(area) && area > 0 && area < 1000
          && Number.isSafeInteger(price) && price > 0 && floor > 0));
      return cleaned.map(([date,area,price])=>({complex,area,amount:price * aptLivingPriceArea / area,month:date.slice(0,7).replace('-','')}));
    });
    type ComplexStats = {key:string;complex?:T;name?:string;areas:Map<string,AreaStat>};
    const byComplex = new Map<string, ComplexStats>();
    const tradeMonths = new Map<string,Map<number,Set<string>>>();
    const gather = (key:string,band:SizeBand,sales:number,sum:number,complex?:T,name?:string,peak?:number,kind:AptTierTradeKind=0,month?:string) => {
      if (!sales) return;
      const entry = byComplex.get(key) ?? {key,complex,name,areas:new Map<string,AreaStat>()};
      const id = bandIdentity(band);
      const area = entry.areas.get(id) ?? {band,sales:0,sum:0};
      area.sales+=sales;
      area.sum+=sum;
      if (peak!==undefined && Number.isFinite(peak) && peak>0) {
        if (peak>(area.peak ?? 0) || (peak===area.peak && kind<(area.peakKind ?? 0))) {
          area.peak=peak;
          area.peakKind=kind;
        }
        area.peakSales=(area.peakSales ?? 0)+sales;
        if (ordinaryOnly && month) {
          const types = tradeMonths.get(key) ?? new Map<number,Set<string>>();
          const dates = types.get(band.minimum) ?? new Set<string>();
          dates.add(month);
          types.set(band.minimum,dates);
          tradeMonths.set(key,types);
        }
      }
      entry.areas.set(id,area);
      byComplex.set(key,entry);
    };
    for (const {complex,amount,area,month} of records) {
      const floor = Math.floor(area);
      gather('large:'+complex.id,{minimum:floor,maximum:floor+1},1,amount,complex,undefined,amount,0,month);
    }
    let missingReferencePeaks=0;
    for (const {row:[,,month,identity,buckets,,name,otherBands],index} of references) {
      const packed=feed.referencePeaks?.[index] ?? [];
      const peaks=new Map<number,number>();
      for (let i=0;i+1<packed.length;i+=2) peaks.set(packed[i],packed[i+1]);
      const verifiedPeak=(band:number,count:number,sum:number) => {
        const value=count===1 ? sum : peaks.get(band);
        const valid=value!==undefined && Number.isFinite(value) && value>0 && value>=sum/count-0.00001 && value<=sum+0.00001;
        if (band>=aptLivingMinimumArea && count>0 && !valid) missingReferencePeaks+=count;
        return valid ? value : undefined;
      };
      const key='reference:'+identity;
      for (const [i,band] of [band59,band84].entries()) {
        const [count,sum] = buckets[i] ?? [0,0];
        gather(key,band,count,sum,undefined,name,verifiedPeak(band.minimum,count,sum),0,month);
      }
      for (const [area,count,sum] of otherBands ?? []) {
        if (Number.isInteger(area) && area>=0 && area<1000 && area!==59 && area!==84)
          gather(key,{minimum:area,maximum:area+1},count,sum,undefined,name,verifiedPeak(area,count,sum),0,month);
      }
      if (!otherBands) {
        // Backward-compatible: older sources can attest only to a combined range.
        const [count,sum] = buckets[2] ?? [0,0];
        gather(key,{minimum:60,maximum:84},count,sum,undefined,name);
        missingReferencePeaks+=count;
      }
    }
    for (const [,,key,name,month,area,kind,count,peak] of supplements) {
      if (area<aptLivingMinimumArea || area>=1000 || !Number.isInteger(area) || !Number.isSafeInteger(count) || count<1 || !Number.isFinite(peak) || peak<=0 || ![0,1,2].includes(kind)) continue;
      gather(key,{minimum:area,maximum:area+1},count,peak*count,memberById.get(key.slice(6)),name,peak,kind,month);
    }
    const stock=feed.officialStock;
    const highest=feed.priceBasis==='highest-unit-price';
    const diagnostic=new Map<string,ReturnType<typeof aptStockSample> & {peak?:number;peakKind?:AptTierTradeKind}>();
    if (stock || highest) {
      // Keep all mapped large complexes, even without any market rows. Include
      // small references observed in the window and the explicit Yongsan targets.
      for (const complex of members) {
        const key='large:'+complex.id;
        if (!byComplex.has(key)) byComplex.set(key,{key,complex,areas:new Map()});
      }
      for (const {row:[,,,id,,,name]} of references) {
        const key='reference:'+id;
        if (!byComplex.has(key)) byComplex.set(key,{key,name,areas:new Map()});
      }
      if (place.name==='한강로') for (const t of yongsanTargets) {
        const key=t.aptId ? 'large:'+t.aptId : 'reference:'+t.referenceId;
        if (!rentalKeys.has(key) && !byComplex.has(key)) byComplex.set(key,{key,name:t.name,areas:new Map()});
      }
    }
    type Candidate=ComplexStats & AreaStat & {areaSource:'official'|'reviewed'|'sales';representativeHomes?:number};
    const registeredHomes=(entry:ComplexStats) => {
      const [category,id]=entry.key.split(':');
      const raw=category==='large' ? entry.complex?.homes ?? stock?.large[id]?.[3]
        : feed.referenceHouseholds?.[id] ?? stock?.reference[id]?.[3] ?? scopedTradeEvidence.get(entry.key)?.homes;
      return typeof raw==='number' && Number.isSafeInteger(raw) && raw>0 ? raw : undefined;
    };
    const minimumHouseholds=feed.minimumHouseholds ?? 0;
    const excludedBySize={belowMinimum:0,unknown:0};
    const comparisonName = (row: ComplexStats) =>
      (row.complex?.id ? tierDisplayNames[row.complex.id] : undefined) ?? row.complex?.name ?? row.name ?? '참고 단지';
    const comparisonLocation = (row: ComplexStats): AptTierRepresentativeLocation => {
      const point = row.complex?.coordinates ?? scopedTradeEvidence.get(row.key)?.coordinates ??
        referencePoints.get(row.key) ?? feed.representativeLocations?.[row.key];
      return { id:row.complex?.id, sourceKey:row.key, name:comparisonName(row), homes:registeredHomes(row),
        coordinates:isAptPoint(point) ? point : undefined };
    };
    const allCandidates = [...byComplex.values()].flatMap<Candidate>(entry=>{
      if (rentalKeys.has(entry.key) || feed.isRentalRepresentative?.(place.name, comparisonLocation(entry)) ||
          reviewedSelection?.exclude?.includes(entry.key) ||
          (reviewedSelection?.only && !reviewedSelection.only.includes(entry.key))) return [];
      if (minimumHouseholds>0) {
        const homes=registeredHomes(entry);
        if (homes===undefined) {excludedBySize.unknown++;return [];}
        // An owner-selected complex uses its actual household count below the default floor.
        if (homes<minimumHouseholds && !reviewedSelection?.householdExceptions?.includes(entry.key)) {excludedBySize.belowMinimum++;return [];}
      }
      if (stock || highest) {
        const [category,id]=entry.key.split(':');
        const houseCounts= category==='large' ? stock?.large[id] : stock?.reference[id];
        const check=highest ? aptHighestUnitPriceSample([...entry.areas.values()],houseCounts)
          : aptStockSample([...entry.areas.values()],houseCounts);
        diagnostic.set(entry.key,check);
        if (check.status!=='eligible' || !check.representativeArea) return [];
        return [{...entry,band:check.representativeArea,sales:check.sales,sum:check.sum,peak:'peak' in check ? check.peak as number | undefined : undefined,peakKind:'peakKind' in check ? check.peakKind as AptTierTradeKind | undefined : undefined,
          areaSource: highest && !check.homes ? 'sales' as const : 'official' as const,representativeHomes:check.homes}];
      }
      const primary = chooseAptRepresentativeArea([...entry.areas.values()],entry.complex?.id ? reviewedRepresentative[entry.complex.id] : undefined);
      return primary ? [{...entry,...primary,representativeHomes:undefined}] : [];
    });
    const unit=(row:Candidate)=>highest ? row.peak! : row.sum/row.sales;
    allCandidates.sort((a,b)=>unit(b)-unit(a) || (highest ? (registeredHomes(b) ?? 0)-(registeredHomes(a) ?? 0) : 0) || b.sales-a.sales || a.key.localeCompare(b.key));
    // Check the displayed centers, not just each candidate's distance to an area
    // center. Two complexes within 2 km of the center can be 4 km apart.
    const pointFor = (location: AptTierRepresentativeLocation) =>
      feed.resolveRepresentativeLocation?.(place.name, location) ?? location.coordinates;
    const locations = new Map(allCandidates.map(row => {
      const location = comparisonLocation(row);
      return [row.key, pointFor(location)] as const;
    }));
    const separation = feed.representativeSeparationMetres;
    const nearby = (point: [number, number] | undefined) => separation === undefined ||
      (isAptPoint(point) && centersUsed.every(previous => aptLivingDistance(point, previous) <= separation));
    const preferredGroups=reviewedSelection?.include ?? [];
    const groupOf = (candidate: Candidate) => preferredGroups.findIndex(keys => keys.includes(candidate.key));
    const ordered = [...allCandidates].sort((a,b) => {
      const order = (row: Candidate) => groupOf(row)<0 ? preferredGroups.length : groupOf(row);
      return order(a)-order(b);
    });
    const selectedKeys = new Set<string>();
    const selectionNeedsMatching = feed.representativePriceRatio !== undefined || feed.representativeHouseholdRatio !== undefined;
    if (selectionNeedsMatching) {
      const located = ordered.filter(row => separation === undefined || isAptPoint(locations.get(row.key)));
      const group = largestComparableGroup(located, (a, b) => {
        const aGroup = groupOf(a);
        const aPoint = locations.get(a.key), bPoint = locations.get(b.key);
        return (aGroup < 0 || aGroup !== groupOf(b))
          && (separation === undefined || (aPoint !== undefined && bPoint !== undefined &&
            aptLivingDistance(aPoint,bPoint) <= separation))
          && withinRepresentativeRatio(unit(a), unit(b), feed.representativePriceRatio)
          && withinRepresentativeRatio(registeredHomes(a), registeredHomes(b), feed.representativeHouseholdRatio);
      }, aptLivingRepresentativeLimit);
      for (const row of group) selectedKeys.add(row.key);
    }
    const selectedGroups = new Set<number>();
    const centersUsed: [number,number][] = [];
    let remaining = aptLivingRepresentativeLimit;
    const add = (candidate: Candidate) => {
      const point = locations.get(candidate.key);
      const group = groupOf(candidate);
      if (!remaining || !nearby(point) || selectedKeys.has(candidate.key) || (group>=0 && selectedGroups.has(group))) return false;
      selectedKeys.add(candidate.key);
      if (group>=0) selectedGroups.add(group);
      if (isAptPoint(point)) centersUsed.push(point);
      remaining--;
      return true;
    };
    // Keep reviewed unpriced projects visible only when they fit the same
    // cluster as the first priced representative. Their prices are never used.
    if (!selectionNeedsMatching) ordered.some(add);
    const unpricedRepresentatives = (selectionNeedsMatching ? [] : reviewedSelection?.unpricedRepresentatives ?? []).flatMap(item => {
      const location = {...item,id:item.marketId};
      const point = pointFor(location);
      if (!remaining || !nearby(point) || (item.marketId && rentalIds.has(item.marketId)) ||
          feed.isRentalRepresentative?.(place.name, location)) return [];
      if (isAptPoint(point)) centersUsed.push(point);
      remaining--;
      return [{...item, coordinates:point}];
    });
    if (!selectionNeedsMatching) ordered.forEach(add);
    const top=selectedKeys.size>=(place.minimumRepresentatives ?? 1)
      ? allCandidates.filter(entry=>selectedKeys.has(entry.key)) : [];
    const selectedTradeMonths = top.flatMap(entry=>[...tradeMonths.get(entry.key) ?? []].flatMap(([area,dates])=>
      area>=entry.band.minimum && area<entry.band.maximum ? [...dates] : [])).sort();
    const complexCount=top.length;
    const deals=top.reduce((n,row)=>n+row.sales,0);
    const small=top.filter(row=>!row.complex);
    const totalHomes=top.reduce((n,row)=>n+(registeredHomes(row) ?? 0),0);
    const missingHouseholds=feed.householdWeight ? top.filter(row=>registeredHomes(row)===undefined).length : 0;
    const weight=(row:Candidate)=>feed.householdWeight ? (registeredHomes(row) ?? 0)/totalHomes : 1/complexCount;
    const enoughComparisons=minimumHouseholds>0 ? complexCount>0 : complexCount===aptLivingRepresentativeLimit;
    const price=enoughComparisons && (highest || deals>=aptLivingPriceMinimum) && !missingHouseholds
      ? Math.round(top.reduce((n,row)=>n+unit(row)*weight(row),0)) : null;
    const samples=top.flatMap(row=>row.complex ? [{complex:row.complex,sales:row.sales,price:Math.round(unit(row))}] : []);
    const rankedComparisons=top.map(row=>{
      return {id:row.complex?.id, coordinates:locations.get(row.key),
        ...(feed.resolveRepresentativeLocation ? {sourceCoordinates:comparisonLocation(row).coordinates,sourceKey:row.key} : {}),
        name:comparisonName(row),
      sales:row.sales,price:Math.round(unit(row)),tradeKind:highest ? row.peakKind ?? 0 : undefined,homes:registeredHomes(row),weight:price!==null && feed.householdWeight ? weight(row) : undefined,representativeArea:row.band,areaSource:row.areaSource,representativeHomes:row.representativeHomes};
    });
    const byBand = (band:SizeBand) => top.filter(row=>bandIdentity(row.band)===bandIdentity(band));
    const coverageFor = (rows:typeof top) => [rows.length,rows.reduce((n,row)=>n+row.sales,0)];
    const standard = coverageFor(byBand(band59)), alternate = coverageFor(byBand(band84));
    const basis = price===null ? 'mixed' : standard[0]===top.length ? 'standard' : alternate[0]===top.length ? 'alternate' : 'mixed';
    const chosen = {samples,rankedComparisons,price,deals,referenceDeals:small.reduce((n,row)=>n+row.sales,0),
      complexCount,referenceComplexes:small.length,basis,areaBasis:top.length
        ? {minimum:Math.min(...top.map(r=>r.band.minimum)),maximum:Math.max(...top.map(r=>r.band.maximum))}
        : {minimum:0,maximum:0}};
    const estimated = chosen.price!==null && chosen.basis!=='standard';
    // Marker, not membership: only the representatives in the published price
    // calculation contribute. Unknown coordinates never pull the center away.
    const anchor = aptRepresentativeMedian(chosen.rankedComparisons)
      ?? (place.name==='가락' ? labelAnchors.가락 ?? null : centers[place.name] ?? null);
    const includedDongs = [...new Set([...members.map(c=>c.dong),...references.map(({row})=>row[1]),...supplements.map(r=>r[1])])]
      .sort((a,b)=>a.localeCompare(b,'ko'));
    const candidatesByKey = new Map(allCandidates.map(c=>[c.key,c]));
    const coverageByReason={eligible:0,sample_short:0,no_sales:0,type_unverified:0};
    const sampleExamples=[...diagnostic].flatMap(([key,check])=>{
      const entry=byComplex.get(key)!;
      const name=entry.complex?.name ?? entry.name;
      coverageByReason[check.status]++;
      return name && check.status==='sample_short' && check.representativeArea
        ? [{name,representativeArea:check.representativeArea,sales:check.sales,cleanSales:check.cleanSales}] : [];
    }).sort((a,b)=>b.sales-a.sales || b.cleanSales-a.cleanSales || a.name.localeCompare(b.name,'ko')).slice(0,3);
    const reviewedTargets = place.name==='한강로' ? yongsanTargets.map(t=>{
      const key=t.aptId ? 'large:'+t.aptId : 'reference:'+t.referenceId;
      const match=candidatesByKey.get(key);
      const check=diagnostic.get(key);
      const cleanSales=check?.cleanSales ?? [...(byComplex.get(key)?.areas.values() ?? [])].reduce((n,row)=>n+row.sales,0);
      return {name:t.name,homes:t.homes,sales:check?.sales ?? match?.sales ?? 0,cleanSales,
        representativeArea:check?.representativeArea ?? match?.band, status:check?.status ?? (minimumHouseholds>0 ? "excluded_by_households" as const : undefined),
        price:match ? Math.round(unit(match)) : null};
    }) : undefined;
    return {...place,...chosen,...(unpricedRepresentatives.length ? {unpricedRepresentatives} : {}),anchor,includedDongs,eligibleComplexes:members.length,candidateComplexes:allCandidates.length,reviewedTargets,excludedBySize,members,selectedTradeMonths,
      assessment:stock || highest ? {counts:coverageByReason,sampleExamples} : undefined,
      estimated,missingHouseholds,missingReferencePeaks:highest ? missingReferencePeaks : undefined,coverage:{standard,alternate,mixed:basis==='mixed' ? coverageFor(top) : null}};

  });
}

export const aptMetropolitanSaleWindowMonths=6;

const monthNumber=(month:string)=>Number(month.slice(0,4))*12+Number(month.slice(4))-1;

export function aptLivingPriceRows<T extends AptTierComplex>(feed: Feed<T>) {
  const months = [...new Set(feed.months)].sort();
  const metroMonths = feed.metropolitanRecentMonths ? months.slice(-feed.metropolitanRecentMonths) : months;
  const metroPlaces = aptReferenceLivingPlaces.filter(place=>metropolitanNames.has(place.name));
  const primaryRows = metroMonths.length===months.length
    ? aptLivingRowsInWindow(feed,aptReferenceLivingPlaces,months)
    : [...aptLivingRowsInWindow(feed,establishedLivingPlaces,months),...aptLivingRowsInWindow(feed,metroPlaces,metroMonths)];
  type TierRow = typeof primaryRows[number] & {fallbackPriceWindow?:{start:string;end:string}};
  const byPlace = new Map<string,TierRow>(primaryRows.map(row=>[row.name,row]));
  if (feed.olderMonths && months.length) {
    const missing = new Map(aptReferenceLivingPlaces.filter(place=>byPlace.get(place.name)?.price===null).map(place=>[place.name,place]));
    const archived = [...new Set([...months, ...feed.olderMonths])].sort().reverse();
    const firstEstablished = monthNumber(months[0]);
    const firstMetro = monthNumber(metroMonths[0]);
    for (const [places,first] of [[establishedLivingPlaces,firstEstablished],[metroPlaces,firstMetro]] as const) {
      // Keep successive calendar windows separate; do not combine distant peak prices.
      const windows = new Map<number,string[]>();
      for (const month of archived) {
        const index = monthNumber(month);
        if (index>=first) continue;
        const end = first - 1 - Math.floor((first - 1 - index)/aptMetropolitanSaleWindowMonths)*aptMetropolitanSaleWindowMonths;
        const bucket = windows.get(end) ?? [];
        bucket.push(month);
        windows.set(end,bucket);
      }
      for (const bucket of windows.values()) {
        const targets = places.filter(place=>missing.has(place.name));
        if (!targets.length) break;
        for (const row of aptLivingRowsInWindow(feed,targets,bucket,true)) {
          const start = row.selectedTradeMonths[0];
          const end = row.selectedTradeMonths.at(-1);
          if (row.price===null || !start || !end) continue;
          missing.delete(row.name);
          byPlace.set(row.name,{...row,fallbackPriceWindow:{start,end}});
        }
      }
    }
  }
  const rows = [...byPlace.values()].sort((a,b)=>(b.price ?? -1)-(a.price ?? -1) || a.name.localeCompare(b.name,'ko'));
  const areaRanks = aptLivingPriceRanks(rows);
  const ranked = rows.map(({members,selectedTradeMonths:_selectedTradeMonths,...row}) => {
    const score = row.name === aptLivingRankAnchor && row.price === null && !feed.minimumHouseholds
      ? 1 // Preserve the legacy demo's configured reference without scoring unknown recommendations.
      : areaRanks.get(row.name)?.rank ?? null;
    const assignedMembers = row.price !== null && score !== null ? members
      .map(({ id, name, homes }) => ({ id, name, homes }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }) || a.id.localeCompare(b.id)) : [];
    return { ...row, score, assignedMembers };
  });
  const highestScore = Math.max(1, ...ranked.map(row => row.score ?? 0));
  const recommendationTiers: AptRecommendationTiers = Object.fromEntries(ranked.flatMap(({ name, assignedMembers }) => {
    const ranks = areaRanks.get(name);
    return ranks ? assignedMembers.map(({ id }) => [id, { name, ...ranks }] as const) : [];
  }));
  return {months,rows:ranked,recommendationTiers,highestScore,representativeStockAsOf:feed.officialStock?.asOf,priceBasis:feed.priceBasis,
    representativeOrder:feed.priceBasis==='highest-unit-price' ? 'unit-price-then-households' as const : undefined,
    livingPriceWeight:feed.householdWeight ? 'households-100pct' as const : 'equal' as const,
    saleStatistic:feed.priceBasis==='highest-unit-price' ? 'highest-confirmed-sale' as const : undefined,
    minimumArea:feed.priceBasis==='highest-unit-price' ? aptLivingMinimumArea : undefined,
    minimumHouseholds:feed.minimumHouseholds,representativeLimit:aptLivingRepresentativeLimit,
    representativeSeparationMetres:feed.representativeSeparationMetres,
    representativePriceRatio:feed.representativePriceRatio,
    representativeHouseholdRatio:feed.representativeHouseholdRatio,
    minimumTypeSales:feed.priceBasis==='highest-unit-price' ? aptLivingTypeSaleMinimum : undefined};
}
export type AptLivingPriceResult = ReturnType<typeof aptLivingPriceRows<AptTierComplex>>;
export function hasAptTierRepresentatives(row: Pick<AptLivingPriceResult['rows'][number], 'rankedComparisons' | 'unpricedRepresentatives'>) {
  return row.rankedComparisons.length > 0 || (row.unpricedRepresentatives?.length ?? 0) > 0;
}

export function aptLivingPriceText(price: number | null) {
  if (price === null) return '표본 부족';
  return `${(Math.floor(price / 100) / 100).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:2})}억`;
}
