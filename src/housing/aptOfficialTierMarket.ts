import rankedOsmOutlines from './apt-map-outlines/market-ranked-dec21-osm.odbl.json';
import { aptRoadAddressFields } from './aptRoadAddressEvidence';
import { aptCatalogSchoolBoundaryGrade, type AptCatalogMapExtras } from './aptCatalogMapDetails';
import { aptCatalogHwaseong2027SchoolNotice } from './aptCatalogHwaseong2027SchoolNotice';
import { aptCatalogSeongnam2027SchoolNotice } from './aptCatalogSeongnam2027SchoolNotice';
import { aptCatalog2027SchoolNotice, aptCatalogJointSchoolNotice } from './aptCatalog2027SchoolNotice';
import ownerUiwangFollowup from './apt-map-outlines/market-reviewed-dec10-uiwang-followup.json';
import ownerSeoulMapLinks from './apt-map-outlines/market-reviewed-dec10-seoul-links.json';
import reviewedSingilMapLinks from './apt-map-outlines/market-reviewed-dec21-singil.json';
import ownerDeogeunAndAnyang from './apt-map-outlines/market-reviewed-dec10-deogeun-anyang.json';
import ownerSujiSeongbok from './apt-map-outlines/market-reviewed-dec10-suji-seongbok.json';
import rightsProjectRefs from './aptRightsProjectRefs.json';
import firstReviewedRefs from './apt-map-outlines/market-reviewed-dec09.json';
import followupReviewedRefs from './apt-map-outlines/market-reviewed-dec09-followup.json';
import ownerReviewedRefs from './apt-map-outlines/market-reviewed-dec09-user-tiers.json';
import additionalOwnerReviewedRefs from './apt-map-outlines/market-reviewed-dec09-owner-followup.json';
import ownerGyeonggiDec10 from './apt-map-outlines/market-reviewed-dec10-gyeonggi-reps.json';
import ownerSeoulDec10 from './apt-map-outlines/market-reviewed-dec10-seoul-reps.json';
import reviewedTierLinksDec20 from './apt-map-outlines/market-reviewed-dec20-tier-links.json';
const reviewedRefs={...ownerUiwangFollowup,...ownerSeoulMapLinks,...ownerDeogeunAndAnyang,...firstReviewedRefs,...followupReviewedRefs,...ownerReviewedRefs,...additionalOwnerReviewedRefs,...ownerGyeonggiDec10,...ownerSeoulDec10,...ownerSujiSeongbok};
import g0 from './apt-map-outlines/tier-vworld-dec08-01.json';
import g1 from './apt-map-outlines/tier-vworld-dec08-02.json';
import g2 from './apt-map-outlines/tier-vworld-dec08-03.json';
import g3 from './apt-map-outlines/tier-vworld-dec08-04.json';
import g4 from './apt-map-outlines/tier-vworld-dec08-05.json';
import g5 from './apt-map-outlines/tier-vworld-dec08-06.json';
import m0 from './apt-map-outlines/market-official-dec08-01.json';
import m1 from './apt-map-outlines/market-official-dec08-02.json';
import m2 from './apt-map-outlines/market-official-dec08-03.json';
import m3 from './apt-map-outlines/market-official-dec08-04.json';
import m4 from './apt-map-outlines/market-official-dec08-05.json';
import m5 from './apt-map-outlines/market-official-dec08-06.json';
import m6 from './apt-map-outlines/market-official-dec08-07.json';
import m7 from './apt-map-outlines/market-official-dec08-08.json';
import m8 from './apt-map-outlines/market-official-dec08-09.json';
import m9 from './apt-map-outlines/market-official-dec08-10.json';
import m10 from './apt-map-outlines/market-official-dec08-11.json';
import m11 from './apt-map-outlines/market-official-dec08-12.json';
import m12 from './apt-map-outlines/market-official-dec08-13.json';
import m13 from './apt-map-outlines/market-official-dec08-14.json';
import m14 from './apt-map-outlines/market-official-dec08-15.json';
import m15 from './apt-map-outlines/market-official-dec08-16.json';
import m16 from './apt-map-outlines/market-official-dec08-17.json';
import m17 from './apt-map-outlines/market-official-dec08-18.json';
import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import type { Sale } from './aptBudgetSales';
import { aptCatalogLocationGrades } from './aptCatalogFacts';
import { aptRankedStationExterior } from './aptRankedStationExterior';
import { aptRankedOfficialSchoolExterior } from './aptRankedOfficialSchoolExterior';
import { aptRankedSchoolCenter, aptRankedStationCenter, aptRankedStationComplexCenter, type SchoolCenter, type StationCenter } from './aptRankedCenterFallback';
import centerEvidence from './aptRankedCenterFallback.20261221.json';
import { aptRankedConstructionGrade } from './aptReviewedConstruction';
import { aptRankedSchoolDistanceFallback } from './aptRankedSchoolDistanceFallback';
import { aptRankedUiwangSchoolNotice } from './aptRankedUiwangSchoolNotice';
import recheckedSchoolBoundaries from './aptRankedSchoolBoundaryRecheck.20261221.odbl.json';
import { aptRankedJointSchool, type JointSchoolPoints } from './aptRankedJointSchool';
import jointSchoolPoints from './aptRankedJointSchool.20261221.json';

