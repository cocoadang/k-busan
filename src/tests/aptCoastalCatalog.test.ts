import {regionalAccessRows} from '../housing/aptRegionalAccess';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralDirectory, centralMapDirectory, centralStock, centralDistricts, matchCentralTrade, regionalCity} from '../housing/aptCentralCatalog';
import {centralLivingPrices} from '../housing/aptCentralTiers';
import {aptLivingPriceRanks} from '../housing/aptTierScale';
import type {Sale} from '../housing/aptBudgetSales';

test('Busan and Pohang identities, georeferences, grades, unit counts and rail/bus labels agree across both directories',()=>{
  const rows=centralDirectory(), mapped=centralMapDirectory();
  assert.equal(centralDistricts.length,24);
  assert.equal(new Set(centralDistricts).size,24);
  assert.equal(new Set(rows.map(x=>x.coordinates.join())).size,rows.length);
  assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
  assert.deepEqual(mapped.map(x=>x.id),rows.map(x=>x.id));
  const districts=new Set<string>();
  for(const [i,row] of rows.entries()){
    const x=centralStock[row.id];
    districts.add(x.lawd);
    const bus=x.lawd.startsWith('47');
    if(!bus&&!x.lawd.startsWith('26'))continue;
    assert.equal(row.region,bus?'경상북도 포항시':'부산광역시');
    assert.equal(row.central.tenure==='임대',row.details.rentalShare===100);
    assert.ok(x.homes>0&&x.approvalDate&&x.address&&x.name);
    if(x.areas)assert.equal(x.areas.reduce((a,b)=>a+b[1],0),x.homes,row.id);
    assert.deepEqual(row.grades,mapped[i].grades);
    assert.equal(row.grades.length,6);
    for(const grade of row.grades)assert.ok(grade.source&&Number.isInteger(grade.score)&&grade.score!>=0&&grade.score!<=10,row.id);
    assert.equal(row.grades[1].label?.startsWith('버스 · '),bus);
    const [,options,transit] = regionalAccessRows[row.id];
    assert.equal(row.grades[1].stationDistanceMetres,transit[1]);
    assert.equal(row.grades[5].schoolDistanceMetres,options[0][1]);
    assert.equal(row.grades[5].schoolDistanceReference,options.length>1?'nearest-in-zone-options':undefined);
    assert.equal(row.grades[5].schoolAssignment?.schools.length,options.length);
    assert.ok(!('outline' in mapped[i]));
  }
  assert.deepEqual([...districts].sort(),[...centralDistricts].sort());
});
test('identical prices in four cities tie with Seoul and never outrank a higher price',()=>{
  const chosen=['세종','대전','부산','포항'].map(city=>Object.keys(centralStock).find(id=>{
    const x=centralStock[id];
    return regionalCity(x.lawd)===city && x.homes>=400 && x.tenure==='분양';
  })!);
  const sales:Record<string,Sale[]>={};
  for(const [id,x] of Object.entries(centralStock))if(x.tenure==='임대')sales[id]=[['2026-07-02',59,990000,12]];
  for(const id of chosen)sales[id]=[['2026-07-01',59,53700,12]];
  const baseline=[{name:'압구정',price:375900},{name:'반포',price:436000},{name:'서울 A',price:53700},
    ...Array.from({length:32},(_,i)=>({name:'서울 '+i,price:Math.round(375900/1.05**(i+1))}))];
  const result=centralLivingPrices([{sales}],{baseline,minimumHouseholds:400,minimumArea:59,limit:5,
    ranks:aptLivingPriceRanks,median:rows=>rows[0].coordinates});
  assert.equal(result.centralRows.length,4);
  assert.equal(result.ranked.get('압구정')?.rank,1);
  assert.equal(result.ranked.get('반포')?.rank,1);
  for(const id of chosen){
    const tier=result.centralTiers[id];
    assert.equal(tier.rank,result.ranked.get('서울 A')!.rank);
    assert.equal(tier.priceBandRank,result.ranked.get('서울 A')!.priceBandRank);
    assert.ok(tier.rank>3);
    assert.equal(result.centralRows.find(r=>r.name===tier.name)?.score,tier.rank);
  }
  for(const key of Object.keys(result.centralTiers))assert.notEqual(centralStock[key].tenure,'임대');
});
test('never attach an ambiguous, mismatched district or rental-only coastal sale',()=>{
  for(const [id,x] of Object.entries(centralStock)){
    if(!/^(26|47)/.test(x.lawd)||!x.lots.length)continue;
    const r={aptNm:x.name,umdNm:x.dong,jibun:x.lots[0],sggCd:x.lawd};
    assert.equal(matchCentralTrade('30170',r),undefined);
    if(x.tenure==='임대')assert.notEqual(matchCentralTrade(x.lawd,r),id);
  }
});

