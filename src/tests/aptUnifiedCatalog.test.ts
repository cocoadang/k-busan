import assert from 'node:assert/strict';
import test from 'node:test';
import { aptUnifiedCatalogDirectory, completeAptGrades } from '../housing/aptUnifiedCatalog';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';
import { aptMapRadar } from '../housing/aptMapRadar';
import { readAptLocationScore as score } from '../housing/aptLocationScores';
import { appendAptMapSearchCandidates } from '../housing/aptSearchMatches';
import { mixedTenureHouseholds, mixedTenureOwnershipId } from '../housing/aptMixedTenure';
import addressRows from '../housing/aptCatalogAddressCoverage.json';
import seoulRows from '../housing/aptCatalogSeoulAddressCoverage.json';
import tierRows from '../housing/aptCatalogTierAddressCoverage.json';
import rechecked from '../housing/aptCatalogRecheckedAddressCoverage.json';
import reviewData from '../../ops/apt_parcel_review_20261222.json';
import parcelReview from '../housing/aptCatalogParcelAddressCoverage.json';
import parcelSales from '../housing/aptParcelSales.20261222.json';
import saleReview from '../../ops/apt_parcel_trade_checks_20261222.json';
import { aptCatalogMarketHistory } from '../housing/aptOfficialTierMarket';

const now = new Date('2026-12-22T00:00:00Z');
const directory = aptUnifiedCatalogDirectory(now);
const byId = new Map(directory.map(row=>[row.id,row]));
const lookup = (id:string) => {
  const row = byId.get(id);
  assert.ok(row,id);
  return row;
};

test('active IDs are unique with bounded scores and only newly reviewed terrain may be pending', () => {
  assert.equal(byId.size,directory.length);
  const official = new Set<string>();
  for (const [id, item] of Object.entries({...rechecked,...parcelReview})) {
    if ('officialId' in item) {
      assert.ok(!official.has(item.officialId), id);
      official.add(item.officialId);
    }
    if ('linkedRentalId' in item) assert.ok(!byId.has(item.linkedRentalId), id);
  }
  assert.ok(directory.length >= 5605);
  for (const row of directory) {
    assert.ok(!mixedTenureOwnershipId(row.id),row.id);
    assert.ok(row.coordinates?.every(Number.isFinite),row.id);
    assert.equal(row.grades.length,6,row.id);
    assert.equal(aptMapRadar(row,2026),row.grades);
    for (const [index,grade] of row.grades.entries()) {
      const value=score(grade);
      if (index === 4 && value === null && Object.hasOwn(parcelReview,row.id)) {
        assert.deepEqual(grade,{grade:null, score:null, label:'평지 점수 산정 대기', pending:'평지 점수 산정 대기'});
        continue;
      }
      assert.ok(Number.isInteger(value) && value!>=0 && value!<=10,row.id+' axis '+index);
      assert.ok(!grade.pending?.startsWith('경로 재확인 필요'),row.id);
    }
  }
  for(const records of [addressRows,seoulRows,tierRows,rechecked,parcelReview]){
    for(const [id,input] of Object.entries(records)){
      const row=lookup(id);
      const homes = mixedTenureHouseholds(id)?.homes ?? input.homes;
      assert.equal(row.homes,homes);
      assert.equal(row.address,input.address);
      assert.deepEqual(row.coordinates,input.coordinates);
      assert.equal(row.grades[2].label,homes.toLocaleString('ko-KR')+'세대');
      if('rental' in input && input.rental) assert.equal(row.details?.rentalShare,100);
      if('rentalHomes' in input && typeof input.rentalHomes==='number') {
        assert.ok(input.rentalHomes > 0 && input.rentalHomes < input.homes);
        assert.equal(row.details?.rentalShare,100*input.rentalHomes/input.homes);
      }
    }
  }
});

test('map and saved-sale search use identical grades and keep out-of-budget sites searchable',()=>{
  const sidecar=catalogAptSearchSidecar(new Set(),new Set(['202610','202611','202612']),
    '2026-12-22',new Map(),[],directory);
  assert.equal(sidecar.directory.length,directory.length);
  for(const row of sidecar.directory){
    assert.equal(row.grades,lookup(row.id).grades);
    assert.ok(!('outline' in row));
    if(row.details?.rentalShare===100) assert.ok(!sidecar.recordedSaleIds.includes(row.id));
  }
  const evaluate = (maximum:number)=>appendAptMapSearchCandidates(
    {minimum:0,maximum,workplaces:[]},{directory:[],prices:{}},sidecar);
  const open=evaluate(Infinity);
  assert.ok(open.matched>900);
  assert.equal(open.matched+open.unranked.length,directory.length);
  const pending=open.unranked.filter(row=>row.reason==='insufficient-metrics');
  assert.ok(pending.length>0);
  for(const {complex,missingAxes,listing} of pending){
    assert.ok(Object.hasOwn(parcelSales,complex.id) && listing,complex.id);
    assert.deepEqual(missingAxes,[4],complex.id);
    assert.equal(complex.grades[4].score,null);
  }
  const recorded=new Set(sidecar.recordedSaleIds);
  for(const id of Object.keys(parcelReview)) assert.equal(recorded.has(id),Object.hasOwn(parcelSales,id),id);
  const capped=evaluate(1);
  assert.equal(capped.matched,0);
  assert.equal(capped.unranked.length,directory.length);
});

