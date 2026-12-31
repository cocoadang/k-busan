import assert from 'node:assert/strict';
import test from 'node:test';
import reviewedTierLinks from '../housing/apt-map-outlines/market-reviewed-dec20-tier-links.json';
import reviewedSingilMarket from '../housing/apt-map-outlines/market-reviewed-dec21-singil.json';
import bundangHaanReview from '../housing/aptTierBundangHaanReview.json';
import stationReviewsDec21 from '../housing/aptTierRepresentativeReviewDec21.json';
import { aptMapRadar } from '../housing/aptMapRadar';
import { aptCatalogSavedMarketRows, aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, aptVerifiedRightsProjectLink, cleanKnownAptOutlineOverlap, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
test('verified Jamwon boundaries preserve the existing two tier reference identities', () => {
  for(const [name,coords] of [
    ['아크로리버뷰신반포',[37.513555,127.006052] as [number,number]],
    ['반포센트럴자이',[37.507069,127.001701] as [number,number]],
  ] as const){
    const found=officialAptTierBoundary('잠원',{name,coordinates:coords});
    assert.ok(found?.outline.length);
    assert.equal(found.outlineSource,'vworld');
    assert.equal(officialAptTierBoundary('반포',{name,coordinates:coords}),undefined);
  }
});
test('map-only identities link to source-matched transaction history, not the existing search IDs', () => {
  const row=(name:string)=>aptCatalogMarketDirectory().find(row=>row.name.replaceAll(' ','')===name);
  for(const [name,expected] of [['아크로리버뷰신반포',12],['반포센트럴자이',10],['미성2차',8]] as const){
    const known=row(name) ?? aptCatalogMarketDirectory().find(x=>x.name.includes(name));
    assert.ok(known,name);
    assert.ok(known.marketOnly);
    assert.match(known.id,/^catalog-[a-f0-9]{24}$/);
    assert.equal(aptCatalogMarketHistory(known.id)?.rows.length,expected);
  }
  const records=aptCatalogMarketDirectory();
  const addedIds = new Set([...Object.keys(reviewedTierLinks), ...Object.keys(reviewedSingilMarket), ...stationReviewsDec21.filter(row => row.market).map(row => row.id)]);
  assert.equal(records.length,226 + addedIds.size);
  // The mixed sites had 86 archived tuples. Check each replacement independently.
  const reconciled = { A13402305:41, A13813006:36, A12009304:70 };
  for (const [id,count] of Object.entries(reconciled)) {
    const history=aptCatalogMarketHistory(id);
    assert.equal(history?.rows.length,count,id);
    assert.ok(history?.historySource?.startsWith('https://land.seoul.go.kr/'),id);
    assert.equal(new Set(history.rows.map(row=>row.join('|'))).size,count,id);
  }
  assert.equal(records.filter(value=>!addedIds.has(value.id) && !Object.hasOwn(reconciled,value.id))
    .reduce((n,value)=>n+(aptCatalogMarketHistory(value.id)?.rows.length ?? 0),0),7237-86);
  assert.equal(aptCatalogMarketHistory('toString'),undefined);
  assert.match(aptCatalogMarketTierLink('잠원',{name:'반포센트럴자이',homes:757,coordinates:[37.507069,127.001701]}) ?? '',/^catalog-/);
  assert.equal(aptCatalogMarketTierLink('잠원',{name:'반포센트럴자이',homes:758,coordinates:[37.507069,127.001701]}),undefined);
});

test('reviewed station market links have a map boundary and exact sale history', () => {
  const directory = new Map(aptCatalogMarketDirectory().map(row => [row.id, row]));
  const reviews = stationReviewsDec21.filter(row => row.market);
  assert.equal(reviews.length, 5);
  for (const review of reviews) {
    const item = directory.get(review.id);
    assert.ok(item?.outline?.length, review.name);
    assert.deepEqual(item.coordinates, review.coordinates);
    assert.equal(item.homes, review.homes);
    assert.deepEqual(aptCatalogMarketHistory(review.id)?.rows, review.sales);
  }
});

test('reviewed Singil lots publish the original catalog identities with their own details and access scores', () => {
  const directory = aptCatalogMarketDirectory(new Date('2026-12-21T22:57:00+09:00'));
  const expected = [
    ['catalog-289ff5840cda5666c64a1055', '래미안프레비뉴', 949, 442, 5, 55.38, 74, ['2026-11-21', 84.98, 172400, 5]],
    ['catalog-410424ccc78d87c38cedaa58', '신길센트럴아이파크', 612, 426, 4, 14.60, 62, ['2026-10-17', 84.98, 176000, 9]],
  ] as const;
  for (const [id, name, homes, building, exit, schoolMetres, sales, latestSale] of expected) {
    const matches = directory.filter(item => item.name === name);
    assert.equal(matches.length, 1, name);
    const [item] = matches;
    assert.equal(item.id, id);
    assert.equal(item.homes, homes);
    assert.equal(item.address, `서울특별시 영등포구 가마산로 ${building}`);
    assert.ok(item.details?.parkingPerHome);
    assert.equal(item.outlineSource, 'seoul_kras');
    assert.match(item.outlineReference ?? '', /kras\.seoul\.go\.kr/);
    const ring = item.outline?.[0][0];
    assert.ok(ring && ring.length > 20);
    assert.deepEqual(ring[0], ring.at(-1));
    const radar = aptMapRadar(item, 2026);
    assert.equal(radar[1].score, 6);
    assert.match(radar[1].label ?? '', new RegExp(`^신풍역 ${exit}번 출입구`));
    assert.equal(radar[5].score, 8);
    assert.equal(radar[5].schoolDistanceMetres, schoolMetres);
    assert.match(radar[5].label ?? '', /^서울대영초등학교 · 공동 학교부지 경계/);
    const history = aptCatalogMarketHistory(id);
    assert.equal(history?.rows.length, sales);
    assert.deepEqual(history?.rows.at(-1), latestSale);
  }
});

test('reviewed tiers use the same exact catalog identity and outline in both views', () => {
  const directory = new Map(aptCatalogMarketDirectory().map(row => [row.id, row]));
  for (const [id, expected] of Object.entries(reviewedTierLinks)) {
    const match = {name:expected.name, homes:expected.homes, coordinates:expected.tierAnchor as [number,number]};
    const record = directory.get(id);
    const geometry = officialAptTierBoundary(expected.tierArea, match);
    assert.ok(record?.outline?.length, id);
    assert.equal(aptCatalogMarketTierLink(expected.tierArea, match), id);
    assert.equal(aptCatalogMarketTierLink(expected.tierArea, {...match, homes:match.homes + 1}), undefined);
    assert.deepEqual(geometry?.outline, record.outline);
    assert.deepEqual(geometry?.coordinates, record.coordinates);
    assert.equal(geometry?.outlineSource, record.outlineSource);
    if (expected.outlineSource==='project_area') {
      assert.match(geometry?.outlineReference ?? '', /OA-22712/);
    }
  }
});

test('the four new Bundang parcel links serve their matched sale history', () => {
  const properties = bundangHaanReview.complexes.filter(row => row.tier === '분당' && !row.kaptId);
  assert.equal(properties.length, 4);
  for (const property of properties) {
    const history = aptCatalogMarketHistory(`catalog-${property.referenceId}`);
    assert.deepEqual(history?.rows, property.rows.map(row => row.slice(0, 4)));
    assert.equal(history?.historySource, property.saleSource);
    assert.equal(history?.hideMarketCoverage, undefined);
  }
});

test('removes only the known foreign southern component of Bukhan Mountain Prugio', () => {
  const poly=(y:number): [number,number][][]=>[[[y,127],[y,127.001],[y+.0001,127],[y,127]]];
  const s=poly(37.601),n=poly(37.606);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10027816',[s,n]),[n]);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10000001',[s,n]),[s,n]);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10027816',[s]),[s]);
});


