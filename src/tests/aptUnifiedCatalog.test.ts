import assert from 'node:assert/strict';
import test from 'node:test';
import { aptUnifiedCatalogDirectory, completeAptGrades } from '../housing/aptUnifiedCatalog';
import { catalogAptSearchSidecar } from '../housing/aptIndependentSearch';
import { aptMapRadar } from '../housing/aptMapRadar';
import { readAptLocationScore as score } from '../housing/aptLocationScores';
import { appendAptMapSearchCandidates } from '../housing/aptSearchMatches';
import { mixedTenureOwnershipId } from '../housing/aptMixedTenure';
import addressRows from '../housing/aptCatalogAddressCoverage.json';
import seoulRows from '../housing/aptCatalogSeoulAddressCoverage.json';
import tierRows from '../housing/aptCatalogTierAddressCoverage.json';
import rechecked from '../housing/aptCatalogRecheckedAddressCoverage.json';

const now = new Date('2026-12-22T00:00:00Z');
const directory = aptUnifiedCatalogDirectory(now);
const byId = new Map(directory.map(row=>[row.id,row]));
const lookup = (id:string) => {
  const row = byId.get(id);
  assert.ok(row,id);
  return row;
};

test('every active map ID has a unique searchable record and six resolved, bounded scores', () => {
  assert.equal(byId.size,directory.length);
  const official = new Set<string>();
  for (const [id, item] of Object.entries(rechecked)) {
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
      assert.ok(Number.isInteger(value) && value!>=0 && value!<=10,row.id+' axis '+index);
      assert.ok(!grade.pending?.startsWith('경로 재확인 필요'),row.id);
    }
  }
  for(const records of [addressRows,seoulRows,tierRows,rechecked]){
    for(const [id,input] of Object.entries(records)){
      const row=lookup(id);
      assert.equal(row.homes,input.homes);
      assert.equal(row.address,input.address);
      assert.deepEqual(row.coordinates,input.coordinates);
      assert.equal(row.grades[2].label,input.homes.toLocaleString('ko-KR')+'세대');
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
  assert.ok(!open.unranked.some(row=>row.reason==='insufficient-metrics'));
  const capped=evaluate(1);
  assert.equal(capped.matched,0);
  assert.equal(capped.unranked.length,directory.length);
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