test('verified fallback spans all 648 coastal months and excludes direct sales from ranking',async()=>{
  const {regionalSnapshot,clearRegionalSnapshot}=await import('../housing/aptRegionalSnapshot');
  let total=0,direct=0,active=0;
  const recorded=new Set<string>();
  for(const lawd of centralDistricts.filter(x=>/^(26|47)/.test(x))){
    for(let j=0;j<36;j++){
      const month=String(2024+Math.floor(j/12))+String(1+j%12).padStart(2,'0');
      const {projection}=regionalSnapshot(lawd,month)!;
      total+=projection.audit.fetched;
      direct+=projection.audit.direct;
      active+=projection.audit.active;
      for(const key of Object.keys(projection.sales))recorded.add(key);
    }
  }
  assert.equal(total,102316);
  assert.equal(active,84930);
  assert.equal(direct,7102);
  assert.equal(recorded.size,1575);
  assert.ok(recorded.has('A10020621') && recorded.has('A10020156') && !recorded.has('A10020083'));
  assert.ok(active>=81000 && direct>=6700 && recorded.size>=1423);
  assert.equal(regionalSnapshot('36110','202602'),undefined);
  assert.equal(regionalSnapshot('47111','202701'),undefined);
  clearRegionalSnapshot();
});

test('non-numeric registered block references must match their locality, year and phase exactly',()=>{
  const r={umdNm:'흥해읍 이인리',jibun:'BL-24-7',aptNm:'한화포레나포항',buildYear:'2024'};
  assert.equal(matchCentralTrade('47113',r),'A10022688');
  for(const diff of [{buildYear:'2023'},{aptNm:'한화포레나포항2차'},{jibun:'BL-24-1'},{umdNm:'흥해읍 학천리'}])
    assert.equal(matchCentralTrade('47113',{...r,...diff}),undefined);
  assert.equal(matchCentralTrade('47113',{...r,jibun:'BL-24-1',aptNm:'KTX포항역삼구트리니엔'}),'A10022747');
  assert.equal(matchCentralTrade('47111',{umdNm:'동해면',jibun:'가-131',aptNm:'포항코아루블루인시티',buildYear:'2018'}),'A10026456');
});

test('shared addresses are assigned by registered building, never by the most common trading name',()=>{
  for(const [lawd,umdNm,jibun,aptNm,blocks] of [
    ['26440','명지동','3243','엘크루블루오션',{'401':'A61870407','501':'A61870409','613':'A61870408'}],
    ['26260','온천동','1350','한사랑',{'101':'A10021977','102':'A10021327'}],
    ['26230','범천동','851-1','대원아파트',{'1':'A61482801','2':'A61482803'}],
  ] as const){
    for(const [aptDong,id] of Object.entries(blocks))assert.equal(matchCentralTrade(lawd,{umdNm,jibun,aptNm,aptDong}),id);
    assert.equal(matchCentralTrade(lawd,{umdNm,jibun,aptNm}),undefined);
    assert.equal(matchCentralTrade(lawd,{umdNm,jibun,aptNm,aptDong:'999'}),undefined);
  }
});