const stationCenters: Readonly<Partial<Record<string, StationCenter>>> = centerEvidence.station as Record<string, StationCenter>;
const schoolCenters: Readonly<Partial<Record<string, SchoolCenter>>> = {...recheckedSchoolBoundaries.records, ...centerEvidence.school} as Record<string, SchoolCenter>;
import { aptRankedSeongnamSchool } from './aptRankedSeongnamSchool';
import { applyAptPreoccupancyGrade } from './aptPreoccupancy';
import { applyAptApprovedPlanAccess } from './aptApprovedPlanAccess';
import { applyAptMarketSeoulTerrain } from './aptMarketSeoulTerrain';
import { reviewedAptNearEightGrade } from './aptSchoolProximity';
import { mixedTenureHouseholds, mixedTenureOwnershipId } from './aptMixedTenure';
import mixedSaleReview from './aptMixedSaleReview.20261222.json';
import mixedMap from './apt-map-outlines/market-mixed-tenure-dec09.json';
import pointMarket from './aptPointMarketHistory.20261209.json';
import addressMarket from './aptCatalogAddressHistory.20261222.json';
import addressCoverage from './aptCatalogAddressCoverage.json';
import seoulAddressCoverage from './aptCatalogSeoulAddressCoverage.json';
import tierAddressCoverage from './aptCatalogTierAddressCoverage.json';
import rechecked from './aptCatalogRecheckedAddressCoverage.json';
import parcelReview from './aptCatalogParcelAddressCoverage.json';
import recheckedSales from './aptRecheckedSales.20261222.json';
import parcelSales from './aptParcelSales.20261222.json';
import { aptCatalogMarketBackfill } from './aptMarketBackfill';
import bundangHaanReview from './aptTierBundangHaanReview.json';
import stationReviewsDec21 from './aptTierRepresentativeReviewDec21.json';
import metropolitanOutlines from './aptMetropolitanTierCatalogOutlines.json';

type PointMarket = {rows:Sale[];officialSince:string;officialThrough:string;historySource?:string};
// Seoul RTMS and Uiwang MOLIT apartment sales only. Match the corrected parcel,
// district, dong, normalized complex name and build year. Exclude direct and
// cancelled transactions, including duplicate tuples hidden by cancellations.
const pointMarketArchive = {...addressMarket,...recheckedSales,...parcelSales,...pointMarket} as unknown as Readonly<Partial<Record<string, PointMarket>>>;

