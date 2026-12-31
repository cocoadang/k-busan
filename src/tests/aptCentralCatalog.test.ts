import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralDistricts,centralDirectory,centralMapDirectory,centralStock,matchCentralTrade,projectCentralSales} from '../housing/aptCentralCatalog';
import {aptLayerCaption, aptMetricCaption, aptMetricDescription, formatAptRatio} from '../housing/aptMetricDisplay';
import {centralLivingPrices} from '../housing/aptCentralTiers';
import {appendAptMapSearchCandidates,findAptMatches} from '../housing/aptSearchMatches';
import {seedCentralArchive,centralHistory,centralReceipt} from '../housing/aptCentralSales';
import type {Firestore} from '@google-cloud/firestore';

test('one K-apt identity per map and search result, six sourced grades and no duplicate points',()=>{
  const original=(row:{region:string})=>['세종특별자치시','대전광역시'].includes(row.region);
  const rows=centralDirectory().filter(original),map=centralMapDirectory().filter(original);
  assert.equal(rows.length,799);
  const points=new Set<string>();
  assert.equal(new Set(rows.map(r=>r.id)).size,799);
  assert.equal(rows.filter(c=>c.region.startsWith('세종')).length,213);
  assert.deepEqual(['분양','혼합','임대'].map(t=>rows.filter(r=>r.central.tenure===t).length),[691,41,67]);
  for(const [i,x] of rows.entries()){
    assert.equal(map[i].id,x.id);
    assert.deepEqual(map[i].grades,x.grades);
    assert.ok(!('outline' in map[i]));
    assert.ok(x.approvalDate && x.roadAddress && x.central.builder && x.details.parkingPerHome>0);
    assert.ok(x.central.areas?.length);assert.equal(x.central.areas.reduce((s,r)=>s+r[1],0),x.homes);
    assert.equal(x.grades.length,6);
    for(const g of x.grades)assert.ok(g.source&&g.label&&Number.isInteger(g.score)&&g.score>=0&&g.score<=10);
    assert.equal(x.grades[1].label.startsWith('BRT ·'),x.region.startsWith('세종'));
    const notice=x.central.schoolByBuilding;
    if(notice && notice.schoolYear!==new Date(Date.now()+32400000).getUTCFullYear()) {
      assert.equal(x.grades[5].schoolAssignment,undefined);
    } else {
      assert.ok(x.grades[5].schoolAssignment?.schools.includes(x.grades[5].label!.split(' · ')[0]));
      assert.equal(x.grades[5].schoolAssignment?.asOf,x.id==='A10023365'?'2026-10-26':'2026-09-20');
    }
    assert.match(x.grades[4].label,/추정/);
    assert.equal(x.details.rentalShare===100,x.central.tenure==='임대');
    points.add(x.coordinates.join(','));
  }
  assert.equal(points.size,799);
  assert.equal(centralStock.A30077402.rentalHomes,2359);
  assert.equal(centralStock.A10024070.rentalHomes,null);
  assert.equal(centralStock.A10027726.roadAddress,'세종특별자치시 가름로 170-14');
});
test('reviewed unit schedules preserve exact residential totals across map and search',()=>{
  const search=new Map(centralDirectory().map(row=>[row.id,row]));
  const map=new Map(centralMapDirectory().map(row=>[row.id,row]));
  for(const [id,homes,total] of [
    ['A10020008',376,25951.62],['A10020289',3048,224548.3109],['A79083401',611,47190.48],
  ] as const){
    const row=search.get(id)!;
    const areas=row.central.areas!;
    assert.equal(row.homes,homes);
    assert.deepEqual(map.get(id)!.central.areas,areas);
    assert.equal(areas.reduce((n,[,count])=>n+count,0),homes);
    assert.equal(areas.reduce((s,[a,count])=>s+Math.round(Number(a)*10000)*count,0),Math.round(total*10000));
  }
  const haemoros=centralStock.A10020008.areas!;
  assert.equal(haemoros.length,7);
  assert.deepEqual([haemoros[0],haemoros[6]],[['39.89',31],['84.90',22]]);
  const oceanCity=centralStock.A10020289.areas!;
  assert.deepEqual([oceanCity[4],oceanCity[7]],[['75.4599',401],['84.9746',813]]);
  assert.deepEqual(centralStock.A79083401.areas!.at(-1),['84.69',126]);
});
const bora={sggCd:'30170',umdNm:'둔산동',jibun:'1812',aptNm:'보라2차',dealYear:'2026',dealMonth:'1',dealDay:'5',floor:'8',excluUseAr:'59.91',dealAmount:'34,500'};
test('shared parcels require an unambiguous name, never attach a sale to the rental complex',()=>{
  assert.equal(matchCentralTrade('30170',bora),'A30212012');
  assert.equal(matchCentralTrade('30170',{...bora,aptNm:'보라1단지'}),undefined);
  assert.equal(matchCentralTrade('30170',{...bora,aptNm:'보라'}),undefined);
  assert.equal(matchCentralTrade('30170',{...bora,umdNm:'관저동',jibun:'1148',aptNm:'구봉마을주공8-1'}),'A30272306');
  assert.equal(matchCentralTrade('30170',{...bora,umdNm:'관저동',jibun:'999',aptNm:'원앙마을4'}),undefined);
  assert.equal(matchCentralTrade('30170',{...bora,jibun:'1388',aptNm:'한마루아파트'}),undefined);
  assert.equal(matchCentralTrade('36110',bora),undefined);
});
test('direct sales, cancellations, invalid dates, duplicate contracts and search coverage',()=>{
  const projection=projectCentralSales('30170','202601',[bora,bora,{...bora,dealingGbn:'직거래'},
    {...bora,cdealType:'O'},{...bora,floor:'10',cdealDay:'2026-01-07'},{...bora,aptNm:'보라1단지'}]);
  assert.deepEqual(projection.audit,{fetched:6,active:1,direct:1,cancelled:2,unlinked:1});
  assert.deepEqual(projection.cancelled.A30212012,['2026-01-05|59.91|34500|10']);
  assert.throws(()=>projectCentralSales('30170','202601',[{...bora,dealDay:'32'}]));
  const query={minimum:0,maximum:100000,workplaces:[]};
  const {feed,unranked}=appendAptMapSearchCandidates(query,{directory:[],prices:{}},{
    directory:centralDirectory(),prices:projection.sales,fallbackPrices:{},recordedSaleIds:['A30212012']});
  assert.deepEqual(findAptMatches(query,feed).map(x=>x.complex.id),['A30212012']);
  assert.equal(unranked.filter(x=>x.reason==='rental').length,Object.values(centralStock).filter(x=>x.tenure==='임대').length);
});
test('all regions share one price scale, never count rental-only sites or sub-59 sales',()=>{
  const ids=['36110','30170'].map(d=>Object.keys(centralStock).find(id=>centralStock[id].lawd===d&&centralStock[id].homes>400&&centralStock[id].tenure==='분양')!);
  const out=centralLivingPrices([{sales:{[ids[0]]:[['2026-01-01',59,28000,2],['2026-01-01',50,88000,2]],
    [ids[1]]:[['2026-01-01',59,30000,5]],A30077402:[['2026-01-01',59,50000,4]]}}],
    {minimumArea:59,minimumHouseholds:400,limit:5,median:rows=>rows[0].coordinates,
      baseline:[{name:'압구정',price:375900}],
      ranks:rows=>{
        assert.equal(rows.length,3);
        assert.equal(rows[0].name,'압구정');
        return new Map(rows.sort((a,b)=>b.price!-a.price!).map((row,index)=>[row.name,{rank:1+index,priceBandRank:1+index}]));
      }});
  assert.deepEqual(out.centralRows.map(r=>[r.price,r.score]),[[30000,2],[28000,3]]);
  assert.equal(out.centralTiers[ids[0]].rank,3);
  assert.equal(out.centralTiers[ids[1]].rank,2);
  assert.equal(out.centralTiers.A30077402,undefined);
});
test('36 months seeded once, failures retried, history consistent and no rental history',async()=>{
  const saved=new Map<string,any>();
  const snap=(id:string)=>({id,exists:saved.has(id),get:(k:string)=>saved.get(id)?.[k],data:()=>saved.get(id)});
  const doc=(id:string)=>({id,get:async()=>snap(id)});
  const db={doc,collection:()=>({doc}),getAll:async(...refs:any[])=>refs.filter(x=>x.id).map(x=>snap(x.id)),
    runTransaction:async(fn:any)=>fn({get:(ref:any)=>ref.get(),set:(r:any,v:unknown)=>saved.set(r.id,v)})} as unknown as Firestore;
  let calls=0;
  const download=async(_key:string,d:string,m:string)=>{
    if(++calls===1)throw Error('transient');
    return d==='30170'&&m==='202601'?[bora]:[];
  };
  const months=Array.from({length:36},(_,i)=>String(2024+Math.floor(i/12))+String(1+i%12).padStart(2,'0'));
  await seedCentralArchive(db,download,'test',months);
  await seedCentralArchive(db,download,'test',months);
  assert.equal(calls,36*centralDistricts.length+1);
  assert.equal((await centralReceipt(db)).complete,true);
  assert.equal((await centralHistory(db,'A30212012',months)).rows.length,1);
  assert.equal((await centralHistory(db,'A30274509',months)).rows.length,0);
});

