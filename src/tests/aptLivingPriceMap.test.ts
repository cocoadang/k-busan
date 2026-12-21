import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { aptLivingAssignment, aptLivingCenters, aptLivingDistance, aptLivingRepresentativeSeparation, aptLivingRepresentativePriceRatio, aptLivingRepresentativeHouseholdRatio, aptLivingPriceColor, aptLivingPriceMonths, aptLivingPriceRanks, aptLivingPriceRows, aptMetropolitanSaleWindowMonths, aptRepresentativeMedian, aptLivingRankText, aptReferenceLivingPlaces, hasAptTierRepresentatives, type AptSmallReferenceRow, type AptTierVerifiedRow } from '../housing/aptLivingPriceMap';
import expansionComparables from '../housing/aptExpansionComparables.json';
import { areas as metropolitanAreas } from '../../ops/apt-flow-metropolitan-zones-20261209.json';
import type { Sale } from '../housing/aptBudgetSales';

const make=(id:string,district:string,dong:string)=>({id,name:id,district,dong,coordinates:[37.52,127.00] as [number,number]});
const trades=(area:number,price:number,count=2):Sale[]=>Array.from({length:count},(_,i)=>[
  `2026-11-${String(i+1).padStart(2,'0')}`,area,price,5,
]);
const zone=(prefix:string,district:string,dong:string)=>[0,1,2,3,4].map(i=>make(prefix+i,district,dong));
const month=['202611'];

test('sorts living areas by price with Apgujeong still serving as the rank anchor',()=>{
  assert.equal(new Set(aptReferenceLivingPlaces.map(x=>x.name)).size,107+metropolitanAreas.length);
  const keys=aptReferenceLivingPlaces.flatMap(p=>p.dongs.map(d=>p.district+'/'+d));
  assert.equal(new Set(keys).size,keys.length);
  const directory=[make('a','송파구','잠실동'),make('b','송파구','신천동'),make('c','강남구','압구정동')]
    .map(complex=>({...complex,homes:500}));
  const {rows}=aptLivingPriceRows({directory,prices:{a:trades(59,500000),b:trades(59,425000),c:trades(59,450000)},months:month,
    minimumHouseholds:400,priceBasis:'highest-unit-price',householdWeight:true});
  assert.deepEqual(rows.find(x=>x.name==='잠실')?.samples.map(x=>x.complex.id),['a']);
  assert.deepEqual(rows.find(x=>x.name==='신천')?.samples.map(x=>x.complex.id),['b']);
  assert.deepEqual(rows.slice(0,3).map(({name,price,score})=>[name,price,aptLivingRankText(score)]),[
    ['잠실',500000,'1.0'], ['압구정',450000,'1.0'], ['신천',425000,'1.1'],
  ]);
  const firstUnpriced = rows.findIndex(row=>row.price===null);
  assert.ok(firstUnpriced>=3 && rows.slice(firstUnpriced).every(row=>row.price===null));
});

test('uses distinct red and blue rank bands with readable text',()=>{
  const luminance = (hex:string) => {
    const [red,green,blue] = hex.slice(1).match(/.{2}/g)!.map(pair=>{
      const channel = Number.parseInt(pair,16)/255;
      return channel <= 0.04045 ? channel/12.92 : ((channel+0.055)/1.055)**2.4;
    });
    return 0.2126*red + 0.7152*green + 0.0722*blue;
  };
  const bands = [[1,1.4],[1.5,1.9],[2,2.4],[2.5,2.9],[3,3.4],[3.5,3.9],[4,4.4],
    [4.5,4.9],[5,5.9],[6,6.9]];
  const backgrounds = new Set<string>();
  for (const [start,end] of bands) {
    const {bg,fg} = aptLivingPriceColor(start);
    assert.deepEqual(aptLivingPriceColor(end),aptLivingPriceColor(start));
    assert.ok(!backgrounds.has(bg),`Distinct background for rank ${start}`);
    backgrounds.add(bg);
    const red = Number.parseInt(bg.slice(1,3),16);
    const blue = Number.parseInt(bg.slice(5,7),16);
    assert.ok(start < 3 ? red > blue : blue > red,`Color family for rank ${start}`);
    const foreground = luminance(fg);
    const background = luminance(bg);
    assert.ok((Math.max(foreground,background)+0.05)/(Math.min(foreground,background)+0.05)>=4.5,
      `Text contrast for rank ${start}`);
  }
  assert.ok(!backgrounds.has(aptLivingPriceColor(null).bg));
});

test('exposes the full metropolitan expansion and respects scoped catchments',()=>{
  const centers=aptLivingCenters([]);
  for (const zone of metropolitanAreas) {
    assert.equal(aptReferenceLivingPlaces.find(place=>place.name===zone.name)?.region,zone.region);
    assert.deepEqual(centers[zone.name],zone.anchor);
  }
  const kintex={...make('kintex','고양시 일산서구','대화동'),coordinates:[37.6660541,126.7494553] as [number,number]};
  const pyeongtaek={...make('pyeongtaek','평택시','고덕동'),coordinates:centers.고덕국제신도시!};
  assert.equal(aptLivingAssignment(kintex,centers),'킨텍스');
  assert.equal(aptLivingAssignment(pyeongtaek,centers),'고덕국제신도시');
  assert.equal(aptLivingAssignment({...kintex,district:'고양시 덕양구'},centers),undefined);
  assert.equal(aptLivingAssignment({...kintex,coordinates:[37.7,126.67]},centers),undefined);
});

test('scores a newly reviewed station only when multiple eligible complexes fit in the same cluster',()=>{
  const centers=aptLivingCenters([]);
  const directory=[
    {...make('world','안산시 상록구','본오동'),coordinates:[37.2998542,126.8651526] as [number,number],homes:1070},
    {...make('woosung','안산시 상록구','본오동'),coordinates:[37.2980016,126.8651588] as [number,number],homes:1080},
    {...make('outside','안산시 상록구','사동'),coordinates:[37.3032052,126.8563357] as [number,number],homes:1343},
  ];
  const options={directory,centers,months:month,minimumHouseholds:400,priceBasis:'highest-unit-price' as const,
    representativeSeparationMetres:aptLivingRepresentativeSeparation,representativePriceRatio:aptLivingRepresentativePriceRatio};
  const find=(prices:Record<string,Sale[]>)=>aptLivingPriceRows({...options,prices}).rows.find(row=>row.name==='상록수역')!;
  const prices={world:trades(59,30000),outside:trades(59,35000)};
  assert.equal(find(prices).candidateComplexes,1);
  assert.equal(find(prices).score,null);
  assert.ok(!hasAptTierRepresentatives(find(prices)));
  assert.deepEqual(find({...prices,woosung:trades(84,40000)}).rankedComparisons.map(row=>row.id),['world','woosung']);
  assert.equal(aptLivingAssignment({...make('old','시흥시','장곡동'),coordinates:[37.3779801,126.7911288]},centers),'장현지구');
  assert.equal(aptLivingAssignment({...make('west','평택시','고덕동'),coordinates:[37.053711,127.0420559]},centers),undefined);
});

test('assigns the reviewed complexes without absorbing unreviewed neighbors',()=>{
  const directory = [
    {id:'A10024000',name:'수원하늘채더퍼스트1단지',district:'수원시 권선구',dong:'곡반정동',coordinates:[37.2431605,127.0357232] as [number,number],homes:1403},
    {id:'A10023989',name:'수원하늘채더퍼스트2단지',district:'수원시 권선구',dong:'곡반정동',coordinates:[37.2419212,127.0342755] as [number,number],homes:1833},
  ];
  const centers = aptLivingCenters(directory);
  for (const complex of directory) assert.equal(aptLivingAssignment(complex,centers),'권선·곡반정');
  assert.equal(aptLivingAssignment({...directory[0],id:'unreviewed-identity'},centers),undefined);
  assert.equal(aptLivingAssignment({...directory[0],coordinates:[37.21,127.0357232]},centers),undefined);
});

test('fills only missing metropolitan prices from the latest eligible older six-month window',()=>{
  const centers=aptLivingCenters([]);
  const directory=[
    {...make('kintex','고양시 일산서구','대화동'),coordinates:centers.킨텍스!,homes:900},
    {...make('tanhyeon','고양시 일산서구','탄현동'),coordinates:centers.탄현!,homes:800},
    {...make('rent','고양시 일산동구','장항동'),coordinates:centers.고양장항!,homes:1200},
  ];
  const prices:Record<string,Sale[]>={
    kintex:[['2026-04-09',59,81000,8],['2024-11-09',59,99000,8]],
    tanhyeon:[['2026-11-09',59,65000,8],['2026-02-09',59,99000,8]],
    rent:[['2026-11-09',59,81000,8]],
  };
  const result=aptLivingPriceRows({directory,prices,centers,months:aptLivingPriceMonths(Date.parse('2026-12-21T00:00:00Z')),
    metropolitanRecentMonths:aptMetropolitanSaleWindowMonths,olderMonths:['202411'],minimumHouseholds:400,priceBasis:'highest-unit-price',
    excludedRentalIds:new Set(['rent'])});
  const row=(name:string)=>result.rows.find(zone=>zone.name===name)!;
  assert.equal(row('킨텍스').price,81000);
  assert.deepEqual(row('킨텍스').fallbackPriceWindow,{start:'202604',end:'202604'});
  assert.equal(row('탄현').price,65000);
  assert.equal(row('탄현').fallbackPriceWindow,undefined);
  assert.equal(row('고양장항').price,null);
  assert.equal(row('고양장항').score,null);
  assert.deepEqual(row('고양장항').anchor,centers.고양장항);
  const visible = new Set(result.rows.filter(hasAptTierRepresentatives).map(zone=>zone.name));
  assert.ok(visible.has('킨텍스') && visible.has('탄현'));
  assert.equal(row('성수').assignedMembers.length,0);
  assert.ok(visible.has('성수'));
  assert.ok(!visible.has('고양장항'));
});

test('chooses the most observed clean representative band even if every complex has 59㎡ sales',()=>{
  const directory=zone('a','송파구','잠실동');
  const prices=Object.fromEntries(directory.map(c=>[c.id,[...trades(59,520000,2),...trades(84,420000,3),...trades(74,360000,4)]]));
  const run=()=>aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  const row=run();
  assert.equal(row.complexCount,5);
  assert.equal(row.deals,20);
  assert.equal(row.price,287027);
  assert.equal(row.basis,'mixed');
  assert.deepEqual(row.areaBasis,{minimum:74,maximum:75});
  assert.ok(row.rankedComparisons.every(c=>c.representativeArea.minimum===74));
  prices.a4=[];
  assert.equal(run().price,null);
  assert.equal(run().score,null);
});