type Point=[number,number];
export type AptNoticeSupply = {notice:string;bands:[area:number,min:number,max:number][]};
export type AptMarketRight = [date:string,area:number,price:number,floor:number,kind:'분양권'|'입주권'];
type Match={name:string; coordinates?: Point; homes?:number};
const geometries={...g0,...g1,...g2,...g3,...g4,...g5} as unknown as Readonly<Partial<Record<string,{coordinates:Point;outline:AptOutline}>>>;
const reviewedSalesById = new Map(bundangHaanReview.complexes.map((property) => [`catalog-${property.referenceId}`, property]));
const reviewedTierRecordsDec20 = Object.fromEntries(Object.entries(reviewedTierLinksDec20).map(([id, ref]) => {
  const property = reviewedSalesById.get(id);
  if (property?.name !== ref.name || property.homes !== ref.homes) return [id, ref] as const;
  const rows = property.rows.map(([date, area, price, floor]) => [date, area, price, floor] as Sale);
  return [id, { ...ref, rows }] as const;
}));
const stationArchiveOutlines = metropolitanOutlines as unknown as Readonly<Partial<Record<string,[Point,AptOutline,AptOutlineSource]>>>;
const reviewedStationMarket = Object.fromEntries(stationReviewsDec21.flatMap(review => {
  if (!review.market || !review.sales.length) return [];
  const { id, name, homes, district, dong, market } = review;
  const [lat, lng] = review.coordinates;
  const saved = stationArchiveOutlines[id];
  const archived = saved?.[0][0] === lat && saved[0][1] === lng ? saved : undefined;
  const outline = review.outline ?? archived?.[1];
  const outlineSource = review.outlineSource ?? archived?.[2];
  const rows = [...review.sales] as Sale[];
  const dates = rows.map(([date])=>date).sort();
  return [[id, { name, homes, district, dong, region:'경기', ...market, coordinates:[lat,lng], rows,
    outline, outlineSource, outlineReference:review.outlineReference,
    officialSince:dates[0], officialThrough:dates.at(-1)!,
  }]] as const;
}));
type ReviewedMapDetails = {floorAreaRatio?:number;coverageRatio?:number;parkingPerHome?:number;rentalShare?:number};
const table={...reviewedStationMarket,...reviewedRefs,...reviewedTierRecordsDec20,...reviewedSingilMapLinks,...m0,...m1,...m2,...m3,...m4,...m5,...m6,...m7,...m8,...m9,...m10,...m11,...m12,...m13,...m14,...m15,...m16,...m17,...mixedMap} as unknown as Readonly<Partial<Record<string,{name:string;address:string;homes:number;coordinates:Point;approvalDate?:string|null;district?:string;dong?:string;region?:string;officialAptId?:string|null;officialSince:string;officialThrough:string;historyNote?:string|null;outline?:AptOutline;outlineSource?:AptOutlineSource;outlineReference?:string;rows:Sale[];rightsRows?:AptMarketRight[];rightsSource?:string;layoutSource?:string;layoutLabel?:string;recruitmentNotice?:string;hideMarketCoverage?:boolean;noticeSupply?:AptNoticeSupply;details?:ReviewedMapDetails;school?:NonNullable<AptCatalogMapExtras[1]>}>>>;
const tierLinks={"독산|독산주공14단지":{"id":"catalog-29e0f60d524ffece8a6c1605","coordinates":[37.4601188,126.8865685],"homes":840},"대치|대치아이파크":{"id":"catalog-022acec1ec5b41dcf5443cf7","coordinates":[37.494984,127.054583],"homes":768},"종로|경희궁자이3단지":{"id":"catalog-0308dd405ac56483572347af","coordinates":[37.568854929,126.965171094],"homes":589},"야탑|탑마을대우아파트":{"id":"catalog-06725136f7db14613c1632ef","coordinates":[37.406518,127.12121],"homes":654},"서판교|산운마을14단지경남아너스빌아파트":{"id":"catalog-1038496135c545adcf57f729","coordinates":[37.383846,127.072654],"homes":492},"일직|광명역푸르지오아파트":{"id":"catalog-148a6424fcd5684323df9661","coordinates":[37.414129,126.880235],"homes":640},"사당|래미안로이파크":{"id":"catalog-154e8ea3eb153754a761266a","coordinates":[37.487543,126.974222],"homes":668},"방화|마곡중앙하이츠아파트":{"id":"catalog-1839052fc54bfa19dd666c84","coordinates":[37.569791,126.80664],"homes":930},"구동탄|시범한빛마을한화꿈에그린":{"id":"catalog-18c3847a0058ca3b2d195f93","coordinates":[37.207648,127.067308],"homes":534},"상도|상도역롯데캐슬파크엘":{"id":"catalog-1916c46bb9f2a7f776bc6d75","coordinates":[37.500753,126.947169],"homes":950},"인덕원|인덕원숲속마을4단지":{"id":"catalog-1d0bf2b1c5c43e44331166c3","coordinates":[37.4012335,126.9842366],"homes":510},"녹번|힐스테이트녹번역":{"id":"catalog-1dad99426cc50deab3f90db1","coordinates":[37.59962,126.934656],"homes":879},"호계|의왕상록":{"id":"catalog-20171e3a1e432d783dc49288","coordinates":[37.3778901,126.9726183],"homes":447},"일직|광명역파크자이아파트":{"id":"catalog-223079372b32ea23086a7d9c","coordinates":[37.414681,126.88614],"homes":875},"당산|당산센트럴아이파크":{"id":"catalog-22472e05ee9dc58dbe43e373","coordinates":[37.529989,126.902757],"homes":802},"흑석|흑석한강푸르지오":{"id":"catalog-231d66cf37f413c2d51745f7","coordinates":[37.503001,126.965372],"homes":863},"여의도|브라이튼여의도":{"id":"catalog-2fdf0cdd5fcf5096759c04dc","coordinates":[37.524151,126.929896],"homes":454},"성복|성복역 롯데캐슬파크나인아파트":{"id":"catalog-339a5bb7f01d775aa9635a28","coordinates":[37.31124,127.074643],"homes":534},"이매|이매촌청구":{"id":"catalog-34ab74455c5a68975a382c54","coordinates":[37.39242,127.126863],"homes":710},"녹번|힐스테이트녹번":{"id":"catalog-34d03df2c5526c987fce3200","coordinates":[37.601971055,126.935863683],"homes":952},"인덕원|인덕원삼호":{"id":"catalog-35698bbd1e40feca6acdfe99","coordinates":[37.3968204,126.981052],"homes":684},"구성남|산성역자이푸르지오3단지":{"id":"catalog-363f79b7db6549153033b23d","coordinates":[37.449552,127.15176],"homes":840},"노량진|래미안트윈파크":{"id":"catalog-36df16335fbc1e1cb613239a","coordinates":[37.513688,126.951416],"homes":523},"마곡|마곡엠밸리8단지":{"id":"catalog-3a6738d98907704b44224393","coordinates":[37.563757,126.819535],"homes":531},"철산|광명푸르지오":{"id":"catalog-3ac78c0173156170c9f957ef","coordinates":[37.473307,126.863797],"homes":426},"연신내|북한산현대홈타운":{"id":"catalog-3c52641af5fb62f9ebdca293","coordinates":[37.61212,126.935056],"homes":662},"이매|이매촌삼환":{"id":"catalog-3ef9ad13b11e28dc617bc8b5","coordinates":[37.404438,127.126803],"homes":572},"압구정|미성2차":{"id":"catalog-41841e89aed422deb3836011","coordinates":[37.52357,127.01943],"homes":911},"당산|당산현대5차":{"id":"catalog-46e0354611e4826a8c92a141","coordinates":[37.529647,126.900834],"homes":976},"이매|이매촌진흥":{"id":"catalog-485a9785cf22ce370652f5bf","coordinates":[37.396078,127.126692],"homes":828},"가양|한강타운":{"id":"catalog-4b155f007fbd318df1eae273","coordinates":[37.571401,126.844997],"homes":990},"산본|e편한세상금정역에코센트럴":{"id":"catalog-4cb021ec90beed51d508a5bb","coordinates":[37.3660646,126.9377706],"homes":677},"거여·마천|거여4단지":{"id":"catalog-4e4fd8591d77bf1a60579fc8","coordinates":[37.489247,127.143835],"homes":546},"천호|그란츠리버파크":{"id":"catalog-51e83fbe3b4d4fd840dc5c9b","coordinates":[37.5367127,127.1283206],"homes":407},"광교|힐스테이트광교아파트":{"id":"catalog-51fdc9d261c385f582d6ae16","coordinates":[37.285515,127.064175],"homes":928},"영통|그대가프리미어":{"id":"catalog-53dad14d0562a4f68b302333","coordinates":[37.244365,127.054557],"homes":602},"잠원|아크로리버뷰신반포":{"id":"catalog-5d74e47161b6e725d8e9cf50","coordinates":[37.513555,127.006052],"homes":595},"광교|광교센트럴뷰아파트":{"id":"catalog-5d8470606313aaf6fafed89a","coordinates":[37.289045,127.058977],"homes":701},"구동탄|솔빛마을신도브래뉴":{"id":"catalog-5e40fc484ca774c66b0e045a","coordinates":[37.196408,127.07528],"homes":584},"청담|청담자이":{"id":"catalog-6141e06d2a6a12de9c905eae","coordinates":[37.523607,127.057214],"homes":708},"봉천|관악동부센트레빌":{"id":"catalog-61a0011004d5d8fff4a4f235","coordinates":[37.487179,126.951485],"homes":487},"답십리|청계한신휴플러스":{"id":"catalog-65fbce84c68c2779a93d7b1d","coordinates":[37.572668,127.046167],"homes":725},"홍제|북한산두산위브":{"id":"catalog-6721714fa666fb74ace10503","coordinates":[37.598029,126.945723],"homes":497},"거여·마천|거여5단지":{"id":"catalog-67b5201a85a883c0960d8c04","coordinates":[37.488897,127.145322],"homes":605},"천호|래미안강동팰리스":{"id":"catalog-67ff1c1902a78a8e0ac4f7c0","coordinates":[37.537256,127.131431],"homes":999},"당산|당산푸르지오":{"id":"catalog-69d02c8104ad90b899404126","coordinates":[37.53011,126.906422],"homes":538},"연신내|불광롯데캐슬":{"id":"catalog-6a96ff690620a8e0087fd06d","coordinates":[37.61308,126.932476],"homes":488},"인덕원|인덕원센트럴푸르지오":{"id":"catalog-6a9f44928cffce96dd0b34b5","coordinates":[37.3934272,126.9816124],"homes":408},"금호|힐스테이트서울숲리버":{"id":"catalog-6b173e7bb200a0ff5c7fc161","coordinates":[37.546449,127.025766],"homes":606},"가양|강서한강자이":{"id":"catalog-6d35718133dac6e818236b7d","coordinates":[37.566471,126.848125],"homes":790},"성수|트리마제":{"id":"catalog-721dfd9c30c5dac200a7a295","coordinates":[37.538534,127.044437],"homes":688},"우면|서초호반써밋":{"id":"catalog-7422d6f2687181382cd26609","coordinates":[37.4564764,127.0132853],"homes":550},"일원|한솔마을":{"id":"catalog-7442b20dad0737218db7df6a","coordinates":[37.481999,127.07676],"homes":570},"죽전|현암마을동성2차":{"id":"catalog-76fa049172b1fdc2d48cd749","coordinates":[37.32913,127.109879],"homes":838},"산본|백두동성":{"id":"catalog-7a97960c690b472cd9ca96f7","coordinates":[37.3639874,126.9216863],"homes":460},"독산|금천현대":{"id":"catalog-7d13bdf12c242770f87bf423","coordinates":[37.4622731,126.8903796],"homes":996},"고등|판교밸리 호반써밋":{"id":"catalog-7f81596b40234136a609a91a","coordinates":[37.428506,127.096327],"homes":768},"자곡|강남자곡아이파크":{"id":"catalog-842acfbbdbad10ea6625bf00","coordinates":[37.474095,127.101704],"homes":716},"성복|우남퍼스트빌":{"id":"catalog-88d27fbbb2b56884d16496bb","coordinates":[37.320115,127.080297],"homes":962},"광장|광장힐스테이트":{"id":"catalog-892d423f2f697a31a67a2d63","coordinates":[37.543184,127.099574],"homes":453},"덕은|DMC한강자이더헤리티지":{"id":"catalog-8c25e605e08734a772babf0b","coordinates":[37.5806061,126.8607016],"homes":620},"우면|호반써밋서초파크":{"id":"catalog-8cd0cdce4f5b0cac22f79d90","coordinates":[37.457893479,127.023255862],"homes":424},"영통|영통아이파크캐슬3단지아파트":{"id":"catalog-90b4e8c79f021b82f94d0020","coordinates":[37.240286,127.041371],"homes":664},"금호|서울숲푸르지오":{"id":"catalog-9526f2b22cb93c57ca270f75","coordinates":[37.544936,127.022187],"homes":888},"일원|상록수":{"id":"catalog-97735913f4ecd57db8a8da45","coordinates":[37.481852,127.081046],"homes":740},"산본|산본이편한세상센트럴파크":{"id":"catalog-9933de7ecd7a0f4ae2dd34c1","coordinates":[37.364551,126.929],"homes":525},"북아현|신촌럭키":{"id":"catalog-9b17ced866d082309d2f3cfd","coordinates":[37.559523,126.947963],"homes":855},"마포|한강밤섬자이":{"id":"catalog-9e7c69413f7f46664d541546","coordinates":[37.5448541,126.9281273],"homes":488},"동판교|백현마을5단지(주공)":{"id":"catalog-9ed99a8655b7f7606ad150c9","coordinates":[37.38997,127.111968],"homes":584},"사당|이수힐스테이트":{"id":"catalog-a236ac0dffdb808820d4232e","coordinates":[37.494215,126.980163],"homes":680},"고등|판교밸리 제일풍경채":{"id":"catalog-a366663a8276ef94d810ca74","coordinates":[37.427257,127.099231],"homes":543},"신동탄|동탄역 린스트라우스":{"id":"catalog-a4e53e69ede680c54a207493","coordinates":[37.196247,127.097383],"homes":617},"구동탄|시범다은마을우남퍼스트빌":{"id":"catalog-a77e9bb1aa1177f369a66bde","coordinates":[37.200048,127.066406],"homes":610},"잠원|신반포자이":{"id":"catalog-a7caad5bc6e9b1b0a2c02058","coordinates":[37.510878519,127.008290077],"homes":607},"성수|강변건영아파트":{"id":"catalog-a7d996e38ff0499d2827a609","coordinates":[37.54037,127.045108],"homes":580},"동판교|판교알파리움2단지":{"id":"catalog-a8afbd8fbee1fee5b08a5e18","coordinates":[37.393589,127.108439],"homes":514},"신정|호반써밋목동":{"id":"catalog-aaaa54d1bc7995c8c0ac4e8f","coordinates":[37.51643,126.852912],"homes":407},"상도|상도푸르지오클라베뉴":{"id":"catalog-aecf06461efb62b6673357ab","coordinates":[37.4981623,126.9394804],"homes":771},"염창|강변힐스테이트":{"id":"catalog-aee6aa033759fe24ad57a2a2","coordinates":[37.550923,126.87409],"homes":417},"광교|광교아이파크아파트":{"id":"catalog-af3d65ad283614a90250bf81","coordinates":[37.273727,127.060945],"homes":958},"홍제|홍제삼성래미안":{"id":"catalog-af471889833315ca254cf9c2","coordinates":[37.578448,126.950856],"homes":474},"가양|가양강나루현대":{"id":"catalog-b0d0a5faedfe9bca411c5e37","coordinates":[37.560769,126.856966],"homes":642},"역삼|역삼푸르지오":{"id":"catalog-b164f6e2cc226078c2fc2b20","coordinates":[37.497529,127.046066],"homes":738},"내손|래미안에버하임":{"id":"catalog-b242d3948e965726e6287b16","coordinates":[37.3881735,126.9770368],"homes":696},"동판교|판교푸르지오그랑블":{"id":"catalog-b5e2d5e0eff83791a6439669","coordinates":[37.393312,127.114965],"homes":948},"성수|서울숲힐스테이트":{"id":"catalog-ba85d020d0665b971dbf9884","coordinates":[37.541238,127.052153],"homes":445},"서초|래미안서초에스티지":{"id":"catalog-be3459ffffbd6bd7d19cd586","coordinates":[37.49279,127.025173],"homes":421},"죽전|죽전퍼스트하임":{"id":"catalog-be6c807b8e8b78441baccc9b","coordinates":[37.329835,127.114286],"homes":480},"마포|마포자이":{"id":"catalog-be7753b48518f0977bf97827","coordinates":[37.543329,126.945191],"homes":534},"보문|보문리슈빌하우트":{"id":"catalog-bfc52d7f45a1f6eceeb5a681","coordinates":[37.587191,127.019614],"homes":465},"마포|래미안 웰스트림":{"id":"catalog-c4901254e5eab4e1031984c1","coordinates":[37.5433497,126.9354096],"homes":773},"동판교|판교 알파리움1단지":{"id":"catalog-c7544eac20fb20c346187d09","coordinates":[37.395525,127.108187],"homes":417},"가양|가양우성":{"id":"catalog-c8a6b14107b2d8c0eae10208","coordinates":[37.562351,126.854254],"homes":414},"흑석|흑석한강센트레빌":{"id":"catalog-c95eb2be5ffe1bd1ffd06bed","coordinates":[37.50622,126.965281],"homes":655},"독산|e편한세상독산더타워아파트":{"id":"catalog-c96b989b40f87750062b7fa9","coordinates":[37.465826,126.896182],"homes":432},"구동탄|솔빛마을쌍용예가":{"id":"catalog-ccc3bad252e374e230e41690","coordinates":[37.194743,127.072254],"homes":938},"보문|종로센트레빌":{"id":"catalog-d03ee9a530e60e14b839f3f5","coordinates":[37.580983,127.015931],"homes":416},"구동탄|솔빛마을서해그랑블":{"id":"catalog-d29f84bc11f780a77d5dc5a8","coordinates":[37.197602,127.070337],"homes":727},"죽전|용인죽전동부센트레빌":{"id":"catalog-d35b52cc764d974aa408cd27","coordinates":[37.330421,127.124889],"homes":536},"잠원|반포센트럴자이":{"id":"catalog-d9ab675f3ab0ee2acce2c16f","coordinates":[37.507069,127.001701],"homes":757},"산본|백두극동":{"id":"catalog-db14c5b23f7c83ff4d3869a4","coordinates":[37.3632089,126.9231866],"homes":472},"자곡|강남엘에이치1단지":{"id":"catalog-db5aea5ea0fa79e17248dbe3","coordinates":[37.466673,127.103038],"homes":809},"철산|철산센트럴푸르지오":{"id":"catalog-dff26b1009bb70c593983e5f","coordinates":[37.472272,126.866651],"homes":798},"오리|까치마을2단지주공아파트":{"id":"catalog-e15a6d39f857a8318bb46fae","coordinates":[37.34755,127.11728],"homes":768},"고등|판교밸리포레자이":{"id":"catalog-e2ddd16e3b4100c1e81c079a","coordinates":[37.430461,127.095853],"homes":603},"구성남|신흥역하늘채랜더스원3단지":{"id":"catalog-e30fda3b1d3b4dc050eceb2f","coordinates":[37.440722,127.151553],"homes":400},"서초|서초교대e편한세상":{"id":"catalog-e358b731595a05205fa061ed","coordinates":[37.496446,127.01664],"homes":435},"아현|공덕자이":{"id":"catalog-e7f98fc8d9562c9ed7f49bcb","coordinates":[37.553826,126.957785],"homes":963},"신동탄|동탄역 반도유보라 아이비파크7.0 아파트":{"id":"catalog-eb4e71791459f42194d2d62e","coordinates":[37.202764,127.089067],"homes":710},"청량리|래미안 허브리츠":{"id":"catalog-ecaa883ba81916896d1fa94a","coordinates":[37.5755,127.035661],"homes":844},"서판교|산운마을11단지판교포레라움아파트":{"id":"catalog-ed78c49d69c46d7835adb94c","coordinates":[37.388953,127.074152],"homes":504},"동판교|봇들마을7단지":{"id":"catalog-f18b53877dc3747472872049","coordinates":[37.397307,127.115375],"homes":585},"홍제|북한산더샵":{"id":"catalog-f19b8c2e66b4817688cb3b7b","coordinates":[37.594565,126.941172],"homes":552},"이촌|LG한강자이":{"id":"catalog-fa9336b6ef61283292c3380d","coordinates":[37.519967,126.971107],"homes":656},"연신내|북한산힐스테이트1차아파트":{"id":"catalog-ff3eb283f5c4103dc642f834","coordinates":[37.612602,126.937083],"homes":603}} as unknown as Readonly<Partial<Record<string,{id:string;coordinates:Point;homes:number}>>>;