test('a common transaction name must match the disclosed building number within the verified block range',()=>{
  for(const [id,x] of Object.entries(centralStock)){
    if(!x.sharedContract)continue;
    const [aptNm,first,last]=x.sharedContract;
    const codes=x.sharedBuildings??Array.from({length:last-first+1},(_,i)=>first+i);
    assert.equal(new Set(codes).size,x.blocks);
    const input={umdNm:x.dong,jibun:x.lots[0],aptNm};
    for (const i of codes)assert.equal(matchCentralTrade(x.lawd,{...input,aptDong:i+'동'}),id);
    for (const aptDong of ['', ' ', '999', 'A', '미공개'])assert.equal(matchCentralTrade(x.lawd,{...input,aptDong}),undefined);
  }
  assert.equal(matchCentralTrade('36110',{umdNm:'도담동',jibun:'666',aptNm:'라온프라이빗시티 Ⅱ'}),'A33980029');
  assert.equal(matchCentralTrade('36110',{umdNm:'도담동',jibun:'666',aptNm:'라온프라이빗시티 Ⅰ'}),undefined);
  assert.equal(matchCentralTrade('30170',{umdNm:'정림동',jibun:'산23-21',aptNm:'한화포레나대전월평공원1단지'}),'A10020070');
});

test('housing counts, original supply and parcel-only references remain distinct',()=>{
  const rows=centralDirectory();
  const at=(id:string)=>rows.find(x=>x.id===id)!;
  assert.equal(at('A30530111').homes,180);
  assert.equal(at('A30530111').details.parkingPerHome,508/412);
  assert.equal(at('A30217005').homes,153);
  assert.equal(at('A30217005').details.rentalShare,4100/168);
  assert.equal(at('A10020650').central.tenure,'혼합');
  assert.equal(centralStock.A10020650.evidence?.rentalBasis,'최초 공급');
  assert.equal(at('A10020650').details.rentalShare,undefined);
  assert.equal(at('A10024070').details.rentalShare,undefined);
  assert.equal(at('A33980012').central.ratios?.length,2);
  assert.equal(at('A30676604').details.coverageRatio,17.93);
  assert.equal(at('A30181901').details.coverageRatio,undefined);
  const estimates=rows.filter(x=>x.central.ratios);
  assert.equal(estimates.length,85);
  assert.equal(estimates.filter(x=>x.central.ratios!.every(r=>r.values.every(n=>n!=null))).length,78);
  assert.equal(at('A30175105').details.coverageRatio,24.12);
  assert.equal(at('A30175105').details.floorAreaRatio,undefined);
  for(const x of estimates){
    const raw=centralStock[x.id].ratios;
    assert.equal(x.details.floorAreaRatio,raw[0]??undefined);
    assert.equal(x.details.coverageRatio,raw[1]??undefined);
    if(x.id!=='A30275701' && x.id!=='A61777010')assert.deepEqual(raw,[null,null]);
    const refs=centralStock[x.id].evidence!.ratioReference!;
    assert.deepEqual(x.central.ratios!.map(row=>row.values),refs.map(r=>r.ratios));
    for(const r of refs){
      const [floor,coverage]=r.ratios;
      assert.ok((floor!=null || coverage!=null) && (floor==null || floor>0));
      assert.ok((coverage==null || (coverage>0 && coverage<=100)) && r.source.startsWith('https://'));
    }
  }
});