test('uses a per-complex mean and a lower band below the reference price',()=>{
  const a=zone('a','서초구','반포동'), b=zone('b','송파구','잠실동');
  const prices:Record<string,Sale[]>={};
  a.forEach((c,i)=>prices[c.id]=trades(59,i===0?400000:300000,i===0?20:2));
  b.forEach(c=>prices[c.id]=trades(59,321900));
  const {rows}=aptLivingPriceRows({directory:[...a,...b],prices,months:month});
  const first=rows.find(x=>x.name==='반포')!, second=rows.find(x=>x.name==='잠실')!;
  assert.equal(first.price,320000);
  assert.equal(second.price,321900);
  assert.equal(first.score,1.1);
  assert.equal(second.score,1);
});

test('anchors prices at or above Apgujeong and ties comparable prices in each occupied band', () => {
  const areas = [
    {name:'잠실',price:303600}, {name:'압구정',price:375368}, {name:'반포',price:436066},
    {name:'개포',price:307200}, {name:'기준과 같은 가격',price:375368},
    {name:'방배',price:299100}, {name:'대치',price:295000}, {name:'서초',price:293200}, {name:'신천',price:288700},
    {name:'한남',price:389130}, {name:'표본 없음',price:null}, {name:'가격 없음',price:0},
  ];
  const ranks = aptLivingPriceRanks(areas);
  assert.deepEqual(['압구정','반포','한남','기준과 같은 가격'].map(name=>ranks.get(name)), Array(4).fill({rank:1,priceBandRank:1}));
  assert.deepEqual(ranks.get('개포'),{rank:1.1,priceBandRank:1.4});
  assert.deepEqual(ranks.get('잠실'),ranks.get('개포'));
  assert.deepEqual(['방배','대치','서초','신천'].map(name=>ranks.get(name)),Array(4).fill({rank:1.2,priceBandRank:1.5}));
  assert.equal(ranks.has('표본 없음'),false);
  assert.equal(ranks.has('가격 없음'),false);
  const fallback = aptLivingPriceRanks([{name:'압구정',price:null},{name:'반포',price:100},{name:'잠실',price:10}]);
  assert.equal(fallback.get('반포')?.rank,1);
  assert.equal(fallback.get('잠실')?.rank,1.1);
  assert.equal(fallback.has('압구정'),false);
});

test('counts repeated smaller complexes across months once and never displays them',()=>{
  const directory=[make('a','서초구','반포동')];
  const small:AptSmallReferenceRow[]=[
    ['서초구','반포동','202611','s1',[[2,500000],[0,0]]],
    ['서초구','반포동','202610','s1',[[2,500000],[0,0]]],
    ['서초구','반포동','202611','s2',[[2,500000],[0,0]]],
    ['서초구','반포동','202611','s3',[[2,500000],[0,0]]],
  ];
  const run=()=>aptLivingPriceRows({directory,prices:{a:trades(59,300000)},smallReference:small,months:['202610','202611']})
    .rows.find(x=>x.name==='반포')!;
  assert.equal(run().deals,10);
  assert.equal(run().complexCount,4);
  assert.equal(run().price,null);
  small.push(['서초구','반포동','202611','s4',[[2,500000],[0,0]]]);
  assert.equal(run().price,260000);
  assert.equal(run().complexCount,5);
  assert.equal(run().referenceComplexes,4);
  assert.deepEqual(run().samples.map(x=>x.complex.id),['a']);
});

test('uses the twelve prior calendar months in Korea',()=>{
  const months=aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z'));
  assert.equal(months.length,12);
  assert.equal(months[0],'202512');
  assert.equal(months.at(-1),'202611');
  assert.equal(aptLivingPriceMonths(Date.parse('2026-12-31T15:00:00Z')).at(-1),'202612');
});

test('a named area can include neighboring legal dongs only once, with distinct Wolgye station areas',()=>{
  const a={...make('a','동대문구','전농동'),coordinates:[37.579017,127.045164] as [number,number]};
  const b={...make('b','동대문구','용두동'),coordinates:[37.577416,127.043596] as [number,number]};
  const c={...make('c','노원구','월계동'),coordinates:[37.622,127.0613] as [number,number]};
  const d={...make('d','노원구','월계동'),coordinates:[37.631,127.0603] as [number,number]};
  const e={...make('e','동대문구','전농동'),coordinates:[37.5601,127.0634] as [number,number]};
  const centers=aptLivingCenters([a,b,c,d,e]);
  assert.equal(aptLivingAssignment(a,centers),'청량리');
  assert.equal(aptLivingAssignment(b,centers),'청량리');
  assert.equal(aptLivingAssignment(c,centers),'광운대');
  assert.equal(aptLivingAssignment(d,centers),'월계');
  assert.equal(aptLivingAssignment(e,centers),undefined);
  const {rows}=aptLivingPriceRows({directory:[a,b,c,d,e,a],centers,prices:{a:trades(59,300000),b:trades(59,300000),c:trades(59,100000),d:trades(59,100000)},months:month});
  const sampleIds=rows.flatMap(r=>r.samples.map(s=>s.complex.id));
  assert.equal(sampleIds.length,new Set(sampleIds).size);
  assert.deepEqual(rows.find(r=>r.name==='청량리')?.includedDongs,['용두동','전농동']);
});

test('uses one size per smaller complex and may include a representative sale band above 84㎡',()=>{
  const directory=[make('a','동대문구','청량리동'),make('b','동대문구','청량리동')];
  const small:AptSmallReferenceRow[]=[
    ['동대문구','청량리동','202611','s1',[[1,200000],[1,200000],[0,0]],null,'s1',[[110,2,400000]]],
    ['동대문구','청량리동','202611','s2',[[0,0],[2,400000],[1,200000]],null,'s2',[[71,1,200000]]],
    ['동대문구','청량리동','202611','s3',[[0,0],[0,0],[2,400000]],null,'s3',[[73,2,400000]]],
  ];
  const prices={a:trades(59,200000),b:[...trades(84,420000),...trades(102,510000,4)]};
  const row=aptLivingPriceRows({directory,prices,smallReference:small,months:month}).rows.find(x=>x.name==='청량리')!;
  assert.equal(row.basis,'mixed');
  assert.equal(row.complexCount,5);
  assert.equal(row.deals,12);
  assert.equal(row.referenceComplexes,3);
  assert.equal(row.price,219000);
  assert.deepEqual(row.areaBasis,{minimum:59,maximum:111});
  assert.equal(row.rankedComparisons.find(c=>c.name==='s1')?.representativeArea.minimum,110);
});

test('registers eight Yongsan mixed-use apartment targets without duplicating Park Tower',()=>{
  const central={...make('A10024691','용산구','한강로3가'),coordinates:[37.525263,126.967888] as [number,number]};
  const prices={A10024691:[...trades(84.9,250000),...trades(102,350000,8)]};
  const targetSmallReference:AptSmallReferenceRow[]=[
    ['용산구','용산동5가','202611','3dc7839829b50407a5a49d6b',[[0,0],[2,450000],[0,0]]],
    ['용산구','용산동5가','202610','3dc7839829b50407a5a49d6b',[[0,0],[2,450000],[0,0]]],
    ['용산구','한강로3가','202610','5b9531f1f4c6cca38cab5d27',[[0,0],[0,0],[0,0]],null,'용산시티파크 2단지',[[117,1,140000],[124,1,180000]]],
  ];
  const result=aptLivingPriceRows({directory:[central],prices,smallReference:targetSmallReference,months:['202610','202611']});
  const yongsan=result.rows.find(r=>r.name==='한강로')!;
  assert.equal(yongsan.reviewedTargets?.length,8);
  assert.equal(yongsan.reviewedTargets?.find(r=>r.name==='용산센트럴파크')?.sales,8);
  assert.equal(yongsan.reviewedTargets?.find(r=>r.name==='용산 파크타워')?.sales,4);
  const dispersed=yongsan.reviewedTargets?.find(r=>r.name==='용산시티파크 2단지');
  assert.equal(dispersed?.sales,0);
  assert.equal(dispersed?.cleanSales,2);
  assert.equal(dispersed?.price,null);
  assert.equal(yongsan.reviewedTargets?.find(r=>r.name==='용산호반써밋 에이디션')?.cleanSales,0);
  assert.equal(yongsan.complexCount,2);
  assert.equal(yongsan.deals,12);
  assert.equal(yongsan.price,null);
  assert.ok(result.rows.filter(r=>r.reviewedTargets).every(r=>r.name==='한강로'));
});

test('selects the most expensive five across normalised eligible trades, then uses exactly one representative band per complex',()=>{
  const directory=[...zone('a','송파구','잠실동'),make('a5','송파구','잠실동')];
  const prices:Record<string,Sale[]>=Object.fromEntries(directory.map((c,i)=>[c.id,trades(59,250000+i*20000,3)]));
  prices.a0=trades(59,120000,4);
  prices.a5=trades(74,500000,4);
  prices.a4=[...trades(59,330000,4),['2026-11-15',59,90000,5]];
  const row=aptLivingPriceRows({directory,prices,months:month}).rows.find(x=>x.name==='잠실')!;
  assert.equal(row.candidateComplexes,6);
  assert.equal(row.complexCount,5);
  assert.equal(row.basis,'mixed');
  assert.equal(row.deals,17);
  assert.deepEqual(row.samples.map(r=>r.complex.id),['a5','a4','a3','a2','a1']);
  assert.equal(row.samples.find(r=>r.complex.id==='a4')?.price,330000);
});

test('official Mokdong Shinshigaji complexes in Sinjeong are assigned once to Mokdong',()=>{
  const approved=make('A15807606','양천구','신정동');
  const other=make('other','양천구','신정동');
  const directory=[approved,other];
  const centers=aptLivingCenters(directory);
  assert.equal(aptLivingAssignment(approved,centers),'목동');
  assert.equal(aptLivingAssignment(other,centers),'신정');
  const rows=aptLivingPriceRows({directory,months:month,prices:{[approved.id]:trades(71,220000),other:trades(71,100000)}}).rows;
  assert.deepEqual(rows.find(r=>r.name==='목동')?.includedDongs,['신정동']);
  assert.deepEqual(rows.find(r=>r.name==='신정')?.samples.map(s=>s.complex.id),['other']);
});