test('each reviewed parcel has the public brokerage history of its own phase or remains without a price',()=>{
  const ids=Object.keys(parcelReview).filter(id=>lookup(id).details?.rentalShare!==100);
  assert.deepEqual(ids.sort(),Object.keys(saleReview).sort());
  assert.equal(ids.length,227);
  assert.equal(Object.keys(parcelSales).length,207);
  let count=0;
  for(const [id,review] of Object.entries(saleReview)){
    const saved=aptCatalogMarketHistory(id);
    assert.ok(saved,id);
    assert.equal(saved.rows.length,review.rows,id);
    if(!review.rows) { assert.equal(saved.officialThrough,null); continue; }
    assert.equal(saved.historySource,review.source);
    assert.equal(saved.officialThrough,saved.rows[0][0]);
    assert.equal(saved.officialSince,saved.rows.at(-1)?.[0]);
    assert.equal(new Set(saved.rows.map(r=>JSON.stringify(r))).size,saved.rows.length);
    count+=saved.rows.length;
    for(const [day,area,price] of saved.rows) {
      assert.ok(day<='2026-12-22' && area>0 && price>0);
      if('area' in review) assert.ok((review.area as number[]).includes(area),id);
    }
    if(review.name==='장미3차') {
      assert.deepEqual(review.matched,[['장미3','11','1984']]);
      assert.deepEqual(saved.rows.map(row=>row[1]),[134.16,134.16,134.16,134.16]);
    }
    if(review.name==='의정부IB타워') assert.equal(lookup(id).details?.rentalShare,12.5);
  }
  assert.equal(count,6662);
  for(const [id,range,withheld] of [
    ['catalog-d4aedeec88d6a3a6dfb31087',[843,848],32],
    ['catalog-58be1e2d60d854cb402d9f5a',[831,842],25],
  ] as const) {
    const audit=saleReview[id];
    assert.equal(audit.towerRequired,true);
    assert.deepEqual(audit.towerRange,range);
    assert.equal(audit.excluded.unknownBuilding,withheld);
  }
});

test('verified school distances and station scores survive the common lookup, including real zeros',()=>{
  for(const [id,school,points] of [
    ['1f68c409956c39c48543032f','서울대영초등학교',8],
    ['d0e9a13aa3704e1e08bcc048','서울문창초등학교',2],
    ['3b7333936d310ae4273acd33','서울문창초등학교',4],
    ['f7ca9356bb861c72f4bb46be','서울대길초등학교',8],
    ['289ff5840cda5666c64a1055','서울대영초등학교',8],
    ['410424ccc78d87c38cedaa58','서울대영초등학교',8],
  ] as const){
    const grades=lookup('catalog-'+id).grades;
    assert.equal(score(grades[5]),points);
    assert.ok(grades[5].label?.includes(school));
  }
  assert.equal(score(lookup('catalog-f7ca9356bb861c72f4bb46be').grades[1]),10);
  const zeros=Array.from({length:6},()=>({grade:null,score:0}));
  for(const row of directory) assert.deepEqual(completeAptGrades(row.id,zeros),zeros);
});

test('all 312 holds have one outcome and every linked rental household is counted exactly once',()=>{
  const reviews = Object.entries(reviewData);
  assert.equal(reviews.length,312);
  const added = reviews.filter(([,item])=>item.status==='add').map(([id])=>id);
  assert.equal(added.length,294);
  assert.deepEqual(added.sort(),Object.keys(parcelReview).sort());
  assert.equal(reviews.filter(([,item])=>item.status==='exclude').length,10);
  const owners = new Set<string>();
  let linked = 0;
  for(const [id,item] of reviews){
    assert.ok(item.sources.length && item.reason,id);
    if(item.status==='add') continue;
    assert.ok(!byId.has(id),id);
    if(item.status==='exclude') continue;
    assert.equal(item.status,'link');
    assert.ok('targets' in item);
    linked++;
    let allocated=0;
    for(const {target,ownerHomes,rentalHomes,totalHomes} of item.targets){
      assert.ok(!owners.has(target),target);
      owners.add(target);
      allocated+=rentalHomes;
      assert.equal(totalHomes,ownerHomes+rentalHomes);
      assert.deepEqual(mixedTenureHouseholds(target),{homes:totalHomes,rentalHomes});
      if(target.startsWith('catalog-')) assert.equal(lookup(target).homes,totalHomes);
    }
    assert.equal(allocated,item.originalHomes,id);
  }
  assert.equal(linked,8);
  assert.equal(owners.size,10);
});

test('corrected jurisdictions, shared addresses and provisional school assignments survive lookup',()=>{
  const gaebong=lookup('catalog-87daa052b248a73c2b592b32');
  assert.deepEqual([gaebong.region,gaebong.district,gaebong.dong,gaebong.homes],['서울특별시','구로구','개봉동',268]);
  assert.ok('originalAddress' in gaebong);
  assert.equal(gaebong.originalAddress,gaebong.address);
  const first=lookup('catalog-f1eab08c5b93eafdc3d5ca34');
  const second=lookup('catalog-f246f2e4e4cd0867a843c7d9');
  assert.equal(first.address,second.address);
  assert.notDeepEqual(first.coordinates,second.coordinates);
  assert.deepEqual([first.homes,second.homes],[553,610]);
  const estimates=Object.keys(parcelReview).filter(id=>lookup(id).grades[5].label?.includes('인근 학교 추정'));
  assert.deepEqual(estimates.sort(),['catalog-caa36693356c09c5a3e04540','catalog-d1f98535f1cd4d358212d4a8']);
});