test('regional references supply only missing columns and leave management and scoring inputs separate',()=>{
  const rows=new Map(centralDirectory().map(x=>[x.id,x]));
  const map=new Map(centralMapDirectory().map(x=>[x.id,x]));
  const cases=[
    ['A10021079',198.7,34.9],
    ['A30275701',282.5,21],
    ['A60476206',262.35,19.28],
    ['A60608002',154.06,38.41],
    ['A60711001',161.52,34.18],
    ['A61175110',125.76,12.98],
    ['A61203013',253.368,18.266],
    ['A61203018',290,11],
    ['A61203019',255,16],
    ['A61203028',266,15],
    ['A61777010',383,30],
    ['A79075204',125.82,12.14],
    ['A79117004',258,20],
    ['A79176204',190,17],
    ['A79177604',249,22],
  ] as const;
  for(const [id,floor,coverage] of cases){
    const x=centralStock[id],row=rows.get(id)!;
    const [ref]=x.evidence!.ratioReference!;
    assert.ok('reviewedAt' in ref && ref.reviewedAt==='2027-01-01');
    assert.ok('crossChecks' in ref && Array.isArray(ref.crossChecks) && ref.crossChecks.some(url=>url!==ref.source));
    assert.deepEqual(row.central.ratios,map.get(id)!.central.ratios);
    const expected=[floor,coverage];
    for(const j of [0,1] as const){
      assert.equal(ref.ratios[j],x.ratios[j]==null?expected[j]:null,id);
      assert.equal(formatAptRatio(x.ratios[j]??undefined,row.central.ratios,j),formatAptRatio(expected[j]),id);
    }
  }
  assert.deepEqual(centralStock.A30275701.ratios,[282.5,null]);
  assert.deepEqual(centralStock.A61777010.ratios,[null,30]);
  assert.deepEqual(centralStock.A61180706.ratios,[401,null]);
  assert.equal(rows.get('A61180706')!.central.ratios,undefined);
  assert.equal(rows.get('A60706001')!.details.parkingPerHome,undefined);
  const rose=rows.get('A10022350')!;
  assert.equal(rose.homes,140);
  assert.deepEqual(rose.central.areas,[['19.83',1],['66.85',30],['67.97',35],['73.36',20],
    ['81.25',3],['81.26',37],['81.68',1],['81.69',3],['83.48',10]]);
  assert.equal(rose.central.areas!.reduce((total,[,n])=>total+n,0),rose.homes);
  assert.equal(rose.details.parkingPerHome,99/141);
  assert.deepEqual(map.get(rose.id)!.central.areas,rose.central.areas);
});

