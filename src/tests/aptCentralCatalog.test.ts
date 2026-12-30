import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralDirectory,centralMapDirectory,centralStock,matchCentralTrade,projectCentralSales} from '../housing/aptCentralCatalog';
import {centralLivingPrices} from '../housing/aptCentralTiers';
import {appendAptMapSearchCandidates,findAptMatches} from '../housing/aptSearchMatches';
import {seedCentralArchive,centralHistory,centralReceipt} from '../housing/aptCentralSales';
import type {Firestore} from '@google-cloud/firestore';

test('one K-apt identity per map and search result, six sourced grades and no duplicate points',()=>{
  const rows=centralDirectory(),map=centralMapDirectory();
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
    assert.equal(x.grades[5].schoolDistanceReference,'nearby-school');
    assert.equal(x.grades[5].schoolAssignment,undefined);
    assert.match(x.grades[4].label,/추정/);
    assert.equal(x.details.rentalShare===100,x.central.tenure==='임대');
    points.add(x.coordinates.join(','));
  }
  assert.equal(points.size,799);
  assert.equal(centralStock.A30077402.rentalHomes,2359);
  assert.equal(centralStock.A10024070.rentalHomes,null);
  assert.equal(centralStock.A10027726.roadAddress,'세종특별자치시 가름로 170-14');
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
  assert.equal(unranked.filter(x=>x.reason==='rental').length,67);
});
test('local tiers split by city, never count rental-only sites or sub-59 sales',()=>{
  const ids=['36110','30170'].map(d=>Object.keys(centralStock).find(id=>centralStock[id].lawd===d&&centralStock[id].homes>400&&centralStock[id].tenure==='분양')!);
  const out=centralLivingPrices([{sales:{[ids[0]]:[['2026-01-01',59,28000,2],['2026-01-01',50,88000,2]],
    [ids[1]]:[['2026-01-01',59,30000,5]],A30077402:[['2026-01-01',59,50000,4]]}}],
    {minimumArea:59,minimumHouseholds:400,limit:5,median:rows=>rows[0].coordinates,
      ranks:rows=>new Map(rows.map((row,index)=>[row.name,{rank:1+index,priceBandRank:1+index}]))});
  assert.deepEqual(out.centralRows.map(r=>[r.price,r.score]),[[28000,1],[30000,1]]);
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
  assert.equal(calls,217);
  assert.equal((await centralReceipt(db)).complete,true);
  assert.equal((await centralHistory(db,'A30212012',months)).rows.length,1);
  assert.equal((await centralHistory(db,'A30274509',months)).rows.length,0);
});

test('a common transaction name must match the disclosed building number within the verified block range',()=>{
  for(const [id,x] of Object.entries(centralStock)){
    if(!x.sharedContract)continue;
    const [aptNm,first,last]=x.sharedContract;
    assert.equal(last-first+1,x.blocks);
    const input={umdNm:x.dong,jibun:x.lots[0],aptNm};
    for (let i=first;i<=last;i++)assert.equal(matchCentralTrade(x.lawd,{...input,aptDong:i+'동'}),id);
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
  assert.equal(at('A10020650').central.evidence?.rentalBasis,'최초 공급');
  assert.equal(at('A10020650').details.rentalShare,5000/997);
  assert.equal(at('A10024070').details.rentalShare,undefined);
  assert.equal(at('A33980012').central.evidence?.ratioReference?.length,2);
  assert.equal(at('A30676604').details.coverageRatio,17.93);
  assert.equal(at('A30181901').details.coverageRatio,undefined);
  const estimates=rows.filter(x=>x.central.evidence?.ratioReference);
  assert.ok(estimates.length>=40);
  for(const x of estimates){
    assert.equal(x.details.floorAreaRatio,undefined);
    assert.equal(x.details.coverageRatio,undefined);
    for(const r of x.central.evidence!.ratioReference!){
      assert.ok(r.ratios[0]!>0 && r.ratios[1]!>0 && r.ratios[1]!<=100 && r.source.startsWith('https://'));
    }
  }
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
  for(const lawd of ['30110','30140','30170','30200','30230','36110'])for(const month of months)
    saved.set(lawd+'_'+month,{...opts,lawd,month});
  const salesJson=JSON.stringify({A30212012:[['2026-01-01',59,30000,8]]});
  saved.set('30170_202601',{...opts,lawd:'30170',month:'202601',salesJson, audit:{...opts.audit,unlinked:0,active:1}});
  saved.set('36110_202605',{...opts,lawd:'36110',month:'202605',directCountsJson:'{"A10022653":1}', audit:{...opts.audit,unlinked:0,direct:1}});
  const download=async()=>{throw Error('MOLIT_HTTP_429')};
  const current=saved.get('36110_202601');
  saved.delete('36110_202601');
  await seedCentralArchive(db,download,'test',months);
  assert.equal((await centralReceipt(db)).complete,false);
  assert.equal((await centralReceipt(db)).written,215);
  saved.set('36110_202601',{...current,salesJson});
  await seedCentralArchive(db,download,'test',months);
  assert.equal((await centralReceipt(db)).complete,false);
  saved.set('36110_202601',current);
  await seedCentralArchive(db,download,'test',months);
  const r=await centralReceipt(db);
  assert.equal(r.complete,true);
  assert.equal(r.active,1);
  assert.equal(r.reused,216);
  assert.equal(r.refreshIssue,'MOLIT_HTTP_429');
  assert.equal((await centralHistory(db,'A10022653',months)).reference?.examples[0][0],'2026-05-20');
  assert.equal((await centralHistory(db,'A10022653',months)).rows.length,0);
  saved.set('36110_202605',{...opts,lawd:'36110',month:'202605'});
  assert.equal((await centralHistory(db,'A10022653',months)).reference,undefined);
});