test('Indeogwon The First uses its official MOLIT alias by verified lot, not the adjacent apartment', async () => {
  const { projectSales } = await import('../housing/aptIndependentSearch');
  const { default: archive } = await import('../housing/aptIndeogwonTheFirstSales.json');
  const complex = {id:'A43770703', name:'이편한세상인덕원더퍼스트', dong:'내손동', parcel:'846',lawd:'41430',homes:2422};
  const row = {aptNm:'의왕내손e편한세상', umdNm:'내손동',jibun:'846',dealYear:'2026',dealMonth:'11',dealDay:'28',excluUseAr:'84.92',dealAmount:'118,000',floor:'3'};
  assert.equal(archive.rows.length,311);
  const result = projectSales([row,{...row,aptNm:'인덕원퍼스비엘',jibun:'661'}],[complex],'202611');
  assert.deepEqual(result.sales[complex.id],[['2026-11-28',84.92,118000,3]]);
});

import { aptBrandNameGrade } from '../housing/aptBrandNameGrade';
test('market-only API directory exposes the same complex brand score', () => {
  for (const row of aptCatalogMarketDirectory()) {
    assert.deepEqual(row.grades[0], aptBrandNameGrade(row.name, undefined, row.id, row.approvalDate));
  }
});


test('Hannam The Hill resolves to one verified market record, outline, and exact apartment sales', () => {
  const id = 'catalog-9ac9aa45354121a7ec9768e8';
  const ref = {name:'한남더힐',homes:600,coordinates:[37.536978,127.009496] as [number,number]};
  assert.equal(aptCatalogMarketTierLink('한남',ref),id);
  assert.equal(aptCatalogMarketTierLink('한남',{...ref,homes:601}),undefined);
  assert.equal(aptCatalogMarketTierLink('한남',{...ref,coordinates:[37.539,127.009496]}),undefined);
  assert.equal(aptCatalogMarketTierLink('옥수',ref),undefined);
  const matches = aptCatalogMarketDirectory().filter(row => row.name==='한남더힐');
  assert.equal(matches.length,1);
  assert.equal(matches[0].id,id);
  assert.equal(matches[0].district,'용산구');
  assert.equal(matches[0].outline[0][0].length,168);
  assert.deepEqual(officialAptTierBoundary('한남',ref),{outline:matches[0].outline,coordinates:matches[0].coordinates,outlineSource:'vworld'});
  const sales=aptCatalogMarketHistory(id);
  assert.equal(sales?.rows.length,9);
  assert.deepEqual(sales?.rows[0],['2026-11-10',208.478,1375000,5]);
  assert.equal(sales?.officialThrough,'2026-11-30');
});