const near=(a:Point|undefined,b:Point)=>!!a && Math.abs(a[0]-b[0])<.00025 && Math.abs(a[1]-b[1])<.00025;
const reviewedLinks = new Map(Object.entries({...reviewedRefs,...reviewedTierRecordsDec20}).map(([id, ref]) => [ref.tierArea + '|' + ref.name, {id, ...ref}]));
function reviewedTierReference(area: string, item: Match) {
  const ref = reviewedLinks.get(area + '|' + item.name);
  return ref && item.homes === ref.homes && near(item.coordinates, ref.tierAnchor as Point) ? ref.id : undefined;
}
export function officialAptTierBoundary(area:string, item:Match): {outline?:AptOutline; outlineSource:AptOutlineSource; coordinates?:Point; outlineReference?:string} | undefined {
  const verifiedId = reviewedTierReference(area,item);
  if (verifiedId) {
    const ref=table[verifiedId]!;
    if (ref.outline?.length) return {outline:ref.outline, outlineSource:ref.outlineSource ?? 'vworld' as const,
      coordinates:ref.coordinates, ...(ref.outlineReference ? {outlineReference:ref.outlineReference} : {})};
  }
  const found=geometries[area+'|'+item.name];
  if(!found || !near(item.coordinates,found.coordinates))return undefined;
  return {outline:found.outline,outlineSource:'vworld' as const};
}
export function aptCatalogMarketTierLink(area:string,item:Match) {
  const verifiedId = reviewedTierReference(area,item);
  if (verifiedId) return verifiedId;
  const found=tierLinks[area+'|'+item.name];
  return found && item.homes===found.homes && near(item.coordinates,found.coordinates) ? found.id : undefined;
}
const rightsRefs: Readonly<Partial<Record<string,{homes:number;tradeKind:number;href:string}>>> = rightsProjectRefs;
const explicitProjectHosts = new Set(['xi.co.kr','www.prugio.com','prugio.com','cleanup.seoul.go.kr',
  'seoulone-ipark.co.kr','www.poscoenc.co.kr','www.uiwang.go.kr','uw.skview.co.kr']);