test('uses the independently verified 84㎡ L65 band and the supplied 66–74㎡ Mokdong main group',()=>{
  const l65=make('A10023083','동대문구','청량리동');
  const mok=make('A15805115','양천구','목동');
  const prices={
    [l65.id]:[...trades(59.95,90000,8),...trades(84.95,180000,3),...trades(102,280000,12)],
    [mok.id]:[...trades(53.88,220000,12),...trades(59.39,230000,10),...trades(64.4,250000,3),
      ...trades(66.6,270000,4),...trades(74.12,285000,2)],
  };
  const rows=aptLivingPriceRows({directory:[l65,mok],prices,months:month}).rows;
  const l=rows.find(r=>r.name==='청량리')?.rankedComparisons[0];
  const m=rows.find(r=>r.name==='목동')?.rankedComparisons[0];
  assert.deepEqual(l?.representativeArea,{minimum:84,maximum:85});
  assert.equal(l?.sales,3);
  assert.deepEqual(m?.representativeArea,{minimum:66,maximum:75});
  assert.equal(m?.sales,6);
  assert.equal(m?.price,Math.round((4*270000*59/66.6+2*285000*59/74.12)/6));
  assert.equal(m?.areaSource,'reviewed');
});

test('does not pick an isolated expensive sale as the representative type',()=>{
  const a=make('a','양천구','목동');
  let prices={a:[...trades(59,160000,1),...trades(135,530000,1)]};
  const run=()=>aptLivingPriceRows({directory:[a],prices,months:month}).rows.find(x=>x.name==='목동')!;
  assert.equal(run().candidateComplexes,0);
  prices={a:[...trades(59,160000,1),...trades(74,220000,2),...trades(135,530000,1)]};
  assert.equal(run().rankedComparisons[0].representativeArea.minimum,74);
});

test('requires official stock and two eligible sales in that exact band without substituting an expensive rare band',()=>{
  const directory=zone('official','송파구','잠실동');
  const stock={asOf:'2026-01-01',large:{
    official0:[84,85,370,500],official1:[84,85,360,500],official2:[84,85,350,500],official4:[84,85,500,600],
  },reference:{}};
  const prices:Record<string,Sale[]>={
    official0:[...trades(59.9,320000,6),...trades(84.8,330000,2)],
    official1:[...trades(146.5,930000,7),...trades(84.9,450000,1)],
    official2:trades(59.9,330000,3),
    official3:trades(84.9,370000,3),
  };
  const result=aptLivingPriceRows({directory,prices,months:month,officialStock:stock});
  const row=result.rows.find(r=>r.name==='잠실')!;
  assert.equal(result.representativeStockAsOf,'2026-01-01');
  assert.deepEqual(row.assessment?.counts,{eligible:1,sample_short:2,no_sales:1,type_unverified:1});
  assert.deepEqual(row.assessment?.sampleExamples.map(r=>[r.name,r.sales,r.cleanSales]),
    [['official1',1,8],['official2',0,3]]);
  assert.deepEqual(row.rankedComparisons.map(c=>[c.id,c.representativeArea.minimum,c.sales,c.areaSource,c.representativeHomes]),
    [['official0',84,2,'official',370]]);
  assert.equal(row.price,null);
});

test('evaluates the published CityPark representative even when the only clean transaction in it is a singleton',()=>{
  const smallReference:AptSmallReferenceRow[]=[
    ['용산구','한강로3가','202611','ad373f34aca1895cbc5976dc',[[0,0],[0,0],[0,0]],null,'시티파크 1단지',[[146,1,135000],[116,3,480000]]],
  ];
  const officialStock={asOf:'2026-01-01',large:{},reference:{ad373f34aca1895cbc5976dc:[146,147,148,421]}};
  const row=aptLivingPriceRows({directory:[],prices:{},months:month,officialStock,smallReference}).rows.find(r=>r.name==='한강로')!;
  const c=row.reviewedTargets?.find(r=>r.name==='용산시티파크 1단지');
  assert.deepEqual(c?.representativeArea,{minimum:146,maximum:147});
  assert.equal(c?.sales,1);
  assert.equal(c?.cleanSales,4);
  assert.equal(c?.status,'sample_short');
  assert.equal(c?.price,null);
  assert.equal(row.candidateComplexes,0);
});

test('uses the verified cross-integer Gwacheon Summit group, but not neighboring rare sizes',async()=>{
  const {default:officialStock}=await import('../housing/aptOfficialRepresentativeStock.json');
  const summit=make('A10024935','과천시','중앙동');
  const sur=make('A42703002','과천시','원문동');
  assert.deepEqual(officialStock.large[summit.id],[84,86,581,1571]);
  assert.deepEqual(officialStock.large[sur.id],[84,85,1678,3143]);
  const result=aptLivingPriceRows({directory:[summit,sur],prices:{
    [summit.id]:[...trades(84.98,250000,2),...trades(85,260000,2),...trades(59.99,210000,6),...trades(86,290000,3)],
    [sur.id]:[...trades(84.946,210000,3),...trades(59.97,185000,8)],
  },months:month,officialStock});
  const r=result.rows.find(x=>x.name==='과천')!;
  assert.deepEqual(r.rankedComparisons.map(c=>[c.id,c.sales,c.representativeHomes]),[[summit.id,4,581],[sur.id,3,1678]]);
});

test('highest ㎡ price compares one-deal bands without requiring largest stock',()=>{
  const a=make('a','양천구','목동'), b=make('b','양천구','목동');
  const result=aptLivingPriceRows({directory:[a,b],months:month,priceBasis:'highest-unit-price',
    officialStock:{asOf:'2026-01-01',large:{a:[84,85,700,900]},reference:{}},
    prices:{a:[...trades(59.96,230000,2),...trades(84.95,300000,7),...trades(135,900000,1)],
      b:[...trades(59.98,160000,2),...trades(84.95,249000,3)]}});
  const row=result.rows.find(x=>x.name==='목동')!;
  assert.equal(result.priceBasis,'highest-unit-price');
  assert.deepEqual(row.rankedComparisons.map(c=>[c.id,c.representativeArea.minimum,c.sales,c.areaSource]),[
    ['a',135,1,'sales'],['b',84,3,'sales']]);
  assert.equal(result.minimumTypeSales,1);
  assert.equal(row.rankedComparisons[0].price,Math.round(900000*59/135));
  assert.equal(row.assessment?.counts.type_unverified,0);
});

test('an established cross-integer group is compared once, and a qualifying singleton is retained',()=>{
  const a=make('a','과천시','중앙동'),b=make('b','과천시','부림동');
  const row=aptLivingPriceRows({directory:[a,b],months:month,priceBasis:'highest-unit-price',
    officialStock:{asOf:'2026-01-01',large:{a:[84,86,581,1571]},reference:{}},
    prices:{a:[...trades(84.98,280000,1),...trades(85,280000,1),...trades(59.99,190000,5)],
      b:[...trades(59.95,210000,1),...trades(84.95,300000,1)]}}).rows.find(x=>x.name==='과천')!;
  assert.deepEqual(row.rankedComparisons.map(r=>[r.id,r.representativeArea,r.sales]),[['b',{minimum:84,maximum:85},1],['a',{minimum:84,maximum:86},2]]);
  assert.equal(row.assessment?.counts.sample_short,0);
});

test('only actual exclusive areas at least 59㎡ can qualify for the highest unit-price rule',()=>{
  const a=make('a','강남구','도곡동'), b=make('b','강남구','도곡동');
  const result=aptLivingPriceRows({directory:[a,b],months:month,priceBasis:'highest-unit-price',
    prices:{a:[...trades(58.99,285000,3),...trades(59,240000,2),...trades(84.97,300000,4)],
      b:trades(58.99,400000,4)},
    referencePeaks:{0:[59,210000]},
    smallReference:[['강남구','도곡동','202611','sm',[[2,400000],[0,0],[0,0]],null,'참고',[[58,4,1800000]]]]});
  const row=result.rows.find(x=>x.name==='도곡')!;
  assert.equal(result.minimumArea,59);
  assert.deepEqual(row.rankedComparisons.map(c=>[c.name,c.representativeArea.minimum,c.sales]),[['a',59,2],['참고',59,2]]);
  assert.equal(row.assessment?.counts.eligible,2);
  assert.equal(row.assessment?.counts.sample_short,1);
});


test('five distinct complexes are enough even with only five eligible sales',()=>{
  const directory=zone('single','강남구','도곡동');
  const prices:Record<string,Sale[]>=Object.fromEntries(directory.map((c,i)=>[c.id,trades(84.97,250000+i*10000,1)]));
  const run=()=>aptLivingPriceRows({directory,prices,months:month,priceBasis:'highest-unit-price'}).rows.find(r=>r.name==='도곡')!;
  assert.equal(run().complexCount,5);
  assert.equal(run().deals,5);
  assert.equal(run().price,Math.round(270000*59/84.97));
  delete prices.single0;
  assert.equal(run().complexCount,4);
  assert.equal(run().price,null);
});

test('ranks an actual peak higher than the competing band average; never substitutes an aggregate average',()=>{
  const a=make('a','강남구','도곡동');
  const row=aptLivingPriceRows({directory:[a],months:month,priceBasis:'highest-unit-price',
    prices:{a:[...trades(59,250000,4),['2026-11-15',59,300000,5],...trades(84,400000,4)]},
    smallReference:[
      ['강남구','도곡동','202611','app',[[2,500000],[0,0]],null,'확인됨'],
      ['강남구','도곡동','202611','unknown',[[2,800000],[0,0]],null,'합계만'],
    ],referencePeaks:{0:[59,290000]}}).rows.find(r=>r.name==='도곡')!;
  assert.deepEqual(row.rankedComparisons.map(c=>[c.name,c.price,c.representativeArea.minimum]),[['a',300000,59],['확인됨',290000,59]]);
  assert.equal(row.missingReferencePeaks,2);
});

test('certified reference maxima are indexed to the exact checked-in source',()=>{
  const file=(name:string)=>readFileSync(new URL('../housing/'+name,import.meta.url));
  const src=file('aptSmallReference.json');
  const {aggregateSha256,rows}=JSON.parse(file('aptSmallReferencePeaks.json').toString());
  assert.equal(createHash('sha256').update(src).digest('hex'),aggregateSha256);
  const aggregates=JSON.parse(src.toString()).rows;
  for (const [key,entry] of Object.entries<number[]>(rows)) {
    const row=aggregates[Number(key)];
    assert.ok(row && entry.length%2===0);
    for(let n=0;n<entry.length;n+=2) {
      const [area,peak]=entry.slice(n,n+2);
      const [count,sum]=area===59 ? row[4][0] : area===84 ? row[4][1] : row[7].find((a:number[])=>a[0]===area).slice(1);
      assert.ok(count>1 && peak>=sum/count-0.00001 && peak<sum);
    }
  }
});