test('Busan ratio cross-checks supplement missing records without combining sites or changing raw ratios',()=>{
  const rows=new Map(centralDirectory().map(x=>[x.id,x]));
  const map=new Map(centralMapDirectory().map(x=>[x.id,x]));
  const cases=[
    ['A10023040',['양정동 531','양정동 537'],[[274.27,17.14],[139.06,22.26]]],
    ['A10026157',['명지동 3399'],[[219.82,18.14]]],
    ['A10027986',['구서동 162-4'],[[925,67]]],
    ['A61772810',['모라동 991'],[[575.62,58.2]]],
  ] as const;
  for(const [id,parcels,values] of cases){
    const raw=centralStock[id], refs=raw.evidence!.ratioReference!;
    assert.deepEqual(raw.ratios,[null,null]);
    assert.deepEqual(refs.map(r=>'parcel' in r && r.parcel),parcels);
    for(const r of refs){
      assert.ok('reviewedAt' in r && r.reviewedAt==='2026-12-31');
      assert.ok('verification' in r && r.verification && 'conflict' in r && r.conflict);
      assert.ok('crossChecks' in r && Array.isArray(r.crossChecks) && r.crossChecks.length>=2);
    }
    const display=rows.get(id)!.central.ratios!;
    assert.deepEqual(display.map(r=>r.values),values);
    assert.deepEqual(map.get(id)!.central.ratios,display);
  }
  const blocks=rows.get('A10023040')!.central.ratios;
  assert.equal(formatAptRatio(undefined,blocks),'1단지 274.27%\n2단지 139.06%');
  assert.equal(formatAptRatio(undefined,blocks,1),'1단지 17.14%\n2단지 22.26%');
});