test('excluded buildings, absent block identifiers and other phases cannot acquire a sale',()=>{
  const r={umdNm:'신평동',jibun:'100',aptNm:'신평한성임호'};
  for(const aptDong of ['1','2'])assert.equal(matchCentralTrade('26380',{...r,aptDong}),'A60472701');
  for(const aptDong of ['3','5'])assert.equal(matchCentralTrade('26380',{...r,aptDong}),'A60472602');
  assert.equal(matchCentralTrade('26380',{...r,aptDong:'4'}),undefined);
  assert.equal(matchCentralTrade('26380',r),undefined);
  assert.equal(matchCentralTrade('26440',{umdNm:'강동동',jibun:'BL-20',aptNm:'강서자이에코델타',buildYear:'2025'}),'A10020645');
  assert.equal(matchCentralTrade('26440',{umdNm:'강동동',jibun:'BL-19',aptNm:'강서자이에코델타',buildYear:'2025'}),undefined);
});

test('a corrected archive only extends prior snapshots and respects fresher supplier data',async()=>{
  const {saveCentralMonth}=await import('../housing/aptCentralSales');
  const {regionalSnapshot}=await import('../housing/aptRegionalSnapshot');
  const district='26320', month='202505', id='A10020621';
  const correction=regionalSnapshot(district,month)!;
  assert.equal(correction.corrected,true);
  assert.equal(regionalSnapshot(district,'202504')?.corrected,false);
  const source=correction.projection;
  const oldSales={...source.sales};
  const delta=oldSales[id].length;
  delete oldSales[id];
  let saved:any={version:'regional-20261230-v6',lawd:district,month,cancellationsPrefiltered:true,
    fetchedAt:'2026-12-30T05:46:00.000Z',salesJson:JSON.stringify(oldSales),
    directCountsJson:JSON.stringify(source.directCounts),referenceDirectJson:JSON.stringify(source.directReferences),
    audit:{...source.audit,active:source.audit.active-delta,fetched:source.audit.fetched-delta}};
  const snap=()=>({id:district+'_'+month,exists:true,get:(k:string)=>saved[k]});
  const db={collection:()=>({doc:()=>({})}),runTransaction:async(fn:any)=>fn({get:snap,set:(_:any,v:unknown)=>saved=v})} as unknown as import('@google-cloud/firestore').Firestore;
  const apply=()=>saveCentralMonth(db,async()=>{throw Error('unexpected download')},'test',district,month,regionalSnapshot);
  const initial=saved;
  saved={...initial,cancellationsPrefiltered:false};
  assert.equal((await apply()).active,initial.audit.active);
  saved={...initial,salesJson:JSON.stringify({[id]:[['2025-05-18',65,55500,2]]})};
  await assert.rejects(apply,/APT_SNAPSHOT_REGRESSION/);
  saved=initial;
  assert.equal((await apply()).active,source.audit.active);
  const updated=saved;
  await apply();
  assert.equal(saved,updated);
  assert.deepEqual(JSON.parse(saved.salesJson),source.sales);
});

test('mixed buildings count only registered homes and never infer public rentals from offices',()=>{
  for(const [id,n] of Object.entries({A60706001:50,A10019952:184,A10022061:141,A60070101:268,A10021527:105})){
    const x=centralStock[id];
    assert.equal(x.homes,n);
    assert.equal(x.rentalHomes,0);
    if(id!=='A60706001')assert.equal(x.areas!.reduce((a,b)=>a+b[1],0),n);
  }
});

test('reviewed references stay outside brokered history, and a cancelled direct deal stays removed',async()=>{
  const {regionalSnapshot,clearRegionalSnapshot}=await import('../housing/aptRegionalSnapshot');
  const {centralHistory}=await import('../housing/aptCentralSales');
  const references=(await import('../housing/central/marketReferences.json')).default;
  const months=Array.from({length:36},(_,i)=>String(2024+Math.floor(i/12))+String(1+i%12).padStart(2,'0'));
  const db={collection:()=>({doc:(id:string)=>({id})}),getAll:async(...refs:{id:string}[])=>refs.map(({id})=>{
    const [lawd,month]=id.split('_');
    const x=regionalSnapshot(lawd,month)!.projection;
    const fields:Record<string,string>={month,salesJson:JSON.stringify(x.sales),
      directCountsJson:JSON.stringify(x.directCounts),referenceDirectJson:JSON.stringify(x.directReferences)};
    return {exists:true,get:(s:string)=>fields[s]};
  })} as unknown as import('@google-cloud/firestore').Firestore;
  let count=0;
  for(const [id,r] of Object.entries(references)){
    if(!/^(26|47)/.test(centralStock[id].lawd))continue;
    const h=await centralHistory(db,id,months);
    assert.equal(h.rows.length,0,id);
    assert.equal(h.reference?.label,r.label,id);
    assert.ok(h.reference?.examples.length,id);
    if(id==='A10021202')assert.equal(h.excludedDirect,0);
    if(id==='A10020042')assert.equal(h.excludedDirect,17);
    if(id==='A10024210')assert.equal(h.excludedDirect,1);
    count++;
  }
  assert.equal(count,22);
  clearRegionalSnapshot();
});