test('rights can qualify an existing complex once, with the peak type shown',()=>{
  const leel=make('A10020363','강남구','청담동');
  const {rows}=aptLivingPriceRows({directory:[leel],months:month,priceBasis:'highest-unit-price',
    prices:{[leel.id]:trades(84,640000,1)},verifiedSupplement:[
      ['강남구','청담동','large:A10020363','청담르엘','202611',84,1,2,466453],
      ['강남구','청담동','large:A10020363','청담르엘','202611',84,2,1,270964],
      ['강남구','청담동','large:A10020363','청담르엘','202610',84,2,1,800000],
    ]});
  const zone=rows.find(r=>r.name==='청담')!;
  assert.equal(zone.candidateComplexes,1);
  assert.deepEqual(zone.rankedComparisons.map(r=>[r.id,r.tradeKind,r.price,r.sales]),[['A10020363',1,466453,4]]);
});

test('verified supplemental data independently prices Deogeun and admits the reviewed Samsung I-Park',async()=>{
  const {default:data}=await import('../housing/aptTierVerifiedSupplements.json');
  const {rows}=aptLivingPriceRows({directory:[],prices:{},months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00Z')),priceBasis:'highest-unit-price',
    verifiedSupplement:data.rows as unknown as import('../housing/aptLivingPriceMap').AptTierVerifiedRow[]});
  const d=rows.find(r=>r.name==='덕은')!;
  assert.equal(d.candidateComplexes,8);
  assert.equal(d.complexCount,5);
  assert.equal(d.price,92660);
  assert.ok(d.rankedComparisons.every(r=>r.tradeKind===0));
  assert.ok(rows.find(r=>r.name==='청담')?.rankedComparisons.some(r=>r.name==='아이파크삼성동' && r.price===313211));
});

test('puts the two confirmed border complexes in Cheongdam, without moving Central I-Park',()=>{
  const a=make('A10020826','강남구','삼성동');
  const b=make('A13509009','강남구','삼성동');
  const c=make('central','강남구','삼성동');
  const centers=aptLivingCenters([a,b,c]);
  assert.equal(aptLivingAssignment(a,centers),'청담');
  assert.equal(aptLivingAssignment(b,centers),'청담');
  assert.equal(aptLivingAssignment(c,centers),'삼성');
  const rows=aptLivingPriceRows({directory:[c],prices:{central:trades(84,310000,1)},months:month,
    priceBasis:'highest-unit-price',smallReference:[
      ['강남구','삼성동','202611','f62fb402d90fbeb653c2c356',[[0,0],[1,330000]],null,'아크로삼성'],
    ],verifiedSupplement:[
      ['강남구','삼성동','reference:f7fbb37734d488722b2cff06','아이파크삼성동','202611',145,0,1,313211],
      ['강남구','삼성동','reference:f62fb402d90fbeb653c2c356','아크로삼성','202611',84,1,1,400000],
    ]}).rows;
  assert.deepEqual(rows.find(r=>r.name==='삼성')?.rankedComparisons.map(r=>r.name),['central']);
  assert.deepEqual(rows.find(r=>r.name==='청담')?.rankedComparisons.map(r=>[r.name,r.sales]),[['아크로삼성',2],['아이파크삼성동',1]]);
});

test('a matching official living area outranks the legal dong without merging different market zones',()=>{
  const jegi={...make('jegi','동대문구','제기동'),planningArea:'청량리'};
  const jangwi={...make('jangwi','성북구','장위동'),planningArea:'장위석관'};
  const mapper=aptLivingCenters([]);
  assert.equal(aptLivingAssignment(jegi,mapper),'청량리');
  assert.equal(aptLivingAssignment(make('A10023083','동대문구','전농동'),mapper),'청량리');
  assert.equal(aptLivingAssignment(make('A10023188','동대문구','용두동'),mapper),'청량리');
  assert.equal(aptLivingAssignment({id:'reference:598ce860ac986c697efa8996',district:'노원구',dong:'월계동'},mapper),'광운대');
  assert.equal(aptLivingAssignment(jangwi,mapper),'장위');
  assert.equal(aptLivingAssignment({...make('banpo','서초구','잠원동'),planningArea:'반포'},mapper),'잠원');
  assert.equal(aptLivingAssignment({...make('A13509009','강남구','삼성동'),planningArea:'압구정청담'},mapper),'청담');
});

test('keeps Jangwi complexes out of Gwangundae in the map, reference transactions, and recommendation',()=>{
  const forest={...make('A10024488','성북구','장위동'),name:'꿈의숲아이파크아파트',homes:1711,coordinates:[37.618701,127.050152] as [number,number]};
  const rail={...make('A13984005','노원구','월계동'),homes:2400,coordinates:[37.622,127.0613] as [number,number]};
  const located=[forest,rail];
  const centers=aptLivingCenters(located);
  assert.deepEqual(centers.장위,forest.coordinates);
  assert.equal(aptLivingAssignment(forest,centers),'장위');
  assert.equal(aptLivingAssignment(rail,centers),'광운대');
  const result=aptLivingPriceRows({directory:located,centers,months:month,
    minimumHouseholds:400,priceBasis:'highest-unit-price',householdWeight:true,
    prices:{[forest.id]:trades(59,146751,1),[rail.id]:trades(59,120000,1)},
    verifiedSupplement:[['성북구','장위동','reference:jangwi-right','장위 검증 분양권','202611',59,1,1,125000]],
    referenceHouseholds:{'jangwi-right':701},
  });
  const jangwi=result.rows.find(row=>row.name==='장위')!;
  const railZone=result.rows.find(row=>row.name==='광운대')!;
  assert.deepEqual(jangwi.rankedComparisons.map(c=>c.name),[forest.name,'장위 검증 분양권','푸르지오 라디우스 파크']);
  assert.equal(jangwi.rankedComparisons.find(c=>c.name==='푸르지오 라디우스 파크')?.homes,1637);
  assert.deepEqual(railZone.rankedComparisons.map(c=>c.id),[rail.id]);
  assert.equal(result.recommendationTiers[forest.id].name,'장위');
  assert.equal(result.recommendationTiers[rail.id].name,'광운대');
  assert.equal(railZone.includedDongs.includes('장위동'),false);
});

test('uses households as the secondary ranking, not as a higher priority than the price',()=>{
  const homeCounts=[120,600,1000,500,400,1500];
  const directory=homeCounts.map((homes,i)=>({...make('k'+i,'강남구','도곡동'),homes}));
  const prices=Object.fromEntries(directory.map(c=>[c.id,trades(59,c.id==='k0'?300001:300000,c.id==='k3'?6:1)]));
  const row=aptLivingPriceRows({directory,prices,months:month,priceBasis:'highest-unit-price',
    referenceHouseholds:{sm:1200},verifiedSupplement:[
      ['강남구','도곡동','reference:sm','소형 참고','202611',59,1,1,300000],
    ]}).rows.find(r=>r.name==='도곡')!;
  assert.deepEqual(row.rankedComparisons.map(x=>[x.name,x.homes]),[['k0',120],['k5',1500],['소형 참고',1200],['k2',1000],['k1',600]]);
});

test('official Gyeonggi rights enter the defined Gwacheon tier without changing Deogeun ordinary sales',async()=>{
  const {default:data}=await import('../housing/aptTierVerifiedSupplements.json');
  const {default:homes}=await import('../housing/aptLivingVerifiedHouseholds.json');
  assert.equal(data.gyeonggiRightsSourceSummary.rowsInWindow,7171);
  assert.equal(data.gyeonggiRightsSourceSummary.retainedInTierInputs,17);
  assert.equal(data.gyeonggiRightsSourceSummary.deogeunRightsRows,0);
  const {rows}=aptLivingPriceRows({directory:[],prices:{},months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00Z')),priceBasis:'highest-unit-price',
    referenceHouseholds:homes.reference,verifiedSupplement:data.rows as unknown as import('../housing/aptLivingPriceMap').AptTierVerifiedRow[]});
  const r=rows.find(r=>r.name==='과천')!;
  assert.equal(r.candidateComplexes,2);
  assert.deepEqual(r.rankedComparisons.map(c=>[c.name,c.homes,c.tradeKind]),[['프레스티어자이',1445,1],['디에이치 아델스타',880,1]]);
  assert.equal(rows.find(r=>r.name==='덕은')?.price,92660);
});

test('weights the five selected units by total households, and withholds undocumented weights',()=>{
  const d=zone('households','송파구','둔촌동').map((c,i)=>({...c,district:'강동구',homes:[1000,200,100,150,50][i]}));
  const prices=Object.fromEntries(d.map((c,i)=>[c.id,trades(59,[500000,300000,250000,200000,100000][i],1)]));
  const resolve=()=>aptLivingPriceRows({directory:d,prices,months:month,priceBasis:'highest-unit-price',householdWeight:true}).rows.find(r=>r.name==='둔촌')!;
  assert.equal(resolve().price,413333);
  assert.deepEqual(resolve().rankedComparisons.map(c=>c.weight),[1000/1500,200/1500,100/1500,150/1500,50/1500]);
  d[4].homes=0;
  assert.equal(resolve().price,null);
  assert.equal(resolve().missingHouseholds,1);
});

test('only verified project membership groups Wirye, and large fringes honor the 2 km cutoff',()=>{
  const centers={위례:[37.474,127.146] as [number,number], '거여·마천':[37.495,127.148] as [number,number], 갑:[37.5,127] as [number,number], 을:[37.5,127.04] as [number,number]};
  assert.equal(aptLivingAssignment(make('A10024247','하남시','학암동'),centers),'위례');
  assert.equal(aptLivingAssignment(make('A10024152','송파구','거여동'),centers),'위례');
  assert.equal(aptLivingAssignment(make('A10024787','송파구','거여동'),centers),'거여·마천');
  const a={...make('candidate','다른구','다른동'),coordinates:[37.511,127] as [number,number]};
  assert.equal(aptLivingAssignment({...a,homes:999},centers),undefined);
  assert.equal(aptLivingAssignment({...a,homes:1000},centers),'갑');
  assert.equal(aptLivingAssignment({...a,homes:1000,coordinates:[37.521,127]},centers),undefined);
});

test('covered Wirye transactions do not count twice through both raw and standard feeds',()=>{
  const a=make('A10024152','송파구','거여동');
  const x=aptLivingPriceRows({directory:[a],months:month,prices:{[a.id]:trades(59,153000,1)},priceBasis:'highest-unit-price',
    verifiedSupplement:[['송파구','거여동','large:A10024152','포레나송파','202611',59,0,1,153000]]});
  assert.equal(x.rows.find(r=>r.name==='위례')?.deals,1);
  assert.equal(x.rows.find(r=>r.name==='거여·마천')?.deals,0);
});

