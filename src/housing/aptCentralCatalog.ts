import coast from './central/coastal/sources.json';
import { coastalStock, coastalSites, coastalDistricts } from './central/coastal';
import east from './central/30110.json';
import centre from './central/30140.json';
import west from './central/30170.json';
import yuseong from './central/30200.json';
import daedeok from './central/30230.json';
import sejong from './central/36110.json';
import references from './central/sites.odbl.json';
import sources from './central/sources.json';
import { aptBrandNameGrade } from './aptBrandNameGrade';
import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';
import { aptCatalogTerrainGrade } from './aptCatalogTerrain';
import type { AptRatioRow } from './aptMetricDisplay';
import type { AptMapReference } from './aptMapDisplay';
import type { Sale } from './aptBudgetSales';

export type CentralEvidence = {
  note?: string;
  ratioBasis?: string;
  rentalBasis?: string;
  rentalDenominator?: number;
  parkingDenominator?: number;
  ratioReference?: {label:string;ratios:[number|null,number|null];source:string}[];
};

type Entry = {
  evidence?: CentralEvidence;
  name: string; homes: number; lawd: string; district: string; dong: string; lots: string[];
  address: string; roadAddress: string; approvalDate: string; builder: string;
  tenure: '분양'|'임대'|'혼합'; rentalHomes: number|null; blocks: number; parking: number;
  ratios: [number|null,number|null]; coordinates: [number,number]; pointSource: string;
  sharedBuildings?: number[];
  sharedContract?: [name:string,firstBuilding:number,lastBuilding:number];
  housingType?: string; aliases?:string[]; searchAddresses?:string[]; areas?: [string,number][];
  relief: [number,number,number]; access: [string,string,number,string,string,number];
};
export function regionalCity(lawd:string) {
  if(lawd==='36110')return '세종';
  if(lawd.startsWith('26'))return '부산';
  if(lawd==='47111'||lawd==='47113')return '포항';
  if(lawd.startsWith('30'))return '대전';
  throw Error('APT_UNSUPPORTED_REGION');
}
export const centralDistricts = ['36110','30110','30140','30170','30200','30230',...coastalDistricts];
export const centralStock: Readonly<Record<string,Entry>> = Object.assign({},east,centre,west,yuseong,daedeok,sejong,coastalStock) as unknown as Record<string,Entry>;
const sites = Object.assign({},references,coastalSites) as unknown as Record<string,[string,string,[number,number][]]>;
const reliefSource = 'https://registry.opendata.aws/copernicus-dem/';
const credits = '© OpenStreetMap contributors · Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.';

function grades(id:string, entry:Entry, year:number):AptLocationGrade[] {
  const {name,approvalDate,homes,builder,access:[stop,station,distance,,school,metres],relief:[delta,count,buffer]}=entry;
  const source=sources.kapt.url;
  const age=year-Number(approvalDate.slice(0,4));
  const city=regionalCity(entry.lawd);
  const brt=city==='세종', bus=city==='포항';
  const busNodes:Record<string,string>=coast.pohang.extraOSMNodes;
  const origin='https://www.openstreetmap.org/node/'+(busNodes[stop]??stop);
  const busSource=coast.pohang.source;
  const stopReference=Object.hasOwn(coast.pohang.singleStops,stop)
    ? coast.pohang.stopSource.replace('{name}',encodeURIComponent(station)) : undefined;
  const service=brt?sources.brt:bus?busSource:city==='부산'?coast.metro:sources.metro;
  const terrain=aptCatalogTerrainGrade([delta,count],reliefSource);
  if(!terrain || count<30)throw Error('APT_INVALID_CENTRAL_RELIEF');
  const brand=aptBrandNameGrade(name,builder,id,approvalDate);
  return scoreAptLocation([
    {...brand,label:brand.label ?? '시공사 '+builder,source:brand.source || source},
    {grade:1,distanceBasis:'center',stationDistanceMetres:distance,
      label:(brt?'BRT · ':bus?'버스 · ':'')+station+' · 직선거리 '+Math.round(distance)+'m',
      source:stopReference??(brt||(bus&&!busNodes[stop])?service:origin),
      stationOfficialReference:service,
      summary:brt?'단지 대표점에서 세종 BRT 운행 노선의 가까운 정차지까지 측정했습니다. 일반차로 정류장도 포함합니다.'
        :bus?'단지 대표점과 포항 시내버스 정류장 간 직선거리입니다. 국토교통부 · © OpenStreetMap contributors'
        :city==='부산'?'단지 대표점에서 인근 도시철도·광역전철·경전철 출입구까지의 직선거리입니다. © OpenStreetMap contributors'
        :'단지 대표점에서 대전 1호선 출입구까지 직선거리 추정입니다. 연결 통로를 포함할 수 있습니다. © OpenStreetMap contributors'},
    {grade:1+[500,1000,1500,2000].filter(n=>homes>=n).length,label:homes.toLocaleString('ko-KR')+'세대',source},
    {grade:5-[5,10,15,25].filter(n=>age>n).length,label:approvalDate+' 사용승인 · '+age+'년 경과',source},
    {...terrain,label:'주변 고도차 '+delta+'m 추정',
      summary:'단지 내부 경사 미측정. 대표점 60~210m에서 지도상 건물과 주변 '+buffer+'m를 제외한 '+count+'개 지점의 표면고도 90·10백분위 차이입니다. '+credits},
    {grade:1,label:school+' · 직선거리 '+Math.round(metres)+'m',source:sources.school.source,
      distanceBasis:'center',schoolDistanceMetres:metres,schoolDistanceReference:'nearby-school',
      summary:'시내 인근 공립초와 단지 대표점 간 직선거리입니다. 실제 배정과 통학로는 미확인입니다.'},
  ],homes,age);
}