test('Seoul Forest River Foret Phase 1 uses lot 721, never Phase 2 or the old outside pin', () => {
  const id = 'catalog-ed08ad7506a7e1e8598ceb58';
  const ref = {name:'서울숲아이파크리버포레1차',homes:825,coordinates:[37.549848468056,127.04401666258] as [number,number]};
  assert.equal(aptCatalogMarketTierLink('성수',ref),id);
  assert.equal(aptCatalogMarketTierLink('성수',{...ref, name:'서울숲아이파크리버포레2차',homes:528}),undefined);
  const map = aptCatalogMarketDirectory().find(row => row.id === id)!;
  assert.equal(map.grades[0].score,7);
  assert.deepEqual(officialAptTierBoundary('성수',ref),{outline:map.outline,coordinates:map.coordinates,outlineSource:'vworld'});
  assert.notDeepEqual(map.coordinates,ref.coordinates);
  assert.deepEqual(aptCatalogMarketHistory(id)?.rows,[['2026-11-09',59.9925,302000,22],['2026-04-06',59.9304,274000,25]]);
});


test('reviewed aliases with off-center or phase-sensitive pins remain one linked reference', async () => {
  const { default: saved } = await import('../housing/apt-map-outlines/market-reviewed-dec09.json');
  const count = {'래미안마포리버웰':8,'위례2차아이파크':7,'향촌현대4차':62} as Record<string,number>;
  for (const [id, entry] of Object.entries(saved).filter(([,v])=>count[v.name])) {
    const old = {name:entry.name,homes:entry.homes,coordinates: entry.tierAnchor as [number,number]};
    const listed = aptCatalogMarketDirectory().filter(row=>row.id===id);
    assert.equal(listed.length,1);
    assert.equal(aptCatalogMarketTierLink(entry.tierArea,old),id);
    assert.deepEqual(officialAptTierBoundary(entry.tierArea,old)?.coordinates,listed[0].coordinates);
    assert.equal(aptCatalogMarketHistory(id)?.rows.length,count[entry.name]);
  }
  assert.equal(aptCatalogMarketTierLink('평촌',{name:'향촌현대5차',homes:780,coordinates:[37.386208959,126.959985579]}),undefined);
});