export function aptVerifiedRightsProjectLink(area:string, item:Match & {tradeKind?:number}) {
  if (area==='답십리' && item.name==='성동자이리버뷰 (청계리버뷰자이)') return undefined;
  if (item.tradeKind !== 1 && item.tradeKind !== 2) return undefined;
  const ref = rightsRefs[area+'|'+item.name];
  if (!ref || item.homes!==ref.homes || item.tradeKind!==ref.tradeKind) return undefined;
  const url = new URL(ref.href);
  return url.protocol==='https:' && !url.username && !url.password && !url.port
    && explicitProjectHosts.has(url.hostname) ? url.href : undefined;
}
function catalogGrades(id:string, homes:number, approval:string|null, year:number, now:Date, name:string, address:string, coordinates:Point, outlineSource?: AptOutlineSource) {
  const grades = applyAptApprovedPlanAccess(
    applyAptPreoccupancyGrade(aptCatalogLocationGrades(homes,approval,year,name,id), id, approval),
    id, outlineSource,
  );
  const reviewed = reviewedAptNearEightGrade(id);
  return grades.map((grade, index) => index === 3 ? aptRankedConstructionGrade(grade, {id, name, homes, approvalDate:approval, address, coordinates, outlineSource}, now)
    : index === 4 ? applyAptMarketSeoulTerrain(grade, id, name, coordinates, {address,homes})
    : index === 5 && reviewed ? reviewed : grade);
}
export function aptCatalogMarketDirectory(now = new Date()) {
  const year = new Date(now.getTime() + 9 * 3_600_000).getUTCFullYear();
  return Object.entries(table).flatMap(([id,base])=>{
    if (!base) return [];
    const reviewed = Object.hasOwn(rankedOsmOutlines,id)
      ? (rankedOsmOutlines as unknown as Readonly<Partial<Record<string, {
        name:string;address:string;coordinates:Point;outline:AptOutline;
        outlineSource:'osm';outlineReference:string;
      }>>>)[id] : undefined;
    const value = reviewed && !base.outline?.length && base.name === reviewed.name && base.address === reviewed.address
      && base.coordinates[0] === reviewed.coordinates[0] && base.coordinates[1] === reviewed.coordinates[1]
      ? {...base,outline:reviewed.outline,outlineSource:reviewed.outlineSource,outlineReference:reviewed.outlineReference}
      : base;
    const mixed = mixedTenureHouseholds(id);
    const homes = mixed?.homes ?? value.homes;
    const addressFields = aptRoadAddressFields({id, name:value.name, address:value.address, homes});
    const schoolEnrollment2027 = aptCatalog2027SchoolNotice(id, value.address, homes, addressFields.roadAddress)
      ?? aptCatalogSeongnam2027SchoolNotice(id, value.name, value.address, homes)
      ?? aptCatalogHwaseong2027SchoolNotice(id, value.name, value.address, homes);
    const catalogJointSchool2027 = aptCatalogJointSchoolNotice(id, value.address, homes);
    const outlineSource = value.outline?.length ? value.outlineSource ?? 'vworld' : undefined;
    const grades = catalogGrades(id, homes, value.approvalDate ?? null, year, now, value.name, value.address, value.coordinates, value.outline?.length ? value.outlineSource : undefined);
    grades[1] = aptRankedStationExterior(grades[1], {id,address:value.address,coordinates:value.coordinates,outline:value.outline,outlineSource});
    const centerSite = {address:value.address, outline:value.outline, outlineSource, outlineReference:value.outlineReference};
    if (Object.hasOwn(stationCenters,id)) grades[1] = aptRankedStationCenter(grades[1], centerSite, stationCenters[id]);
    grades[1] = aptRankedStationComplexCenter(grades[1], {...centerSite, id, name:value.name, coordinates:value.coordinates});
    if (!catalogJointSchool2027) {
      grades[5] = aptRankedSeongnamSchool(grades[5], id, schoolEnrollment2027, value.outline, outlineSource);
      grades[5] = aptRankedOfficialSchoolExterior(grades[5], id, schoolEnrollment2027, value.outline, outlineSource);
      grades[5] = aptRankedUiwangSchoolNotice(grades[5], {...centerSite,id,name:value.name,coordinates:value.coordinates}, schoolEnrollment2027, now);
      if (Object.hasOwn(schoolCenters,id)) grades[5] = aptRankedSchoolCenter(grades[5], centerSite, schoolEnrollment2027, schoolCenters[id], now);
    }
    const jointPoints = jointSchoolPoints as Readonly<Partial<Record<string, JointSchoolPoints>>>;
    grades[5] = aptRankedJointSchool(grades[5], { ...centerSite, id, homes, coordinates:value.coordinates },
      schoolEnrollment2027, catalogJointSchool2027, Object.hasOwn(jointPoints,id) ? jointPoints[id] : undefined, now);
    grades[5] = aptRankedSchoolDistanceFallback(grades[5], {...centerSite,id,name:value.name,coordinates:value.coordinates}, schoolEnrollment2027, catalogJointSchool2027, now);
    if (value.school && !grades[5].source && grades[5].score == null) {
      grades[5] = aptCatalogSchoolBoundaryGrade(value.school) ?? grades[5];
    }
    const details = mixed ? {...value.details,rentalShare:100*mixed.rentalHomes/homes} : value.details;
    return [{
      id,name:value.name,address:value.address,homes,coordinates:value.coordinates,
      ...addressFields,
      ...(schoolEnrollment2027 ? {schoolEnrollment2027} : {}),
      ...(catalogJointSchool2027 ? {catalogJointSchool2027} : {}),
      ...(details ? {details} : {}),
      approvalDate:value.approvalDate,outline:value.outline,...(outlineSource ? {outlineSource} : {}),marketOnly:true,
      ...(value.outlineReference ? {outlineReference:value.outlineReference} : {}),
      grades,
      district:value.district ?? '',dong:value.dong ?? '',region:value.region ?? '',
    }];
  });
}
export function officialAptUnpricedPlan(id:string|undefined,name:string) {
  const item=id && Object.hasOwn(table,id) ? table[id] : undefined;
  if (!item || item.name!==name || item.approvalDate || item.rows.length || item.outlineSource!=='sales_plan' || !item.outline?.length) return undefined;
  return {coordinates:item.coordinates,outline:item.outline,outlineSource:item.outlineSource,outlineReference:item.outlineReference,supply:item.noticeSupply};
}
// OpenAPT counts the ownership and rental management offices separately.
// Only the ownership ID can supply sales for a combined map footprint.
export const mixedSaleChecks = Object.entries(mixedSaleReview).map(([id,check])=>{
  const site = Object.hasOwn(mixedMap,id) ? mixedMap[id as keyof typeof mixedMap] : undefined;
  const group = mixedTenureHouseholds(id);
  const verified = !!site && site.officialAptId===id && site.pnu===check.pnu &&
    site.approvalDate===check.approved && site.address===check.roadAddress && site.name===check.name &&
    mixedTenureOwnershipId(check.rentalId)===id && group?.homes===check.catalogHomes &&
    group.rentalHomes===check.rentalHomes && check.officialHomes+check.rentalHomes===site.homes;
  return {id,check,verified};
});
const mixedSales = new Map(mixedSaleChecks.map(({id,check,verified})=>[
  id, verified ? check.rows as unknown as Sale[] : [],
] as const));