function centralRow(id:string,x:Entry,year:number) {
  const [floorAreaRatio,coverageRatio]=x.ratios;
  const region=({세종:'세종특별자치시',대전:'대전광역시',부산:'부산광역시',포항:'경상북도 포항시'} as const)[regionalCity(x.lawd)];
  const refs = x.evidence?.ratioReference;
  const ratios: AptRatioRow[] | undefined = refs?.map(({label, ratios: values}) => ({
    block: refs.length > 1 ? label.match(/\d+단지/)?.[0] : undefined, values,
  }));
  // Secondary addresses are for finder lookup only, never sale-name or parcel joins.
  const aliases=x.searchAddresses ? [...x.aliases??[],...x.searchAddresses] : x.aliases;
  const rentalShare=x.rentalHomes===null?undefined:100*x.rentalHomes/(x.evidence?.rentalDenominator??x.homes);
  return {id,name:x.name,homes:x.homes,address:x.address,roadAddress:x.roadAddress||undefined,
    region,district:x.district,dong:x.dong,coordinates:x.coordinates,approvalDate:x.approvalDate,
    marketOnly:true,unifiedGrades:true,grades:grades(id,x,year),
    central:{tenure:x.tenure,blocks:x.blocks,builder:x.builder,type:x.housingType,areas:x.areas,aliases,ratios},
    details:{rentalShare,parkingPerHome:x.parking>0?x.parking/(x.evidence?.parkingDenominator??x.homes):undefined,
      floorAreaRatio:floorAreaRatio??undefined,coverageRatio:coverageRatio??undefined}};
}
let cached:{year:number;rows:ReturnType<typeof centralRow>[]} | undefined;
export function centralDirectory(now=new Date()) {
  const year=new Date(now.getTime()+32400000).getUTCFullYear();
  if (cached?.year!==year) cached={year,rows:Object.entries(centralStock).map(([id,x])=>centralRow(id,x,year))};
  return cached.rows;
}
export function centralMapDirectory() {
  return centralDirectory().map(row=>{
    const site=sites[row.id];
    if(!site)return row;
    const mapReference:AptMapReference={source:'osm_residential',reference:'https://www.openstreetmap.org/'+site[0],polygons:[[site[2]]]};
    return {...row,mapReference};
  });
}