test('display keeps the figures, sources and missing values distinct from review notes',()=>{
  const rows=centralDirectory();
  for(const x of rows){
    assert.equal('evidence' in x.central,false);
    for(const metric of x.grades){
      const text=aptMetricCaption(metric.label)+' '+aptMetricDescription(metric.summary);
      assert.doesNotMatch(text,/추정|미확인|미측정|참고값/);
      if(metric.source?.includes('copernicus-dem'))assert.match(text,/주변 고도차 [0-9.]+m .*© OpenStreetMap contributors .*COPERNICUS/);
    }
  }
  const data=(id:string)=>rows.find(row=>row.id===id)!.central.ratios;
  assert.equal(formatAptRatio(undefined,data('A33980012')), '5단지 160.3%\n6단지 161.98%');
  assert.equal(formatAptRatio(undefined,data('A10022324')), '—');
  assert.equal(formatAptRatio(undefined,data('A10022324'),1), '21.74%');
  assert.equal(formatAptRatio(0), '0%');
  assert.equal(aptLayerCaption('주거지 참고선 · 단지 경계 미확인 © OpenStreetMap'),'주거지 외곽 © OpenStreetMap');
  assert.equal(aptLayerCaption('건물 윤곽 참고선 · 대지 경계 아님 · 국토교통부 GIS건물통합정보(브이월드)'), '건물 윤곽 · 국토교통부 GIS건물통합정보(브이월드)');
  assert.equal(aptLayerCaption('단지 경계 · 국토교통부 브이월드'),'단지 경계 · 국토교통부 브이월드');
  assert.equal(formatAptRatio(undefined), '—');
  assert.equal(aptMetricCaption('추정 · 단지 주변 지면고도차 11.7m'), '단지 주변 지면고도차 11.7m');
  assert.equal(aptMetricCaption('서울문래초등학교 (인근 학교 추정) · 경계 직선거리 123m · 횡단 미확인'), '서울문래초등학교 · 경계 직선거리 123m');
});

test('legacy school notes never hide the source credit or imply a confirmed safe crossing',()=>{
  const caption=aptMetricCaption('서울대방초등학교 · 초품아 · 경계 직선거리 5.33m · 차도 미확인 · 우선 반영');
  assert.equal(caption,'서울대방초등학교 · 경계 직선거리 5.33m');
  const description=aptMetricDescription('지도상 보행로가 표시됩니다. 차도 유무가 확인되지 않아 요청에 따라 우선 10점으로 표시합니다. © OpenStreetMap contributors 실제 교문과 통학로는 확인하지 않았습니다.');
  assert.equal(description,'지도상 보행로가 표시됩니다. © OpenStreetMap contributors');
});

test('only a reviewed, currently ranked peer can cover a missing neighborhood beyond its anchor',()=>{
  const peers=['A10023692','A30531305','A30276303','A10023716','A30530802','A30531303'];
  const compute=(ids:string[])=>centralLivingPrices([{sales:Object.fromEntries(ids.map(id=>[id,[['2026-03-03',84,55000,9]]]))}],
    {minimumArea:59,minimumHouseholds:400,limit:5,median:()=>[36.1,127.1],
      ranks:rows=>new Map(rows.map((r,index)=>[r.name,{rank:index+1,priceBandRank:index+1}]))});
  const out=compute(peers);
  const expected=['A10024590','A10022344','A30283501','A30283702','A30580101','A30580102'];
  const representatives=out.centralRows.flatMap(row=>row.rankedComparisons.map(r=>r.id));
  assert.deepEqual(representatives.sort(),peers.slice().sort());
  for(const [i,id] of expected.entries()){
    const tier=out.centralTiers[id];
    assert.equal(tier.nearbyRepresentative,peers[i]);
    assert.equal(tier.rank,out.centralTiers[peers[i]].rank);
    assert.ok(tier.nearbyMetres!<=1000);
    assert.equal(centralStock[id].lawd,centralStock[peers[i]].lawd);
    assert.equal(compute(peers.filter(p=>p!==peers[i])).centralTiers[id],undefined);
  }
  for(const id of ['A10024701','A33985301','A33987201','A36394101'])assert.equal(out.centralTiers[id],undefined);
});