function completeReviewedArchive(id:string,item:{rows:Sale[]}) {
  const reviewed=mixedSales.get(id);
  if (reviewed) return {rows:reviewed,officialSince:reviewed.at(-1)?.[0],officialThrough:reviewed[0]?.[0] ?? null};
  const saved=Object.hasOwn(aptCatalogMarketBackfill,id) ? aptCatalogMarketBackfill[id] : undefined;
  if (!saved || !item.rows.length || saved.rows.length<=item.rows.length) return undefined;
  const known=new Set(saved.rows.map(row=>row.join('|')));
  // Attaching a confirmed outline / tier link must not shorten a previously
  // published history. Use the older complete-span archive only if it contains
  // every matching recent sale, so no newest verification gets discarded.
  return item.rows.every(row=>known.has(row.join('|'))) ? saved : undefined;
}

export function aptCatalogMarketHistory(id:string) {
  const item=Object.hasOwn(table,id) ? table[id] : undefined;
  if(!item) {
    const saved: PointMarket | undefined = Object.hasOwn(pointMarketArchive,id) ? pointMarketArchive[id] :
      Object.hasOwn(aptCatalogMarketBackfill,id) ? aptCatalogMarketBackfill[id] : undefined;
    if (!saved && (Object.hasOwn(addressCoverage,id) || Object.hasOwn(tierAddressCoverage,id) ||
                   Object.hasOwn(seoulAddressCoverage,id) || Object.hasOwn(rechecked,id) ||
                   Object.hasOwn(parcelReview,id))) {
      return { rows:[] as Sale[], completeMonths:[], asks:[], officialSince:undefined, officialThrough:null, historySource:null,
        historyNote:'연결된 일반 매매 실거래가 없습니다.' };
    }
    if (!saved) return undefined;
    return {rows:saved.rows,officialSince:saved.officialSince,officialThrough:saved.officialThrough,
      completeMonths:[],asks:[],historySource:saved.historySource ?? 'https://rt.molit.go.kr/pt/xls/xls.do',
      historyNote:Object.hasOwn(parcelSales,id)
        ? '공개 실거래의 신고명과 주소를 대조하고, 차수가 혼재된 곳은 동·건축연도 등으로 구분했습니다. 해제·직거래 및 단지가 불분명한 거래는 제외했습니다.'
        : Object.hasOwn(addressMarket,id) || Object.hasOwn(recheckedSales,id)
        ? '단지명·지번·건축연도가 일치하는 중개거래만 표시합니다. 해제 거래는 제외했습니다.'
        : '국토부 실거래 공개자료를 단지 주소와 신고명으로 대조한 내역입니다.'};
  }
  const complete=completeReviewedArchive(id,item);
  return {rows:complete?.rows ?? item.rows,officialSince:complete?.officialSince ?? item.officialSince,officialThrough:complete?.officialThrough ?? item.officialThrough,
    completeMonths:[],asks:[],historySource:mixedSales.has(id)
      ? 'https://land.seoul.go.kr/land/rtms/transactionInfo.do' : 'https://rt.molit.go.kr/pt/xls/xls.do',
    ...(item.noticeSupply ? {noticeSupply:item.noticeSupply} : {}),
    ...(mixedSales.has(id) ? {historyNote:'서울시 신고자료에서 분양 세대의 중개매매를 확인했습니다. 임대 세대는 단지 규모에만 포함합니다.'}
      : item.historyNote ? {historyNote:item.historyNote} : {}),
    ...(item.hideMarketCoverage ? {hideMarketCoverage:true} : {}),
    ...(item.rightsRows?.length ? {rightsRows:item.rightsRows, rightsSource:item.rightsSource, layoutSource:item.layoutSource, layoutLabel:item.layoutLabel,recruitmentNotice:item.recruitmentNotice} : {})};
}

// Use the same saved, verified transactions as the catalog detail endpoint.
export const aptCatalogSavedMarketRows: Readonly<Record<string, Sale[]>> = Object.fromEntries(
  [...Object.entries(table),...Object.entries(pointMarketArchive)].flatMap(([id, item]) => item ? [[id, completeReviewedArchive(id,item)?.rows ?? item.rows] as const] : []),
);

/** The southern old component is the adjacent 힐스테이트녹번's verified cadastral footprint. */
export function cleanKnownAptOutlineOverlap(id:string,outline:AptOutline): AptOutline {
  if(id!=='A10027816' || outline.length!==2)return outline;
  const south=outline.filter(part=>part.every(ring=>ring.length>0 && ring.every(([lat])=>lat<37.603)));
  const north=outline.filter(part=>part.every(ring=>ring.length>0 && ring.every(([lat])=>lat>37.604)));
  return south.length===1 && north.length===1 ? north : outline;
}