test('bulk repaired tier references stay unique and open the same stored market data', async () => {
  const { default: saved } = await import('../housing/apt-map-outlines/market-reviewed-dec09.json');
  const { default: followup } = await import('../housing/apt-map-outlines/market-reviewed-dec09-followup.json');
  assert.ok(Object.keys(followup).every(id => !Object.hasOwn(saved,id)));
  for (const [id, row] of Object.entries({...saved,...followup})) {
    const ref = {name:row.name,homes:row.homes,coordinates: row.tierAnchor as [number,number]};
    assert.equal(aptCatalogMarketTierLink(row.tierArea,ref),id);
    assert.equal(Boolean(officialAptTierBoundary(row.tierArea,ref)?.outline?.length), "outline" in row);
    const rows = aptCatalogMarketHistory(id)?.rows ?? [];
    assert.equal(rows.length,row.rows.length);
    assert.equal(new Set(rows.map(r=>r.join('|'))).size,rows.length);
  }
});


test('rights-only entries get verified project links and cannot appear as ordinary transactions', async () => {
  const { default: refs } = await import('../housing/aptRightsProjectRefs.json');
  assert.equal(Object.keys(refs).length,9);
  assert.equal(aptVerifiedRightsProjectLink('청량리',{name:'청량리롯데캐슬하이루체',homes:761,tradeKind:1}),undefined);
  assert.equal(aptVerifiedRightsProjectLink('장위',{name:'푸르지오 라디우스 파크',homes:1637,tradeKind:1}),undefined);
  for (const [key,entry] of Object.entries(refs)) {
    const [area,name] = key.split('|');
    assert.equal(aptVerifiedRightsProjectLink(area,{name,homes:entry.homes,tradeKind:entry.tradeKind}),entry.href);
    assert.equal(aptVerifiedRightsProjectLink(area,{name,homes:entry.homes,tradeKind:0}),undefined);
    assert.equal(aptVerifiedRightsProjectLink(area,{name,homes:entry.homes+1,tradeKind:entry.tradeKind}),undefined);
  }
});

test('Acro Samsung links to its own two MOLIT trades and retains the OSM attribution', () => {
  const id='catalog-f62fb402d90fbeb653c2c356';
  const ref={name:'아크로삼성',homes:419,coordinates:[37.5199747,127.0596517] as [number,number]};
  assert.equal(aptCatalogMarketTierLink('청담',ref),id);
  const record=aptCatalogMarketDirectory().find(row=>row.id===id);
  const shape=officialAptTierBoundary('청담',ref);
  assert.ok(record?.outline?.length);
  assert.deepEqual(shape?.outline,record.outline);
  assert.equal(record.outlineSource,'osm');
  assert.equal(shape?.outlineSource,'osm');
  assert.deepEqual(aptCatalogMarketHistory(id)?.rows,[['2026-08-21',104.9,530000,3],['2026-05-07',104.94,590000,5]]);
});

test('verified rights have an internal detail without becoming ordinary sales', () => {
  for (const [id,n] of [['catalog-a9acbd7896c008a2a0dd54bf',23],['catalog-b322aac0280f35453c4ee2ad',3],['catalog-3eb342de667d836b8744596a',7]] as const) {
    const history=aptCatalogMarketHistory(id);
    assert.ok(history);
    if(id!=='catalog-3eb342de667d836b8744596a') assert.ok(history.rightsSource);
    assert.equal(history.rightsRows?.length,n);
    assert.deepEqual(history.rows,[]);
    assert.ok(history.rightsRows?.every(row=>row[4]==='입주권' || row[4]==='분양권'));
  }
});

test('Gwangjang Geukdong phase 1 draws the one labeled envelope of its five building footprints', () => {
  const id='catalog-9b2bf36db8e440d8e5c7de23';
  const ref={name:'광장극동1차', homes:448, coordinates:[37.5431884,127.1042868] as [number,number]};
  assert.equal(aptCatalogMarketTierLink('광장',ref),id);
  const detail=aptCatalogMarketDirectory().find(row=>row.id===id);
  assert.equal(detail?.outlineSource,'building_layout');
  assert.equal(detail?.outline?.length,1);
  assert.equal(aptCatalogMarketHistory(id)?.historyNote,undefined);
  assert.equal(aptCatalogMarketHistory(id)?.hideMarketCoverage,true);
  assert.deepEqual(officialAptTierBoundary('광장',ref)?.outline,detail?.outline);
  assert.equal(aptCatalogMarketHistory(id)?.rows.length,4);
});