test('ranked city anchors can fill only nearby gaps, and never become extra comparables',()=>{
  const out=centralLivingPrices([{sales:{
    A30575501:[['2026-05-03',84,48000,8]],A33980705:[['2026-01-03',62,25000,4]]}}],
    {minimumArea:59,minimumHouseholds:400,limit:5,median:rows=>rows[0].coordinates,
     ranks:rows=>new Map(rows.map((row,index)=>[row.name,{rank:1+index,priceBandRank:1+index}]))});
  assert.equal(out.centralRows.length,2);
  assert.equal(out.centralTiers.A30575501.nearbyMetres,undefined);
  assert.equal(out.centralTiers.A10020932.name,'대전 유성구 어은동');
  assert.ok(out.centralTiers.A10020932.nearbyMetres! < 400);
  assert.equal(out.centralTiers.A10021691.name,'세종 조치원읍 침산리');
  assert.equal(out.centralTiers.A33985301,undefined);
  assert.equal(out.centralTiers.A10024701,undefined);
  for(const [id,tier] of Object.entries(out.centralTiers)){
    assert.equal(tier.name.startsWith('세종'),centralStock[id].lawd==='36110');
    assert.notEqual(centralStock[id].tenure,'임대');
    if(tier.nearbyMetres!=null)assert.ok(tier.nearbyMetres<=(centralStock[id].homes>=1000?2000:1000));
  }
});

test('private transactions and historic comparables cannot become brokered prices',async()=>{
  const direct={...bora,dealingGbn:'직거래'};
  const p=projectCentralSales('30170','202601',[direct,direct,...['2','12','28','29'].map(dealDay=>({...direct,dealDay})),
    {...direct,dealDay:'31',cdealType:'O'},{...direct,dealDay:'30',cdealDay:'2026-02-01'}]);
  assert.deepEqual(p.sales,{});
  assert.deepEqual(p.cancelled,{});
  assert.equal(p.directCounts.A30212012,5);
  assert.equal(p.audit.cancelled,2);
  const snapshot:any={month:'202601',salesJson:'{}',directCountsJson:JSON.stringify(p.directCounts),referenceDirectJson:JSON.stringify(p.directReferences)};
  const db={collection:()=>({doc:()=>({})}),getAll:async()=>[{exists:true,get:(k:string)=>snapshot[k]}]} as unknown as Firestore;
  const h=(id:string,months=['202601'])=>centralHistory(db,id,months);
  const r=await h('A30212012');
  assert.deepEqual(r.rows,[]);
  assert.deepEqual(r.reference?.examples.map(x=>x[0]),['2026-01-29','2026-01-28','2026-01-12']);
  assert.equal((await h('A30212012',['202601','202602'])).reference,undefined);
  assert.equal((await h('A30274509')).reference,undefined);
  assert.equal((await h('A10024397')).reference?.label,'연립·다세대 매매');
  assert.equal((await h('A10022644')).reference?.label,'전세 보증금');
  snapshot.salesJson=JSON.stringify({A30212012:[['2026-01-20',60,30100,5]],A10024397:[['2026-01-20',60,30100,5]]});
  assert.equal((await h('A30212012')).reference,undefined);
  assert.equal((await h('A10024397')).reference,undefined);
});