test('cross-district towers require the exact address, identity, apartment area and building',async()=>{
  const {isAsiadCrossDistrict}=await import('../housing/aptCentralSales');
  const {projectCentralSales}=await import('../housing/aptCentralCatalog');
  const row={sggCd:'26260',umdNm:'거제동',jibun:'1528',aptNm:'아시아드코오롱하늘채',buildYear:'2019',aptDong:'103동',
    dealYear:'2025',dealMonth:'06',dealDay:'09',floor:'42',excluUseAr:'84.55',dealAmount:'87300',dealingGbn:'중개거래'};
  assert.equal(isAsiadCrossDistrict(row),true);
  assert.equal(isAsiadCrossDistrict({...row,aptDong:'104'}),true);
  for(const diff of [{sggCd:'26470'},{umdNm:'사직동'},{jibun:'1529'},{aptNm:'다름'},{buildYear:'2018'},
    {aptDong:'102동'},{aptDong:''},{excluUseAr:'84.59'}])assert.equal(isAsiadCrossDistrict({...row,...diff}),false);
  assert.equal(matchCentralTrade('26260',row),undefined);
  const adjusted={...row,sggCd:'26470'};
  const result=projectCentralSales('26470','202506',[adjusted,adjusted]);
  assert.equal(result.sales.A10025258.length,1);
  assert.equal(result.audit.active,1);
});

test('Daewon shared district register address requires the precise lot, year and tower',()=>{
  const r={sggCd:'26230',umdNm:'범천동',jibun:'851-1',roadNm:'황령대로18번길',roadNmBonbun:'00043',
    roadNmBubun:'00000',aptNm:'대원아파트',aptDong:'1동',buildYear:'1984'};
  assert.equal(matchCentralTrade('26230',r),'A61482801');
  assert.equal(matchCentralTrade('26230',{...r,aptDong:'2동',buildYear:'1986'}),'A61482803');
  for(const diff of [{aptDong:''},{aptDong:'3동'},{buildYear:'1986'},{roadNmBonbun:'44'},{jibun:'851-2'}])
    assert.notEqual(matchCentralTrade('26230',{...r,...diff}),'A61482801');
});

test('Deokcheon tower 101 cannot transfer its contracts to the neighbouring rental site',()=>{
  const r={sggCd:'26320',umdNm:'덕천동',jibun:'802',aptNm:'덕천주공1',roadNm:'덕천로',roadNmBonbun:'00074',
    aptDong:'101동',buildYear:'1991',excluUseAr:'36.16'};
  assert.equal(matchCentralTrade('26320',r),'A61682303');
  assert.equal(matchCentralTrade('26320',{...r,excluUseAr:'36.34'}),'A61682303');
  for(const diff of [{aptNm:'덕천주공2'},{aptDong:'102'},{jibun:'808'},{excluUseAr:'49.94'},{buildYear:'1992'}])
    assert.notEqual(matchCentralTrade('26320',{...r,...diff}),'A61682303');
});
test('Munhyeon area reconciliation is local to a unique verified contract',async()=>{
  const {reviewedArea}=await import('../housing/aptCentralSales');
  const prev:Sale=['2026-06-18',125.04,50500,22];
  const next:Sale=['2026-06-18',125.05,50500,22];
  assert.ok(reviewedArea('A60878104',prev,next));
  assert.ok(!reviewedArea('A60878104',prev,['2026-06-18',125.05,50500,21]));
  assert.ok(!reviewedArea('A60878104',prev,['2026-06-18',125.06,50500,22]));
  assert.ok(!reviewedArea('A60878105',prev,next));
});