test('Prestier excludes the redevelopment perimeter and uses the sale-plan reference without shifting the pin', async () => {
  const { aptOutlineLabelPoint, outlineAttribution } = await import('../housing/aptComplexOutline');
  const rows = aptCatalogMarketDirectory();
  for (const [id, area, name, url] of [
    ['catalog-a9acbd7896c008a2a0dd54bf', '과천', '프레스티어자이', 'https://xi.co.kr/prestier-xi/view?cmsMenuSeq=24330'],
  ]) {
    const row = rows.find(x => x.id === id)!;
    assert.equal(row.outlineSource, 'sales_plan');
    assert.equal(row.outlineReference, url);
    assert.match(outlineAttribution(row.outlineSource, row.outlineReference).label, /배치도 기준 단지 외곽 참고선/);
    assert.equal(aptOutlineLabelPoint(row.outline, row.outlineSource), undefined);
    assert.ok(aptOutlineLabelPoint(row.outline));
    assert.deepEqual(officialAptTierBoundary(area, row)?.outline, row.outline);
    assert.equal(row.name, name);
    assert.match(aptCatalogMarketHistory(id)?.historyNote ?? '', /확정 지적 경계는 아닙니다/);
  }
});

test('Gwangjang Geukdong phases share the legal lot but not their buildings or reported sales', () => {
  const rows = aptCatalogMarketDirectory().filter(row => /^광장극동[12]차$/.test(row.name));
  assert.equal(rows.length, 2);
  const one = rows.find(row => row.name.endsWith('1차'))!;
  const two = rows.find(row => row.name.endsWith('2차'))!;
  assert.equal(one.address, two.address);
  assert.notDeepEqual(one.coordinates, two.coordinates);
  assert.equal(two.id, 'catalog-73d677522b97604ecfefe7f8');
  assert.equal(two.homes, 896);
  assert.equal(two.outlineSource, 'building_layout');
  assert.equal(two.outline?.length, 1);
  assert.equal(aptCatalogMarketHistory(two.id)?.historyNote, undefined);
  assert.equal(aptCatalogMarketHistory(two.id)?.hideMarketCoverage, true);
  assert.ok(two.outline?.every(shape => !one.outline?.some(other => JSON.stringify(other) === JSON.stringify(shape))));
  const history1 = aptCatalogMarketHistory(one.id)?.rows ?? [];
  const history2 = aptCatalogMarketHistory(two.id)?.rows ?? [];
  assert.equal(history1.length, 4);
  assert.equal(history2.length, 15);
  assert.deepEqual(history2[0], ['2026-11-10',84.55,227000,1]);
  assert.ok(history2.every(trade => !history1.some(other => trade.join('|') === other.join('|'))));
});

test('Seohyeon Hyoja Hyundai and Seongdong Xi link to their own market details', async () => {
  const {aptOutlineLabelPoint,outlineAttribution}=await import('../housing/aptComplexOutline');
  const catalog=aptCatalogMarketDirectory();
  const hyo=catalog.find(row=>row.id==='catalog-1e919067ebbcf599f1e6c236')!;
  assert.equal(aptCatalogMarketTierLink('서현',hyo),hyo.id);
  assert.equal(hyo.homes,710);
  assert.equal(aptCatalogMarketHistory(hyo.id)?.rows.length,13);
  const xi=catalog.find(row=>row.id==='catalog-3eb342de667d836b8744596a')!;
  assert.equal(aptCatalogMarketTierLink('답십리',xi),xi.id);
  assert.equal(aptVerifiedRightsProjectLink('답십리',{...xi,tradeKind:2}),undefined);
  assert.equal(xi.outlineSource,'housing_plan');
  assert.equal(aptOutlineLabelPoint(xi.outline,xi.outlineSource),undefined);
  assert.match(outlineAttribution(xi.outlineSource,xi.outlineReference).label,/확정 지적 경계 아님/);
});


test('Lacerbo renders the sales-plan reference without using it to move the pin or claim a legal boundary', async () => {
  const {aptOutlineLabelPoint,outlineAttribution}=await import('../housing/aptComplexOutline');
  const id='catalog-b322aac0280f35453c4ee2ad';
  const ref=aptCatalogMarketDirectory().find(r=>r.id===id)!;
  assert.equal(ref.outlineSource,'sales_plan');
  assert.equal(ref.outline?.length,1);
  assert.deepEqual(ref.coordinates,[37.5576522,127.037622]);
  assert.equal(aptOutlineLabelPoint(ref.outline,ref.outlineSource),undefined);
  assert.match(outlineAttribution(ref.outlineSource,ref.outlineReference).label,/청약·조합 배치도.*확정 지적 경계 아님/);
  assert.deepEqual(officialAptTierBoundary('왕십리',ref)?.outline,ref.outline);
  assert.match(aptCatalogMarketHistory(id)?.recruitmentNotice ?? '',/\.pdf$/);
});