test('a supplier error preserves checked district-months but never fills a missing or corrupt month',async()=>{
  const months=Array.from({length:36},(_,i)=>String(2024+Math.floor(i/12))+String(1+i%12).padStart(2,'0'));
  const opts={version:'sejong-daejeon-20261230-v2',salesJson:'{}',directCountsJson:'{}',
    audit:{active:0,fetched:1,direct:0,cancelled:0,unlinked:1}};
  const saved=new Map<string,any>();
  const snap=(id:string)=>({id,exists:saved.has(id),get:(k:string)=>saved.get(id)?.[k],data:()=>saved.get(id)});
  const doc=(id:string)=>({id,get:async()=>snap(id)});
  const db={doc,collection:()=>({doc}),getAll:async(...refs:any[])=>refs.filter(x=>x.id).map(x=>snap(x.id)),
    runTransaction:async(fn:any)=>fn({get:(ref:any)=>ref.get(),set:(r:any,v:unknown)=>saved.set(r.id,v)})} as unknown as Firestore;
  for(const lawd of centralDistricts)for(const month of months)
    saved.set(lawd+'_'+month,{...opts,lawd,month});
  const salesJson=JSON.stringify({A30212012:[['2026-01-01',59,30000,8]]});
  saved.set('30170_202601',{...opts,lawd:'30170',month:'202601',salesJson, audit:{...opts.audit,unlinked:0,active:1}});
  saved.set('36110_202605',{...opts,lawd:'36110',month:'202605',directCountsJson:'{"A10022653":1}', audit:{...opts.audit,unlinked:0,direct:1}});
  const download=async()=>{throw Error('MOLIT_HTTP_429')};
  const current=saved.get('36110_202601');
  saved.delete('36110_202601');
  await seedCentralArchive(db,download,'test',months);
  assert.equal((await centralReceipt(db)).complete,false);
  assert.equal((await centralReceipt(db)).written,36*centralDistricts.length-1);
  saved.set('36110_202601',{...current,salesJson});
  await seedCentralArchive(db,download,'test',months);
  assert.equal((await centralReceipt(db)).complete,false);
  saved.set('36110_202601',current);
  await seedCentralArchive(db,download,'test',months);
  const r=await centralReceipt(db);
  assert.equal(r.complete,true);
  assert.equal(r.active,1);
  assert.equal(r.reused,36*centralDistricts.length);
  assert.equal(r.refreshIssue,'MOLIT_HTTP_429');
  assert.equal((await centralHistory(db,'A10022653',months)).reference?.examples[0][0],'2026-05-20');
  assert.equal((await centralHistory(db,'A10022653',months)).rows.length,0);
  saved.set('36110_202605',{...opts,lawd:'36110',month:'202605'});
  assert.equal((await centralHistory(db,'A10022653',months)).reference,undefined);
});

test('Naedong Sinseong keeps six residential buildings and one identity across the two street addresses',()=>{
  const match=centralDirectory().filter(x=>x.id==='A10021692');
  assert.equal(match.length,1);
  const [row]=match;
  assert.equal(row.homes,30+30+40+40+40+40);
  assert.equal(row.central.blocks,6);
  assert.equal(row.roadAddress,'대전광역시 서구 동서대로1014번길 26');
  assert.ok(row.central.aliases?.includes('대전광역시 서구 동서대로1014번길 25'));
  assert.ok(row.central.aliases?.includes('대전광역시 서구 내동 28-4'));
  assert.deepEqual(centralStock[row.id].lots,['27-3']);
  assert.deepEqual(centralStock[row.id].aliases,['신성']);
  assert.equal(matchCentralTrade('30170',{umdNm:'내동',jibun:'28-4',aptNm:'신성'}),undefined);
});