const clean=(s:string)=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'').replace(/아파트$/,'');
function lot(s:string) {
  const m=/^\s*(산?)\s*(\d+)(?:-(\d+))?\s*$/.exec(s);
  return m?m[1]+Number(m[2])+'-'+Number(m[3]||0):'';
}
function road(street:string,main:string,sub?:string) {
  return street&&Number(main)>0?clean(street)+'/'+Number(main)+'-'+Number(sub||0):'';
}
function streetKeys(s:string) {
  return s.split(',').flatMap(part=>{
    const m=/(\S+(?:로|길))\s+(\d+)(?:-(\d+))?(?=\s|$)/.exec(part.trim());
    return m?[road(m[1],m[2],m[3])]:[];
  });
}
type Trade=Record<string,string>;
const byNeighborhood=new Map<string,{id:string;x:Entry;roads:string[];names:string[];parcels:string[]}[]>();
for(const [id,x] of Object.entries(centralStock)){
  const key=x.lawd+'/'+clean(x.dong);
  const bucket=byNeighborhood.get(key)??[];
  bucket.push({id,x,roads:streetKeys(x.roadAddress),names:[x.name,...x.aliases??[]].map(clean),parcels:x.lots.map(lot)});
  byNeighborhood.set(key,bucket);
}

// Original block numbers used by the transaction register, scoped to the
// exact source locality, transaction name, year and K-apt identity only.
const originalBlocks=new Map<string,string>([
  ['26500|광안동|1340|드파인광안|2026','A10020002'],
  ['26440|강동동|가-|에코델타호반써밋스마트시티|2024','A10022696'],
  ['26440|강동동|가-|에코델타스마트시티수자인|2024','A10022541'],
  ['26440|강동동|BL-19|이편한세상에코델타센터포인트|2025','A10020649'],
  ['26440|강동동|BL-20|강서자이에코델타|2025','A10020645'],
  ['26440|강동동|가-|부산에코델타시티디에트르더퍼스트|2026','A10020020'],
  ['26440|강동동|가-|에코델타더베르힐|2026','A10020264'],
  ['47113|흥해읍이인리|BL-24-7|한화포레나포항|2024','A10022688'],
  ['47113|흥해읍이인리|BL-24-1|KTX포항역삼구트리니엔|2024','A10022747'],
  ['47111|동해면|가-131|포항코아루블루인시티|2018','A10026456'],
]);

// Match against the full address book, including rental records, before
// excluding rentals. Shared sites require a unique named management unit.
export function matchCentralTrade(lawd:string,r:Trade) {
  if(r.sggCd?.trim() && r.sggCd.trim()!==lawd)return;
  const block=originalBlocks.get([lawd,clean(r.umdNm),r.jibun?.trim(),r.aptNm?.trim(),r.buildYear?.trim()].join('|'));
  if(block){
    const x=centralStock[block];
    const street=road(r.roadNm,r.roadNmBonbun,r.roadNmBubun);
    return x && x.lawd===lawd && x.tenure!=='임대' && x.approvalDate.slice(0,4)===r.buildYear.trim() &&
      (!street||streetKeys(x.roadAddress).includes(street)) ? block : undefined;
  }
  const rows=byNeighborhood.get(lawd+'/'+clean(r.umdNm))??[];
  const parcel=lot(r.jibun), street=road(r.roadNm,r.roadNmBonbun,r.roadNmBubun),name=clean(r.aptNm);
  if(!name)return;
  const matches=rows.filter(c=>parcel&&c.parcels.includes(parcel));
  const atRoad=rows.filter(c=>street&&c.roads.includes(street));
  const candidates=matches.length?matches:atRoad;
  const building=/^(?:제\s*)?0*([1-9]\d*)\s*동?$/.exec(String(r.aptDong??'').trim());
  const accepted=candidates.filter(c=>{
    const shared=c.x.sharedContract;
    if(shared && clean(shared[0])===name) {
      if(!matches.includes(c) || !building) return false;
      // K-apt manages tower 1 at no. 37. The road-address register names
      // both towers at no. 43 (building 2623010400108510001047453).
      // The site address alone cannot distinguish the two management IDs.
      const daewonOne=c.id==='A61482801' && lawd==='26230' && clean(r.umdNm)==='범천동' &&
        parcel==='851-1' && street==='황령대로18번길/43-0' && Number(building[1])===1 &&
        Number(r.buildYear)===1984;
      if(street && !c.roads.includes(street) && !daewonOne)return false;
      if(c.x.sharedBuildings)return c.x.sharedBuildings.includes(Number(building[1]));
      return Number(building[1])>=shared[1] && Number(building[1])<=shared[2];
    }
    const named=c.names.includes(name);
    const sameYear=Number(c.x.approvalDate.slice(0,4))===Number(r.buildYear);
    // The 101 tower of Deokcheon 1 is listed under no. 74 in the
    // road-address register, alongside the 2xx towers of Deokcheon 2.
    // Its management parcel 802, tower, year, unit type and name must all
    // agree. No road-only or neighbouring rental match is allowed.
    if(atRoad.length&&!atRoad.includes(c)){
      return c.id==='A61682303' && lawd==='26320' && clean(r.umdNm)==='덕천동' &&
        parcel==='802-0' && name==='덕천주공1' && street==='덕천로/74-0' &&
        Number(building?.[1])===101 && Number(r.buildYear)===1991 &&
        [36.16,36.34].some(a=>Math.abs(a-Number(r.excluUseAr))<=0.005001);
    }
    if(candidates.length>1)return named;
    if(named)return true;
    // A different registered name can be accepted for coastal records only
    // with a unique, concordant full street address, parcel AND build year.
    if((lawd.startsWith('26')||lawd.startsWith('47')) && !shared && sameYear &&
        matches.length===1 && atRoad.length===1 && atRoad[0]===c) {
      const phase=(s:string)=>s.match(/(\d+)(?:단지|차|블록|BL)/i)?.[1];
      const a=phase(name), b=phase(clean(c.x.name));
      return !(a&&b&&a!==b) && !rows.some(other=>other!==c && other.names.includes(name));
    }
    if(!matches.length)return sameYear && (c.names.some(n=>n.length>=4 && (n.includes(name)||name.includes(n))) && name.length>=4);
    return sameYear && atRoad.length===1 && atRoad[0]===c &&
      c.names.some(n=>n.length>=4 && name.length>=4 && (n.includes(name)||name.includes(n)) &&
        (name.match(/\d+/g)??[]).join(',')===(n.match(/\d+/g)??[]).join(','));
  });
  if(accepted.length!==1 || accepted[0].x.tenure==='임대')return;
  return accepted[0].id;
}