test('verified Gyeonggi additions link without mixing initial supply with market data', async () => {
  const {officialAptUnpricedPlan} = await import('../housing/aptOfficialTierMarket');
  const byId=new Map(aptCatalogMarketDirectory().map(row=>[row.id,row]));
  const ti='catalog-28d332097b302b33ffd531077';
  const tiereone=byId.get(ti)!;
  const plan=officialAptUnpricedPlan(ti,tiereone.name)!;
  assert.equal(plan.outlineSource,'sales_plan');
  assert.deepEqual(plan.supply?.bands,[[66,191000,197400],[74,223000,231800],[84,243000,268400]]);
  const history=aptCatalogMarketHistory(ti)!;
  assert.deepEqual(history.rows,[]);
  assert.equal(history.rightsRows,undefined);
  assert.deepEqual(history.noticeSupply,plan.supply);
  assert.equal(officialAptUnpricedPlan(ti,'느티마을4단지'),undefined);
  for (const [zone,suffix,count] of [['미금','eb90c76bb06d03403a07e642',16],['수지','b63fede45de22b7d91445a74',21]] as const) {
    const id='catalog-'+suffix, detail=byId.get(id)!;
    assert.equal(aptCatalogMarketTierLink(zone,detail),id);
    assert.equal(aptCatalogMarketHistory(id)?.rows.length,count);
  }
  assert.equal(aptCatalogMarketHistory('catalog-3eb342de667d836b8744596a')?.rightsSource,undefined);
  assert.ok(aptCatalogMarketHistory('catalog-3eb342de667d836b8744596a')?.rightsRows?.length);
});

test('December 10 links resolve to the original complexes, with ordinary and rights sales kept separate',()=>{
  const rows = aptCatalogMarketDirectory();
  for (const {id,area,ordinary,rights} of [
    {id:'A10023099',area:'자양',ordinary:1,rights:0},
    {id:'A10020081',area:'청량리',ordinary:2,rights:24},
    {id:'catalog-ac34d79510a8d843bcd11809',area:'장위',ordinary:0,rights:22},
  ]) {
    const match = rows.filter(row=>row.id===id);
    assert.equal(match.length,1);
    const item=match[0], market=aptCatalogMarketHistory(id);
    assert.equal(aptCatalogMarketTierLink(area,item),id);
    assert.equal(market?.rows.length,ordinary);
    assert.equal(market?.rightsRows?.length ?? 0,rights);
  }
});

test('the requested Gyeonggi representatives link individually, including Cheonggu phase 2',()=>{
  const rows=aptCatalogMarketDirectory();
  for (const {id,area} of [
    {id:'catalog-f7b5c9ec64a3b81a954c0996',area:'수내'},
    {id:'catalog-aa59aef395c56404a4c6eb7c',area:'수내'},
    {id:'catalog-76e820cfd14d0dc5a1a9d79e',area:'수내'},
    {id:'catalog-b459d74bbad049433d2758a8',area:'오리'},
    {id:'catalog-64d083b9f93d4a4bf9ed690b',area:'오리'},
    {id:'catalog-4c54b49cebb37f483fe1cceb',area:'신동탄'},
  ]) {
    const match=rows.filter(row=>row.id===id);
    assert.equal(match.length,1,id);
    assert.equal(aptCatalogMarketTierLink(area,match[0]),id);
    assert.ok(aptCatalogMarketHistory(id)?.rows.length);
    if (id==='catalog-aa59aef395c56404a4c6eb7c') {
      assert.equal(match[0].homes,768);
      assert.match(match[0].address,/내정로 185$/);
    }
  }
});

test('the two established Dongtan map IDs have distinct named residential outlines', async()=>{
  const {verifiedAptBatchBoundary}=await import('../housing/aptBatchMapBoundaries');
  for (const [id,way] of [['A10028055','515788296'],['A10027830','469063565']]) {
    const item=verifiedAptBatchBoundary(id);
    assert.equal(item?.outlineSource,'osm');
    assert.equal(item.outlineReference,'https://www.openstreetmap.org/way/'+way);
    for (const ring of item.outline.flat()) assert.deepEqual(ring[0],ring.at(-1));
  }
  assert.equal(aptCatalogMarketDirectory().some(row=>row.id==='A10028055'||row.id==='A10027830'),false);
});