test('ranked complex pins keep true directory and reference locations, never fall back to a zone center',()=>{
  const large = {id:'pin-large',name:'대표대단지',district:'서초구',dong:'반포동',coordinates:[37.503,127.001] as [number,number]};
  const saved = [37.501,127.003] as [number,number];
  const join = [37.502,127.005] as [number,number];
  const {rows}=aptLivingPriceRows({directory:[large],months:month,priceBasis:'highest-unit-price',
    prices:{[large.id]:trades(59,100000,1)},
    smallReference:[
      ['서초구','반포동','202611','saved',[[1,220000],[0,0],[0,0]],saved,'좌표있음'],
      ['서초구','반포동','202611','unknown',[[1,210000],[0,0],[0,0]],[0,0],'좌표미확인'],
    ],
    representativeLocations:{'reference:joined':join},
    verifiedSupplement:[['서초구','반포동','reference:joined','주소자료로 연결','202611',74,1,1,180000]]});
  const row=rows.find(r=>r.name==='반포')!;
  const pins=Object.fromEntries(row.rankedComparisons.map(c=>[c.name,c.coordinates]));
  assert.deepEqual(pins,{좌표있음:saved,좌표미확인:undefined,'주소자료로 연결':join,대표대단지:large.coordinates});
});

test('400 total households inclusive, ranks up to five, uses fewer if necessary, and leaves a zero-candidate area ungraded',()=>{
  const directory=[
    {id:'too-small',name:'제외399',district:'서초구',dong:'반포동',homes:399},
    {id:'eligible',name:'포함400',district:'서초구',dong:'반포동',homes:400},
    {id:'upper',name:'포함800',district:'서초구',dong:'반포동',homes:800},
    {id:'unknown',name:'미확인',district:'서초구',dong:'반포동'},
    {id:'tiny-only',name:'소규모',district:'서초구',dong:'잠원동',homes:399},
  ];
  const prices=Object.fromEntries(directory.map(item=>[item.id,trades(59,item.id==='eligible' ? 120000 : item.id==='upper' ? 90000 : 220000,1)]));
  const {rows,minimumHouseholds,representativeLimit}=aptLivingPriceRows({directory,prices,months:month,
    priceBasis:'highest-unit-price',householdWeight:true,minimumHouseholds:400});
  const two=rows.find(r=>r.name==='반포')!;
  assert.equal(minimumHouseholds,400);
  assert.equal(representativeLimit,5);
  assert.deepEqual(two.rankedComparisons.map(c=>[c.name,c.homes,c.weight]),[['포함400',400,1/3],['포함800',800,2/3]]);
  assert.deepEqual(two.excludedBySize,{belowMinimum:1,unknown:1});
  assert.equal(two.complexCount,2);
  assert.equal(two.price,100000);
  const zero=rows.find(r=>r.name==='잠원')!;
  assert.equal(zero.price,null);assert.equal(zero.score,null);assert.deepEqual(zero.rankedComparisons,[]);
});

test('excludes only the requested Daewoo complex from the Yeoksam tier and ranks verified replacements',()=>{
  const excluded={...make('A13592002','강남구','역삼동'),name:'대우디오빌역삼',homes:457};
  const other={...make('other','강남구','역삼동'),name:'다른 400세대 단지',homes:400};
  const refId='8279dd8e6f37c970c8e35ede';
  const result=aptLivingPriceRows({directory:[excluded,other],prices:{
    [excluded.id]:trades(59,999999,1),other:trades(59,300000,1),
  },months:['202512','202601','202602','202603','202604','202605','202606','202607','202608','202609','202610','202611'],
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',referenceHouseholds:{[refId]:457},
    smallReference:[['강남구','역삼동','202611',refId,[[1,888888]],null,'대우디오빌']],
  }).rows.find(row=>row.name==='역삼')!;
  const ranked=result.rankedComparisons;
  const third=ranked.find(row=>row.name==='래미안그레이튼3차')!;
  assert.deepEqual(ranked.map(row=>row.name),['다른 400세대 단지','래미안그레이튼3차','래미안그레이튼','역삼아이파크']);
  assert.deepEqual(third.coordinates,[37.4964808,127.0481579]);
  assert.equal(third.homes,476);
  assert.equal(third.price,285309);
  assert.ok(Math.abs(ranked.reduce((sum,row)=>sum+row.weight,0)-1)<1e-9);
});

test('applies the reviewed Dogok, Sincheon and Bangbae selections before tier price and pins',()=>{
  const item=(id:string,name:string,district:string,dong:string)=>({...make(id,district,dong),name,homes:600});
  const directory=[
    item('A13585804','역삼럭키','강남구','도곡동'),
    item('rex','도곡렉슬','강남구','도곡동'),item('tower','타워팰리스1차','강남구','도곡동'),
    item('A13872502','롯데캐슬골드','송파구','신천동'),
    ...[1,2,3,4].map(i=>item('sin'+i,'신천 '+i,'송파구','신천동')),
    item('A10019911','디에이치방배','서초구','방배동'),item('A10020358','래미안 원페를라','서초구','방배동'),
    item('other','방배신삼호','서초구','방배동'),
  ];
  const {rows}=aptLivingPriceRows({directory,
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,c.id==='other'?800000:250000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const selected=(name:string)=>rows.find(row=>row.name===name)!;
  assert.deepEqual(new Set(selected('도곡').rankedComparisons.map(row=>row.name)),
    new Set(['도곡렉슬','타워팰리스1차','도곡개포한신','개포우성4차','도곡삼성래미안']));
  assert.equal(selected('신천').complexCount,4);
  assert.ok(!selected('신천').rankedComparisons.some(row=>row.name==='롯데캐슬골드'));
  const bangbae = selected('방배');
  assert.deepEqual(bangbae.rankedComparisons.map(row=>row.name),['디에이치방배','래미안 원페를라','방배롯데캐슬아르떼']);
  assert.equal(bangbae.price,239397);
  const arte = bangbae.rankedComparisons.at(-1)!;
  assert.equal(arte.price,222295);
  assert.equal(arte.homes,744);
  assert.equal(arte.tradeKind,0);
  assert.deepEqual(arte.coordinates,[37.482815719549,126.98407676546]);
  assert.equal(arte.weight,744/(600+600+744));
  assert.equal(rows.flatMap(row=>row.rankedComparisons).filter(row=>row.name==='방배롯데캐슬아르떼').length,1);
});

test('Garak, Bangi and Dunchon compute tier prices and pins solely from their selected complexes',()=>{
  const controls=[
    ['가락','가락동','A10025850','헬리오시티아파트'],
    ['방이','방이동','A13805002','올림픽선수기자촌아파트'],
    ['둔촌','둔촌동','A10021122','올림픽파크포레온'],
  ] as const;
  const directory=controls.flatMap(([,dong,id,name])=>[
    {...make(id,'송파구',dong),district:dong==='둔촌동'?'강동구':'송파구',name,homes:5000},
    {...make('other-'+id,'송파구',dong),district:dong==='둔촌동'?'강동구':'송파구',homes:6000},
  ]);
  const {rows}=aptLivingPriceRows({directory,
    months:month,minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,c.id.startsWith('other-')?999999:250000,1)])),
  });
  for (const [area,,id] of controls) {
    const row=rows.find(r=>r.name===area)!;
    assert.equal(row.price,250000);
    assert.deepEqual(row.rankedComparisons.map(c=>[c.id,c.weight,c.coordinates]),[[id,1,[37.52,127.00]]]);
  }
});