export function projectCentralSales(lawd:string,month:string,rows:Trade[]) {
  const sales:Record<string,Sale[]>={},cancelled:Record<string,string[]>={};
  const seen=new Set<string>(),seenDirect=new Set<string>();
  const directReferences:Record<string,Sale[]>={};
  let direct=0, cancelledCount=0,unlinked=0;
  const directCounts:Record<string,number>={};
  for(const r of rows) {
    const id=matchCentralTrade(lawd,r);
    if(!id){unlinked++;continue;}
    const isDirect=r.dealingGbn?.trim()==='직거래';
    const date=String(r.dealYear)+'-'+String(r.dealMonth).padStart(2,'0')+'-'+String(r.dealDay).padStart(2,'0');
    const value:Sale=[date,Number(r.excluUseAr),Number(String(r.dealAmount).replace(/,/g,'')),Number(r.floor)];
    if(!/^20\d\d-\d\d-\d\d$/.test(date)||date.slice(0,7).replace('-','')!==month ||
      !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
      !Number.isFinite(value[1])||value[1]<=0||!Number.isSafeInteger(value[2])||value[2]<=0||
      !String(r.floor??'').trim()||!Number.isSafeInteger(value[3]))throw Error('MOLIT_INVALID_TRADE');
    const key=value.join('|');
    if(r.cdealDay?.replace(/[-\s]/g,'')||r.cdealType?.trim()==='O'){
      // A cancelled private deal must never suppress a brokered sale with the same fields.
      if(!isDirect)(cancelled[id]??=[]).push(key);
      cancelledCount++;continue;
    }
    if(isDirect){
      if(seenDirect.has(id+key))continue;
      seenDirect.add(id+key);direct++;
      directCounts[id]=(directCounts[id]??0)+1;
      (directReferences[id]??=[]).push(value);
      continue;
    }
    if(!seen.has(id+key)){(sales[id]??=[]).push(value);seen.add(id+key);}
  }
  // A different contract may survive a cancellation with identical projected fields.
  for(const [id,keys] of Object.entries(cancelled))cancelled[id]=keys.filter(k=>!seen.has(id+k));
  return {sales,cancelled,directCounts,directReferences,unresolved:[] as string[],direct:{},audit:{fetched:rows.length,active:seen.size,direct,cancelled:cancelledCount,unlinked}};
}