test('December 10 map and tier links share one validated outline and source for each Seoul site',()=>{
  const rows=aptCatalogMarketDirectory();
  const anchors = [
    ['A10023099','자양','vworld',37.5378925,127.0627946],
    ['A10020081','청량리','sales_plan',37.5870922,127.0444551],
    ['catalog-ac34d79510a8d843bcd11809','장위','sales_plan',37.615806,127.058852],
  ] as const;
  for (const [id,area,source,lat,lng] of anchors) {
    const row=rows.find(r=>r.id===id)!;
    const item={name:row.name,homes:row.homes,coordinates:[lat,lng] as [number,number]};
    assert.equal(aptCatalogMarketTierLink(area,item),id);
    const boundary=officialAptTierBoundary(area,item);
    assert.equal(boundary?.outlineSource,source);
    assert.ok(boundary.outline?.length);
    assert.deepEqual(boundary.outline,row.outline);
    for(const ring of boundary.outline.flat()) {
      assert.ok(ring.length>=4);
      assert.deepEqual(ring[0],ring.at(-1));
    }
    if (source==='sales_plan') {
      assert.ok(boundary.outlineReference?.startsWith('https://cleanup.seoul.go.kr/'));
      // Area checks catch a return to the earlier enlarged construction perimeter.
      const areaM2=boundary.outline.reduce((total, rings)=>total+rings.reduce((sum, ring, j)=>{
        const twice=ring.reduce((a,[y,x],i)=>{
          const [y2,x2]=ring[(i+1)%ring.length];
          return a+(x-lng)*(y2-lat)-(x2-lng)*(y-lat);
        },0);
        return sum+(j?-1:1)*Math.abs(twice)*111195**2*Math.cos(lat*Math.PI/180)/2;
      },0),0);
      const target=area==='장위'?60948.6:26166;
      assert.equal(boundary.outline.length,area==='장위'?2:1);
      assert.ok(Math.abs(areaM2-target)/target<.035, `Unexpected plan boundary area ${areaM2}`);
    }
  }
});

test('West Pangyo market links use the exact Sanun cadastral outlines and saved sale rows', () => {
  const directory=aptCatalogMarketDirectory();
  for(const [id,homes,count,peak] of [
    ['catalog-ce233c5cd74b93996561fa71',266,14,['2026-06-20',59.93,173700,5]],
    ['catalog-5bf75a94dc94fc8ea5adffc6',257,5,['2026-04-18',59.941,168000,16]],
  ] as const) {
    const row=directory.find(r=>r.id===id);
    assert.ok(row);
    assert.equal(row.homes,homes);
    assert.equal(aptCatalogMarketTierLink('서판교',row),id);
    const boundary=officialAptTierBoundary('서판교',row);
    assert.equal(boundary?.outlineSource,'vworld');
    assert.ok(boundary?.outline?.length);
    assert.deepEqual(boundary.outline,row.outline);
    const history=aptCatalogMarketHistory(id);
    assert.equal(history?.rows.length,count);
    assert.ok(history?.rows.some(sale=>JSON.stringify(sale)===JSON.stringify(peak)));
  }
});

test('monthly statistics in Ichon stay out of contract histories and price pins across New Year',()=>{
  const id='catalog-ef44ab861270dc4b20824888';
  const saved=reviewedTierLinks[id];
  assert.deepEqual(saved.monthlyTierRows,[
    ['202603',101,1,292251.10348],['202604',101,1,274889.65179],['202605',87,1,278305.57459],
    ['202606',87,1,286440.48435],['202606',101,1,251127.61157],
  ]);
  const history=aptCatalogMarketHistory(id)!;
  assert.deepEqual(history.rows,[]);
  assert.equal(history.officialSince,null);
  assert.equal(history.officialThrough,null);
  assert.equal('monthlyTierRows' in history,false);
  assert.deepEqual(aptCatalogSavedMarketRows[id],[]);
  for(const [key,rows] of Object.entries(aptCatalogSavedMarketRows)){
    for(const [date,area,price,floor] of rows){
      assert.match(date,/^\d{4}-\d{2}-\d{2}$/,key);
      assert.equal(new Date(date).toISOString().slice(0,10),date,key);
      assert.ok(Number.isFinite(area)&&area>0&&Number.isSafeInteger(price)&&price>0&&Number.isSafeInteger(floor),key);
    }
  }
});