test('Ilwon replaces the two excluded identities with the verified Pureun and Mokryeon candidates',()=>{
  const id='A10024216', refId='4d5d338b3fc778b610de5d8b';
  const {rows}=aptLivingPriceRows({
    directory:[{...make(id,'강남구','일원동'),name:'디에이치 자이 개포',homes:1996}],
    prices:{[id]:trades(59,900000,1)},
    smallReference:[['강남구','일원동','202611',refId,[[1,880000]],null,'우성7']],
    referenceHouseholds:{[refId]:802},
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const ilwon=rows.find(row=>row.name==='일원')!;
  assert.deepEqual(ilwon.rankedComparisons.map(c=>[c.name,c.homes,c.price]),
    [['푸른마을',930,234480],['목련타운',650,187719]]);
});

test('Ichon joins the official Hangang Mansion sale parcel and excludes only Hangang Daewoo',()=>{
  const id='A14003105';
  const {rows}=aptLivingPriceRows({
    directory:[{...make(id,'용산구','이촌동'),name:'한강대우',homes:834}],
    prices:{[id]:trades(59,900000,1)},
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const ichon=rows.find(row=>row.name==='이촌')!;
  assert.deepEqual(ichon.rankedComparisons.map(c=>[c.name,c.homes,c.coordinates]),
    [['한강맨션',660,[37.5182077,126.9747156]]]);
});

test('Yeouido replaces Lotte Castle Empire with verified Daegyo trade evidence',()=>{
  const id='A15088614', refId='d235ec8be60a9ab6d5cd3831';
  const {rows}=aptLivingPriceRows({
    directory:[{...make(id,'영등포구','여의도동'),name:'롯데캐슬엠파이어',homes:406}],
    prices:{[id]:trades(59,900000,1)},
    smallReference:[['영등포구','여의도동','202611',refId,[[1,888888]],null,'롯데캐슬엠파이어']],
    referenceHouseholds:{[refId]:406},
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const yeouido=rows.find(row=>row.name==='여의도')!;
  assert.deepEqual(yeouido.rankedComparisons.map(c=>[c.name,c.homes,c.price]),
    [['여의도대교',576,210052],['여의도광장',744,191383]]);
});

test('Mapo includes reviewed representatives with the cap and keeps Ahyeon apartments in Ahyeon',async()=>{
  const {aptVerifiedComplexIdentity}=await import('../housing/aptOfficialComplexFacts');
  assert.deepEqual(aptVerifiedComplexIdentity('A10025003')?.coordinates,[37.55557,126.94451]);
  assert.deepEqual(aptVerifiedComplexIdentity('A10027714')?.coordinates,[37.5433497,126.9354096]);
  const directory=[
    ...['A12175203','A10023508'].map(id=>({...make(id,'마포구','아현동'),homes:1500})),
    ...['keep1','keep2','other'].map(id=>({...make(id,'마포구','대흥동'),homes:1200})),
    {...make('A12109001','마포구','염리동'),homes:534},
    {...make('A10024974','마포구','신수동'),homes:1015},
    {...make('A12172401','마포구','대흥동'),homes:558},
  ];
  const {rows}=aptLivingPriceRows({directory,
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,c.id==='A12109001'?150000:c.id==='other'?230000:250000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  assert.deepEqual(new Set(rows.find(r=>r.name==='마포')?.rankedComparisons.map(c=>c.name)),
    new Set(['keep1','A12109001','한강밤섬자이','래미안 웰스트림','e편한세상마포리버파크']));
  assert.deepEqual(new Set(rows.find(r=>r.name==='아현')?.rankedComparisons.map(c=>c.id)),
    new Set(['A12175203','A10023508']));
});

test('Oksu uses Oksu Heights and drops Oksu Hyundai without dropping Hannam Heights',()=>{
  const hyundai={...make('A13376702','성동구','옥수동'),homes:566};
  const hannam={...make('A13375901','성동구','옥수동'),name:'한남하이츠',homes:535};
  const {rows}=aptLivingPriceRows({
    directory:[hyundai,hannam],prices:{[hyundai.id]:trades(59,900000,1),[hannam.id]:trades(59,180000,1)},
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const oksu=rows.find(row=>row.name==='옥수')!;
  assert.deepEqual(oksu.rankedComparisons.map(c=>[c.name,c.homes]),[['옥수하이츠',536],['한남하이츠',535]]);
});

test('keeps Family Town and Jongno distinct, without annexing neighbors by distance',()=>{
  const gyeong={...make('A10027118','종로구','홍파동'),name:'경희궁자이2단지 아파트',homes:1148,coordinates:[37.569205424,126.964152408] as [number,number]};
  const family={...make('A13820201','송파구','문정동'),name:'올림픽훼밀리타운',homes:4494,coordinates:[37.4885215,127.1143761] as [number,number]};
  const nearby={...family,id:'other',name:'다른 문정 단지'};
  const dok={...make('A12008003','서대문구','현저동'),name:'독립문극동',homes:1300};
  const directory=[gyeong,family,nearby,dok];
  const {rows}=aptLivingPriceRows({directory,
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,240000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price'});
  const get=(area:string)=>rows.find(r=>r.name===area)!;
  assert.deepEqual(get('가락시장').rankedComparisons.map(c=>c.id),[family.id]);
  assert.deepEqual(get('문정').rankedComparisons.map(c=>c.id),[nearby.id]);
  assert.deepEqual(get('종로').rankedComparisons.map(c=>c.name),['경희궁자이2단지 아파트','경희궁자이3단지']);
  assert.ok(!get('북아현').rankedComparisons.some(c=>c.id===gyeong.id || c.id===dok.id));
});

test('new reviewed replacements stay eligible before selection in Yeouido, Gwangjang and Gaepo',()=>{
  const dir=[
    {...make('A15076302','영등포구','여의도동'),name:'여의도자이',homes:580},
    {...make('A14380211','광진구','광장동'),name:'워커힐',homes:576},
    {...make('A10022859','강남구','개포동'),name:'디에이치 퍼스티어 아이파크',homes:6702},
    ...[1,2,3,4,5].map(i=>({...make('other'+i,'강남구','개포동'),homes:500})),
  ];
  const {rows}=aptLivingPriceRows({directory:dir,months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
    prices:Object.fromEntries(dir.map(c=>[c.id,trades(59,c.id==='A10022859'?260000:300000,1)]))});
  const get=(area:string)=>rows.find(r=>r.name===area)!;
  assert.deepEqual(get('여의도').rankedComparisons.map(c=>c.name),['여의도대교','여의도광장']);
  assert.deepEqual(get('광장').rankedComparisons.map(c=>c.name),['광장현대5단지','광장극동1차']);
  assert.equal(get('개포').rankedComparisons.at(-1)?.id,'A10022859');
  assert.equal(get('개포').rankedComparisons.length,5);
});

test('moves Prestige Xi to Ahyeon only and removes the reviewed Ahyeon and Bukahyeon comparables',()=>{
  const directory=[
    {...make('A10024347','마포구','염리동'),homes:1694},
    {...make('A10027090','마포구','아현동'),homes:497},
    {...make('A12004001','서대문구','천연동'),homes:1008,coordinates:[37.5676522,126.958455] as [number,number]},
    {...make('kept-bukahyeon','서대문구','북아현동'),homes:500},
  ];
  const {rows}=aptLivingPriceRows({
    directory,
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,250000,1)])),
    smallReference:[
      ['마포구','아현동','202606','d189a1a15be2371f0cfd7457',[[1,290000]],null,'마포센트럴 아이파크'],
      ['서대문구','천연동','202606','eb194ba0ee488e788359b4b1',[[1,290000]],[37.5676522,126.958455],'천연뜨란채'],
    ],
    referenceHouseholds:{d189a1a15be2371f0cfd7457:497,eb194ba0ee488e788359b4b1:1008},
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const get=(area:string)=>rows.find(r=>r.name===area)!.rankedComparisons;
  assert.deepEqual(get('아현').map(c=>c.id),['A10024347']);
  assert.deepEqual(get('북아현').map(c=>c.id ?? c.name),['kept-bukahyeon','신촌푸르지오']);
  assert.ok(!get('마포').some(c=>c.id==='A10024347'));
  const river=get('마포').find(c=>c.name==='e편한세상마포리버파크');
  assert.deepEqual([river?.price,river?.homes,river?.coordinates],[236079,547,[37.541663869,126.943227994]]);
});

test('recommendation tiers use the same actual ranks and membership, not representative or legal-dong guesses', () => {
  const leader = {...make('apg','강남구','압구정동'), homes: 1500};
  const other = {...make('member','강남구','압구정동'), homes: 1100};
  const dataLess = {...make('empty','송파구','신천동'), homes: 1100};
  const outside = {...make('outside','기타구','공백동'), homes: 1100};
  const result = aptLivingPriceRows({
    directory:[leader, other, dataLess, outside], prices:{apg:trades(59,300000)}, months:month,
    priceBasis:'highest-unit-price', minimumHouseholds:400, householdWeight:true,
  });
  const apg = result.rows.find(row => row.name === '압구정');
  assert.deepEqual(apg?.rankedComparisons.map(row => row.id), ['apg']);
  assert.deepEqual(result.recommendationTiers, {apg:{name:'압구정', rank:1, priceBandRank:1}, member:{name:'압구정', rank:1, priceBandRank:1}});
});

test('replaces the requested Imun and Dapsimni representatives with officially verified sales and rights', () => {
  const oldImun = {...make('A13082805','동대문구','이문동'), name:'이문e-편한세상', homes:1378};
  const excludedImun = {...make('A10020555','동대문구','휘경동'), homes:1055};
  const excludedDapsimni = {...make('A13010006','동대문구','장안동'), homes:2182};
  const prices = Object.fromEntries([oldImun,excludedImun,excludedDapsimni].map(c=>[c.id,trades(59,180000)]));
  const result = aptLivingPriceRows({
    directory:[oldImun,excludedImun,excludedDapsimni],
    months:aptLivingPriceMonths(Date.parse('2026-12-08T00:00Z')), prices,
    priceBasis:'highest-unit-price', householdWeight:true, minimumHouseholds:400,
    referenceHouseholds:{'17798e2ca7f5f506a87c950d':719},
    smallReference:[['동대문구','전농동','202611','17798e2ca7f5f506a87c950d',[[1,200000]],null,'래미안아름숲']],
    verifiedSupplement:[['성동구','용답동','reference:3eb342de667d836b8744596a','성동자이리버뷰', '202610',78,1,1,299999]],
  });
  const imun = result.rows.find(row=>row.name==='이문')!;
  const dapsimni = result.rows.find(row=>row.name==='답십리')!;
  assert.ok(imun.rankedComparisons.length<=5);
  assert.ok(dapsimni.rankedComparisons.length<=5);
  assert.ok(imun.rankedComparisons.every(row=>!['A13082805','A10020555'].includes(row.id ?? '')));
  assert.ok(dapsimni.rankedComparisons.every(row=>row.id!=='A13010006' && row.name!=='래미안아름숲'));
  const hw = imun.rankedComparisons.find(row=>row.name==='휘경SK뷰')!;
  const sd = dapsimni.rankedComparisons.find(row=>row.name==='성동자이리버뷰 (청계리버뷰자이)')!;
  assert.deepEqual([hw.price,hw.tradeKind,hw.homes], [144048,0,900]);
  assert.deepEqual([sd.price,sd.tradeKind,sd.homes], [179157,2,1670]);
  assert.equal(result.rows.flatMap(r=>r.rankedComparisons).filter(r=>r.name.includes('성동자이리버뷰')).length,1);
  assert.equal(result.rows.flatMap(r=>r.rankedComparisons).filter(r=>r.name==='휘경SK뷰').length,1);
});

test('never adds a second reference copy when the verified K-apt complex joins the normal directory', () => {
  const hw = {...make('A10025410','동대문구','휘경동'), name:'휘경SK뷰', homes:900};
  const result = aptLivingPriceRows({
    directory:[hw], prices:{[hw.id]:trades(59.39,145000)},
    months:aptLivingPriceMonths(Date.parse('2026-12-08T00:00Z')),
    priceBasis:'highest-unit-price', householdWeight:true, minimumHouseholds:400,
    referenceHouseholds:{'091f337ddcecf9ff71b39dff':900},
    smallReference:[['동대문구','휘경동','202611','091f337ddcecf9ff71b39dff',[[1,200000]],null,'휘경SK뷰']],
    verifiedSupplement:[['동대문구','휘경동','reference:091f337ddcecf9ff71b39dff','휘경SK뷰','202611',59,0,1,200000]],
  });
  const rows = result.rows.flatMap(row=>row.rankedComparisons).filter(row=>row.name==='휘경SK뷰');
  assert.deepEqual(rows.map(row=>[row.id,row.price]), [[hw.id,144048]]);
});

test('adds only the first Seoul Forest IPark Riverforet phase to the Seongsu representatives',()=>{
  const directory=['트리마제','강변건영','서울숲힐스테이트'].map((name,index)=>({
    ...make('A'+index,'성동구','성수동1가'),name,homes:600,
  }));
  const result=aptLivingPriceRows({directory,
    prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,300000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-07T04:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  }).rows;
  const representatives=result.find(row=>row.name==='성수')!.rankedComparisons;
  assert.deepEqual(representatives.map(row=>row.name),[
    '트리마제','강변건영','서울숲힐스테이트','서울숲아이파크리버포레1차',
  ]);
  const riverforet=representatives.at(-1)!;
  assert.equal(riverforet.homes,825);
  assert.equal(riverforet.price,297004);
  assert.equal(riverforet.sales,2);
  assert.equal(riverforet.tradeKind,0);
  assert.deepEqual(riverforet.coordinates,[37.549848468056,127.04401666258]);
  assert.equal(result.flatMap(row=>row.rankedComparisons).filter(row=>row.name.includes('서울숲아이파크리버포레')).length,1);
});

test('confirmed MOLIT refresh adds distinct Banghwa and Jayang candidates and canonical Gaepo rights',()=>{
  const gaepo={...make('A10022859','강남구','개포동'),homes:6702};
  const {rows}=aptLivingPriceRows({directory:[gaepo],months:aptLivingPriceMonths(Date.parse('2026-12-08T00:00Z')),
    prices:{[gaepo.id]:[['2026-07-30',59.97,280000,12]]}, priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    verifiedSupplement:[['강남구','개포동','large:A10022859','디에이치퍼스티어아이파크','202605',59,1,1,293159.39187]],
  });
  const tier=(name:string)=>rows.find(r=>r.name===name)!;
  assert.deepEqual(tier('방화').rankedComparisons.map(c=>[c.name,c.homes,c.price]),[
    ['방화동성아파트',686,80674],['방화동부센트레빌',407,70131],['방화4단지',680,62322],
  ]);
  assert.deepEqual(tier('자양').rankedComparisons.map(c=>[c.name,c.homes,c.price]),[
    ['롯데캐슬 리버파크 시그니처',878,170079],['자양우성7차',625,160936],
  ]);
  assert.deepEqual(tier('개포').rankedComparisons.map(c=>[c.id,c.tradeKind,c.price]),[['A10022859',1,293159]]);
});

test('keeps one Grangville and adds the requested Wolgye and Jangwi representatives',()=>{
  const complex=(id:string,district:string,dong:string,homes:number,lat:number,lng:number)=>({...make(id,district,dong),homes,coordinates:[lat,lng] as [number,number]});
  const rail=[complex('A13984004','노원구','월계동',3003,37.61897,127.06807),complex('A13984005','노원구','월계동',3930,37.624,127.0658),
    complex('A13905105','노원구','월계동',1281,37.619,127.062),complex('A13615003','성북구','석관동',1998,37.61379,127.06719),
    complex('taereung','노원구','공릉동',1308,37.627,127.070)];
  const {rows,recommendationTiers}=aptLivingPriceRows({directory:rail,
    prices:Object.fromEntries(rail.map(complex=>[complex.id,trades(59,150000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-08T00:00Z')),priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true});
  const reps=(n:string)=>rows.find(r=>r.name===n)!.rankedComparisons;
  assert.deepEqual(reps('광운대').map(r=>r.id),['A13984005','A13984004','A13905105']);
  assert.deepEqual(reps('광운대').slice(0,2).map(r=>r.name),['월계미성·미륭·삼호','한화그랑빌']);
  assert.equal(recommendationTiers.A13984005.name,'광운대');
  assert.deepEqual(reps('장위').map(r=>[r.name,r.price,r.homes]),[
    ['푸르지오 라디우스 파크',147574,1637],['장위자이 레디언트',138673,2840],
  ]);
});

test('preserves official Jangwi Radiant rights when the canonical catalog already contains the complex',()=>{
  const radiant={...make('A10020716','성북구','장위동'),name:'장위자이레디언트',homes:2840};
  const months=aptLivingPriceMonths(Date.parse('2026-12-08T00:00Z'));
  const result=aptLivingPriceRows({directory:[radiant],prices:{},months,priceBasis:'highest-unit-price',
    householdWeight:true,minimumHouseholds:400,
    verifiedSupplement:[['성북구','장위동','large:A10020716','장위자이레디언트','202609',59,1,1,138673.11218]],
  });
  const candidates=result.rows.find(r=>r.name==='장위')!.rankedComparisons.filter(c=>c.name==='장위자이 레디언트');
  assert.deepEqual(candidates.map(c=>[c.id,c.price,c.sales,c.tradeKind]),[['A10020716',138673,1,1]]);
  assert.equal(result.recommendationTiers.A10020716.name,'장위');
});

test('anchors the Garak tier at Helio City rather than the wider Garak-dong center',()=>{
  const point:[number,number]=[37.49752,127.107226];
  const complex={...make('A10025850','송파구','가락동'),name:'헬리오시티아파트',homes:9510,coordinates:point};
  const {rows}=aptLivingPriceRows({directory:[complex],prices:{[complex.id]:trades(59,225000,1)},
    centers:{가락:[37.4961025,127.1179125]},months:month,priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true});
  const row=rows.find(r=>r.name==='가락')!;
  assert.deepEqual(row.anchor,point);
  assert.deepEqual(row.rankedComparisons.map(r=>r.id),['A10025850']);
  assert(rows.some(r=>r.name==='가락시장'));
});

test('Daechi swaps only the requested representative and preserves the exact MOLIT price and map position',()=>{
  const directory=[{...make('A13528105','강남구','대치동'),homes:1140}];
  const result=aptLivingPriceRows({directory,
    prices:{A13528105:trades(84,590000)},months:Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0')),
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true});
  const daechi=result.rows.find(r=>r.name==='대치')!;
  assert.equal(daechi.rankedComparisons.length,1);
  assert.equal(daechi.rankedComparisons[0].name,'대치동부센트레빌');
  assert.equal(daechi.rankedComparisons[0].homes,805);
  assert.deepEqual(daechi.rankedComparisons[0].coordinates,[37.4930864,127.055548]);
  assert.equal(daechi.rankedComparisons[0].representativeArea.minimum,121);
  assert.equal(daechi.rankedComparisons[0].price,Math.round(548000*59/121.74));
  assert.equal(result.rows.filter(r=>r.rankedComparisons.some(c=>c.name==='대치동부센트레빌')).length,1);
});


test('tier markers use the separate latitude and longitude medians of located representatives',()=>{
  const directory=[
    {...make('a','강남구','일원동'),coordinates:[37.481,127.086] as [number,number],homes:500},
    {...make('b','강남구','일원동'),coordinates:[37.485,127.077] as [number,number],homes:500},
    {...make('c','강남구','일원동'),coordinates:[37.490,127.081] as [number,number],homes:500},
    {...make('d','강남구','일원동'),coordinates:undefined,homes:500},
    {...make('noTrades','강남구','일원동'),coordinates:[37.504,127.11] as [number,number],homes:1000},
  ];
  const result=aptLivingPriceRows({directory,prices:{a:trades(59,250000),b:trades(59,240000),c:trades(59,230000),d:trades(84,369999)},
    centers:{일원:[37.504,127.11]},months:month,minimumHouseholds:400,priceBasis:'highest-unit-price'});
  const ilwon=result.rows.find(row=>row.name==='일원')!;
  assert.equal(ilwon.complexCount,4);
  assert.deepEqual(ilwon.anchor,[37.485,127.081]);
});

test('new comparison areas keep the nearby established areas distinct',()=>{
  const point=(id:string,district:string,dong:string)=>({...make(id,district,dong),coordinates:undefined});
  assert.equal(aptLivingAssignment(point('a','광명시','철산동'),{}),'철산');
  assert.equal(aptLivingAssignment(point('b','광명시','광명동'),{}),'광명');
  assert.equal(aptLivingAssignment(point('c','성남시 분당구','삼평동'),{}),'동판교');
  assert.equal(aptLivingAssignment(point('d','성남시 분당구','운중동'),{}),'서판교');
  assert.equal(aptLivingAssignment(point('e','성남시 분당구','분당동'),{}),'분당');
  assert.equal(aptLivingAssignment(point('f','화성시 동탄구','청계동'),{}),'신동탄');
  assert.equal(aptLivingAssignment(point('g','화성시 동탄구','반송동'),{}),'구동탄');
  assert.equal(aptLivingAssignment({...point('h','용인시 수지구','상현동'),name:'광교자이 더 클래스'},{}),'광교');
  assert.equal(aptLivingAssignment({...point('i','용인시 수지구','상현동'),name:'상현엘지자이'},{}),'성복');
  assert.equal(aptLivingAssignment({...point('j','용인시 수지구','풍덕천동'),name:'e편한세상 수지아파트'},{}),'성복');
  assert.equal(aptLivingAssignment({...point('k','용인시 수지구','풍덕천동'),name:'수지파크푸르지오'},{}),'수지');
  assert.equal(aptLivingAssignment({...point('l','용인시 수지구','풍덕천동'),name:'정자뜰마을태영데시앙1차'},{}),'성복');
});


test('only five mutually nearby located non-rental complexes contribute to a production tier', () => {
  const point = (id:string, lng?:number) => ({...make(id,'강남구','도곡동'), homes:650,
    coordinates: lng===undefined ? undefined : [37.49,lng] as [number,number]});
  const priced = [point('rental',127.046),point('missing'),point('center',127.045),point('east',127.063),
    point('west',127.027), point('near1',127.048),point('near2',127.049),point('near3',127.050),point('near4',127.051)];
  const result = aptLivingPriceRows({
    directory:priced, prices:Object.fromEntries(priced.map((c,i) => [c.id,trades(59,350000-i*10000,1)])),
    months:month,priceBasis:'highest-unit-price',minimumHouseholds:400, householdWeight:true,
    representativeSeparationMetres:aptLivingRepresentativeSeparation, excludedRentalIds:new Set(['rental']),
  });
  const row = result.rows.find(t => t.name==='도곡')!;
  assert.deepEqual(row.rankedComparisons.map(c=>c.id),['center','east','near1','near2','near3']);
  assert.ok(aptLivingDistance(priced[2].coordinates!,priced[4].coordinates!)<aptLivingRepresentativeSeparation);
  assert.ok(aptLivingDistance(priced[3].coordinates!,priced[4].coordinates!)>aptLivingRepresentativeSeparation);
  assert.ok(!Object.hasOwn(result.recommendationTiers,'rental'));
  assert.equal(row.eligibleComplexes,8);
  assert.deepEqual(row.assignedMembers.map(({id})=>id).sort(), Object.keys(result.recommendationTiers).sort());
  assert.equal(row.assignedMembers.length, 8);
  assert.ok(row.assignedMembers.some(({id})=>id==='near4'));
  assert.ok(row.assignedMembers.every(({id})=>id!=='rental'));
});

test('finds five comparable priced representatives even if the highest-priced or biggest candidate is incompatible', () => {
  const choices = [
    ['expensive',1000,330_000],
    ['too large',7200,176_000],
    ['one',1000,170_000], ['two',1100,166_000], ['three',1000,155_000],
    ['four',850,142_000], ['five',900,139_000],
  ] as const;
  const directory=choices.map(([id,homes])=>({...make(id,'송파구','잠실동'),homes}));
  const result=aptLivingPriceRows({
    directory, prices:Object.fromEntries(choices.map(([id,,price])=>[id,trades(59,price,1)])),
    months:month, priceBasis:'highest-unit-price', minimumHouseholds:400, householdWeight:true,
    representativeSeparationMetres:aptLivingRepresentativeSeparation,
    representativePriceRatio:aptLivingRepresentativePriceRatio,
    representativeHouseholdRatio:aptLivingRepresentativeHouseholdRatio,
  }).rows.find(row=>row.name==='잠실')!;
  assert.deepEqual(result.rankedComparisons.map(row=>row.id),['one','two','three','four','five']);
  assert.equal(result.candidateComplexes,7);
});

test('distance uses the resolved displayed representative center and excludes known rental references', () => {
  const near = {...make('near','강남구','도곡동'),homes:650,coordinates:[37.478,127.048] as [number,number]};
  const result = aptLivingPriceRows({
    directory:[near],prices:{near:trades(59,250000,1)},months:month,priceBasis:'highest-unit-price',minimumHouseholds:399,
    representativeSeparationMetres:aptLivingRepresentativeSeparation,
    referenceHouseholds:{moved:500,rental:900},smallReference:[
      ['강남구','도곡동','202611','moved',[[1,230000]],[37.478,127.049],'moved'],
      ['강남구','도곡동','202611','rental',[[1,330000]],[37.478,127.049],'reference rental'],
    ],
    resolveRepresentativeLocation:(_area,item)=>item.name==='moved' ? [37.478,127.090] : [37.478,127.047],
    isRentalRepresentative:(_area,item)=>item.name==='reference rental',
  });
  const row=result.rows.find(t=>t.name==='도곡')!;
  assert.deepEqual(row.rankedComparisons.map(c=>c.id),['near']);
  assert.deepEqual(row.rankedComparisons[0].coordinates,[37.478,127.047]);
  assert.deepEqual(row.rankedComparisons[0].sourceCoordinates,near.coordinates);
  assert.equal(row.candidateComplexes,2);
  assert.equal(row.price,250000);
});

test('the verified price archive gives Godeung distinct eligible smaller complexes without widening apartment search',()=>{
  const result=aptLivingPriceRows({directory:[],prices:{},months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    referenceHouseholds:expansionComparables.homes,
    verifiedSupplement:expansionComparables.rows as unknown as AptTierVerifiedRow[]});
  const godeung=result.rows.find(row=>row.name==='고등')!;
  assert.equal(godeung.complexCount,3);
  assert.notEqual(godeung.price,null);
  assert.deepEqual(new Set(godeung.rankedComparisons.map(row=>row.homes)),new Set([543,603,768]));
  assert.ok(godeung.rankedComparisons.every(row=>!row.id && row.representativeArea.minimum>=59));
});

test('separates Ojeon and Hogye without moving unrelated Pyeongchon apartments', async ()=>{
  const {default: locations}=await import('../housing/aptTierRepresentativeLocations.json');
  const {default: review}=await import('../housing/aptTierUiwangReview.json');
  const modern={id:'A43777024',name:'모락산현대',district:'의왕시',dong:'오전동',homes:1614,coordinates:[37.3616823,126.9691789] as [number,number]};
  const canonical=review.complexes.flatMap(entry=>('kaptId' in entry && entry.kaptId
    && entry.canonicalOrdinary && ['오전','호계'].includes(entry.tier)) ? [{
      id:entry.kaptId,name:entry.name,district:entry.district,dong:entry.dong,
      homes:entry.homes,coordinates:entry.coordinates as [number,number],
    }] : []);
  const months=aptLivingPriceMonths(Date.UTC(2026,11,8));
  const {rows}=aptLivingPriceRows({directory:[modern,...canonical], prices:{[modern.id]:trades(79,73000)},
    months,priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    verifiedSupplement:expansionComparables.rows as unknown as AptTierVerifiedRow[],
    referenceHouseholds:expansionComparables.homes,representativeLocations:locations.coordinates});
  assert.ok(!rows.some(r=>r.name==='의왕'));
  const ojeon=rows.find(r=>r.name==='오전')!;
  const hogye=rows.find(r=>r.name==='호계')!;
  const hall=rows.find(r=>r.name==='의왕시청')!;
  assert.deepEqual(new Set(ojeon.rankedComparisons.map(r=>r.name)),new Set(['호계e편한세상','호계2차현대홈타운','모락산현대','의왕더샵캐슬','의왕센트라인데시앙']));
  assert.deepEqual(hogye.rankedComparisons.map(r=>[r.id,r.price]),[['A10022907',126289],['A10025336',112376],['A10023559',111022]]);
  for (const [id,price] of [['A43183405',63057],['A43176406',73778]]) assert.equal(ojeon.rankedComparisons.find(r=>r.id===id)?.price,price);
  assert.equal(aptLivingAssignment({...make('A00000001','안양시 동안구','호계동'),name:'다른 아파트'},{}),'평촌');
  assert.ok(!rows.find(r=>r.name==='평촌')?.rankedComparisons.some(c=>c.id && canonical.some(x=>x.id===c.id)));
  assert.deepEqual(new Set(hall.rankedComparisons.map(r=>r.name)),new Set(['e편한세상고천파크루체','의왕시청역 SK VIEW IPARK','의왕시청역 풍경채어바니티','고천지구 대방디에트르센트럴']));
  assert.equal(hall.rankedComparisons.find(r=>r.name==='의왕시청역 SK VIEW IPARK')?.tradeKind,1);
  assert.ok([...ojeon.rankedComparisons,...hogye.rankedComparisons,...hall.rankedComparisons].every(r=>r.coordinates?.length===2 && r.price>0));
  assert.ok(hall.anchor && hall.anchor[0]>37.345 && hall.anchor[0]<37.35);
});

test('keeps four requested Bisan representatives and excludes both Eunhasu complexes', ()=>{
  const directory=['A10024077','A10023993','A10022506'].map(id=>({
    ...make(id,'안양시 동안구','비산동'),homes:1000,
  }));
  const {rows}=aptLivingPriceRows({directory,prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,100000)])),
    months:aptLivingPriceMonths(Date.UTC(2026,11,8)),priceBasis:'highest-unit-price',minimumHouseholds:400,
    verifiedSupplement:expansionComparables.rows as unknown as AptTierVerifiedRow[],referenceHouseholds:expansionComparables.homes});
  const reps=rows.find(r=>r.name==='비산')!.rankedComparisons;
  assert.equal(reps.length,4);
  assert.ok(reps.every(r=>!r.name.includes('은하수')));
  const xi=reps.find(r=>r.name==='평촌자이퍼스니티')!;
  assert.equal(xi.homes,2737);
  assert.equal(xi.tradeKind,1);
  assert.deepEqual(xi.coordinates,[37.402427,126.945401]);
});


test('tier center follows verified public representative coordinates, including one representative', () => {
  assert.deepEqual(aptRepresentativeMedian([{coordinates:[37.536971796,127.009490193]}]),[37.536971796,127.009490193]);
  assert.deepEqual(aptRepresentativeMedian([{coordinates:[37.55,127.1]},{},{coordinates:[37.57,127.2]}]),[37.56,127.15]);
  assert.equal(aptRepresentativeMedian([{}]),undefined);
});

test('East Pangyo keeps its two existing representatives and selects the three requested replacements', () => {
  const monthWindow=Array.from({length:12},(_, i)=>{const d=new Date(Date.UTC(2025,11+i));return d.toISOString().slice(0,7).replace('-','');});
  const { rows }=aptLivingPriceRows({directory:[],prices:{},months:monthWindow,priceBasis:'highest-unit-price',
    minimumHouseholds:400,householdWeight:true,
    referenceHouseholds:expansionComparables.homes,representativeLocations:expansionComparables.coordinates as unknown as Record<string,[number,number]>,
    verifiedSupplement:expansionComparables.rows as unknown as AptTierVerifiedRow[]});
  const top=rows.find(r=>r.name==='동판교')?.rankedComparisons ?? [];
  assert.equal(top.length,5);
  assert.deepEqual(new Set(top.map(x=>x.name)),new Set(['판교푸르지오그랑블','봇들마을7단지','백현마을2단지','봇들마을8단지','봇들마을9단지']));
  assert.ok(Math.abs(top.reduce((sum,r)=>sum+r.weight,0)-1)<1e-9);
});

test('owner-reviewed representatives replace only the specified complexes and honor archived receipts', () => {
  const directory=[
    {...make('A10022525','강동구','길동'),homes:1299},
    {...make('A15003002','영등포구','영등포동'),homes:2462},
    {...make('A15728009','강서구','내발산동'),homes:2198},
    {...make('A15721007','강서구','마곡동'),homes:1004},
  ];
  const { rows } = aptLivingPriceRows({
    directory, prices: Object.fromEntries(directory.map(c => [c.id,trades(59,275000,1)])),
    months: aptLivingPriceMonths(Date.parse('2026-12-09T08:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
  });
  const tests = [['명일','삼익맨션',768,139405],['북아현','신촌푸르지오',940,181295],
    ['신길','신길파크자이',641,168234],
    ['마곡','마곡엠밸리7단지',1004,137863]] as const;
  for(const [area,name,homes,price] of tests) {
    const actual=rows.find(r=>r.name===area)?.rankedComparisons.find(r=>r.name===name || (area==='마곡' && r.id==='A15721007'));
    assert.equal(actual?.homes,homes,area);
    assert.equal(actual?.price,price,area);
  }
});

test('Jeongja replaces Park River with Tiere One without treating an unverified price as zero or adding a filler', () => {
  const directory=Array.from({length:5},(_,i)=>({...make('jeongja-'+i,'성남시 분당구','정자동'),homes:800,
    name:'정자 검증 '+i, coordinates:[37.365,127.109] as [number,number]}));
  const r=aptLivingPriceRows({
    directory,prices:Object.fromEntries(directory.map(c=>[c.id,trades(59,200000,1)])),
    months:aptLivingPriceMonths(Date.parse('2026-12-09T08:00:00Z')),
    minimumHouseholds:400,householdWeight:true,priceBasis:'highest-unit-price',
    representativeSeparationMetres:aptLivingRepresentativeSeparation,
    resolveRepresentativeLocation:(_area,item)=>item.id==='catalog-28d332097b302b33ffd531077'
      ? [37.36738223,127.11111914] : item.coordinates,
  }).rows.find(row=>row.name==='정자')!;
  assert.equal(r.rankedComparisons.length,4);
  assert.ok(!r.rankedComparisons.some(row=>row.name==='더샵 분당파크리버' || row.name==='더샵 분당티에르원'));
  assert.deepEqual(r.unpricedRepresentatives?.map(c=>[c.name,c.homes,c.price,c.sales]),[['더샵 분당티에르원',873,null,0]]);
  assert.equal(r.price,200000);
  assert.equal(r.rankedComparisons.reduce((sum,row)=>sum+(row.weight??0),0),1);
});