test('supplier reconciliation preserves working prices on outage, validates rounded areas and respects cancellations',async()=>{
  const months=Array.from({length:36},(_,i)=>String(2024+Math.floor(i/12))+String(1+i%12).padStart(2,'0'));
  const opts={version:'regional-20261230-v7',salesJson:'{}',directCountsJson:'{}',
    audit:{active:0,fetched:1,direct:0,cancelled:0,unlinked:1}};
  const saved=new Map<string,any>();
  const snap=(id:string)=>({id,exists:saved.has(id),get:(k:string)=>saved.get(id)?.[k],data:()=>saved.get(id)});
  const doc=(id:string)=>({id,get:async()=>snap(id)});
  const db={doc,collection:()=>({doc}),getAll:async(...refs:any[])=>refs.filter(x=>x.id).map(x=>snap(x.id)),
    runTransaction:async(fn:any)=>fn({get:(ref:any)=>ref.get(),set:(r:any,v:unknown)=>saved.set(r.id,v)})} as unknown as Firestore;
  for(const lawd of centralDistricts)for(const month of months)
    saved.set(lawd+'_'+month,{...opts,lawd,month});
  const district='26320',month='202505',id='A10020621';
  const trade={sggCd:district,umdNm:'덕천동',jibun:'361',aptNm:'포레나부산덕천3차',buildYear:'2025',
    dealYear:'2025',dealMonth:'05',dealDay:'15',floor:'3',excluUseAr:'84.9179',dealAmount:'57000',dealingGbn:'중개거래'};
  const original={...opts,month,lawd:district,cancellationsPrefiltered:true,fetchedAt:'2026-12-30T05:46:00Z',
    salesJson:JSON.stringify({[id]:[['2025-05-15',84.92,57000,3]]}),audit:{...opts.audit,active:1,unlinked:0}};
  const key=district+'_'+month;
  saved.set(key,original);
  saved.set('47113_'+month,{...opts,month,lawd:'47113',cancellationsPrefiltered:true});
  let calls=0;
  const attempt=async(download:Parameters<typeof seedCentralArchive>[1])=>{
    for(const k of saved.keys())if(k.startsWith('apt_search_v1/'))saved.delete(k);
    await seedCentralArchive(db,download,'test',months,undefined,true);
    return centralReceipt(db);
  };
  const failed=await attempt(async()=>{calls++;throw Error('MOLIT_HTTP_TIMEOUT')});
  assert.equal(calls,2);
  assert.equal(failed.official.failure,'MOLIT_HTTP_TIMEOUT');
  assert.equal(failed.official.verified,0);
  assert.equal(failed.complete,true);
  assert.equal(saved.get(key),original);
  const held=await attempt(async()=>[{...trade,dealAmount:'50000'}]);
  assert.equal(held.official.held,1);
  assert.deepEqual(held.official.review,[{id,month,district,reason:'price-or-id',count:1}]);
  assert.equal(held.byDistrict[district].months,36);
  assert.equal(held.byDistrict[district].active,1);
  assert.equal(saved.get(key),original);
  const valid=await attempt(async()=>[trade]);
  assert.equal(valid.official.verified,1);
  assert.equal(JSON.parse(saved.get(key).salesJson)[id][0][1],84.9179);
  saved.set(key,original);
  const cancelled=await attempt(async()=>[{...trade,cdealType:'O',cdealDay:'20250517'}]);
  assert.equal(cancelled.official.verified,1);
  assert.equal(saved.get(key).audit.cancelled,1);
  assert.equal(saved.get(key).salesJson,'{}');
});

test('backfill pauses on an outage, rotates identity holds and respects the hourly lease',async()=>{
  const {resumeHistoricalImports}=await import('../housing/aptCentralSales');
  const state:Record<string,any>={};
  const doc={get:async()=>({get:(k:string)=>state[k]}),set:(v:object)=>Object.assign(state,v)};
  const months=['202401','202402','202403'];
  const docs=months.map(month=>({id:'26110_'+month,get:(k:string)=>k==='lawd'?'26110':month}));
  const db={doc:()=>doc,collection:()=>({where:()=>({select:()=>({get:async()=>({docs})})}),doc:(id:string)=>({id})}),
    runTransaction:async(fn:any)=>fn({get:()=>doc.get(),set:(_:any,v:object)=>doc.set(v)})} as unknown as Firestore;
  const called:string[]=[];
  const load=async(_key:string,_lawd:string,m:string):Promise<never>=>{
    called.push(m);throw Error(m==='202401'?'MOLIT_UNRESOLVED_REPLACEMENT':'MOLIT_HTTP_TIMEOUT');
  };
  const first=await resumeHistoricalImports(db,load,'test',months,0);
  assert.deepEqual(first,{verified:0,held:1,remaining:3,issue:'MOLIT_HTTP_TIMEOUT'});
  assert.equal(await resumeHistoricalImports(db,load,'test',months,1000),undefined);
  await resumeHistoricalImports(db,load,'test',months,3600_000);
  assert.deepEqual(called,['202401','202402','202402']);
});

test('new year rolls the chart without dropping an unreconciled district-month',async()=>{
  const {archiveCohort,historicalImportMonths}=await import('../housing/aptCentralSales');
  const december=historicalImportMonths(['202610','202611','202612']);
  const january=historicalImportMonths(['202611','202612','202701']);
  assert.equal(archiveCohort.length,36);
  assert.equal(december.length*18,594);
  assert.equal(january.length*18,612);
  assert.deepEqual(january,[...december,'202610']);
  assert.equal(january[0],'202401');
  assert.deepEqual(historicalImportMonths(['202701','202702','202703']),archiveCohort);
});
