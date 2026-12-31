import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {RepresentativeSchoolDetail} from '../../apps/apt/screens/ApartmentBudgetSearch';
import {centralDirectory} from '../housing/aptCentralCatalog';
import {regionalAccess} from '../housing/aptRegionalAccess';
import {appendAptMapSearchCandidates, aptListingMapUrl, createAptListingSelector, findAptMatches, type SearchQuery} from '../housing/aptSearchMatches';
import type {Sale} from '../housing/aptBudgetSales';

const query: SearchQuery = {minimum:0,maximum:100_000,workplaces:[]};
const grades = Array.from({length:6},()=>({grade:4,score:8,source:'reviewed'}));
const office: SearchQuery['workplaces'][number] = {number:1,place:{label:'회사',address:'서울',coordinates:[37.5,127]}};

test('adding an office without a scored route leaves the ranking and verified groups unchanged',()=>{
  const directory = ['a','b'].map(id=>({id,name:id,grades}));
  const prices: Record<string,Sale[]> = {a:[['2026-12-01',59,100_000,9]],b:[['2026-12-01',59,85_000,9]]};
  const tiers = {b:{name:'급지 확인',rank:4.5}};
  const run = (workplaces: SearchQuery['workplaces']) => findAptMatches({...query,workplaces},{directory,prices},null,undefined,tiers)
    .map(row=>[row.complex.id,row.points.verifiedWeight,row.priority,row.coverageMask]);
  const before = run([]);
  assert.deepEqual(before.map(row=>row.slice(0,2)),[['b',80],['a',50]]);
  assert.deepEqual(run([office]),before);
  assert.deepEqual(run([office,{...office,number:2}]),before);
});

test('re-ranking reuses the selected sale and changes when the cap or underlying feed changes',()=>{
  const choose = createAptListingSelector();
  const sales: Sale[] = [['2026-12-01',59.971,78_000,11],['2026-12-02',59.971,82_000,7]];
  const directory = [{id:'a',name:'A',grades}];
  const {feed} = appendAptMapSearchCandidates(query,{directory:[],prices:{}},
    {directory,prices:{a:sales},fallbackPrices:{},recordedSaleIds:['a']},choose);
  const selection = choose('a',sales,undefined,query);
  assert.equal(findAptMatches(query,feed,null,undefined,undefined,choose)[0].listing,sales[1]);
  assert.equal(choose('a',sales,undefined,{...query,workplaces:[office]}),selection);
  assert.equal(choose('a',sales,undefined,{...query,maximum:80_000}).listing,undefined);
  assert.equal(choose('a',[sales[0]],undefined,query).listing,sales[0]);
});

test('unranked supplemental listings link to their precise size, and no-sale links omit area',()=>{
  const {unranked} = appendAptMapSearchCandidates(query,{directory:[],prices:{}},{
    directory:[{id:'a&b',name:'A',grades:[]}],prices:{'a&b':[['2026-12-01',59.971,78_000,11],['2026-12-02',84.9,91_000,7]]},
    fallbackPrices:{},recordedSaleIds:['a&b'],
  });
  assert.equal(unranked[0].reason,'insufficient-metrics');
  assert.equal(aptListingMapUrl(unranked[0].complex.id,unranked[0].listing?.[1]),'/?view=map&complex=a%26b&area=59.971');
  assert.equal(aptListingMapUrl('a&b'),'/?view=map&complex=a%26b');
});

test('Indong Hyundai separates ten default assignments, one-way choice and distance by year',()=>{
  const id='A30076903';
  const lookup = (year:number)=>centralDirectory(new Date(Date.UTC(year,6,1))).find(row=>row.id===id)!;
  const original=lookup(2026), next=lookup(2027);
  const notice=original.central.schoolByBuilding!;
  assert.deepEqual(notice.byBuilding.map(row=>[row.schoolName,row.buildingNumbers]),[
    ['대전신흥초등학교',[101,102,103,104]],['대전천동초등학교',[105,106,107,108,109,110]],
  ]);
  assert.equal(notice.oneWayChoice?.defaultAssignment,false);
  assert.deepEqual(regionalAccess(id,'대전',2026).schoolGrade.schoolAssignment?.schools,['대전신흥초등학교','대전천동초등학교']);
  assert.equal(original.grades[5].schoolAssignment?.source,notice.source);
  assert.equal(next.grades[5].schoolAssignment,undefined);
  assert.equal(original.grades[5].schoolDistanceMetres,494.583);
  assert.equal(original.grades[5].score,4);
  assert.equal(next.grades[5].score,original.grades[5].score);
  assert.equal(next.grades[5].schoolDistanceMetres,original.grades[5].schoolDistanceMetres);
  const html=renderToStaticMarkup(createElement(RepresentativeSchoolDetail,{grade:next.grades[5],byBuilding:notice,year:2027}));
  assert.match(html,/2026학년도 동별 배정/);
  assert.match(html,/2027학년도 미확인/);
  assert.match(html,/101~104동 · 대전신흥초등학교/);
  assert.match(html,/105~110동 · 대전천동초등학교/);
  assert.match(html,/세천초등학교는 전·입학 선택만 가능/);
  assert.match(html,/거리 비교용 · /);
});

test('Surubae 9 confirms all 16 blocks including 914 without changing the measured school distance',()=>{
  const id='A10023365';
  const row=centralDirectory(new Date('2027-03-01T00:00:00+09:00')).find(r=>r.id===id)!;
  const notice=row.central.schoolByBuilding!;
  const direct=regionalAccess(id,'세종',2027).schoolGrade;
  assert.equal(notice.schoolYear,2027);
  assert.equal(notice.byBuilding.length,1);
  assert.deepEqual(notice.byBuilding[0].buildingNumbers,Array.from({length:16},(_,i)=>901+i));
  assert.equal(notice.byBuilding[0].zoneId,'Z000106233');
  assert.equal(notice.byBuilding[0].schoolId,'B000026572');
  assert.equal(direct.schoolAssignment?.kind,'confirmed');
  assert.equal(direct.schoolAssignment?.asOf,'2026-10-26');
  assert.deepEqual(direct.schoolAssignment?.schools,['솔빛초등학교']);
  assert.deepEqual(row.grades[5].schoolAssignment,direct.schoolAssignment);
  assert.equal(row.grades[5].schoolDistanceMetres,505.191);
  assert.equal(regionalAccess(id,'세종',2028).schoolGrade.schoolAssignment,undefined);
  const html=renderToStaticMarkup(createElement(RepresentativeSchoolDetail,{grade:row.grades[5],byBuilding:notice,year:2027}));
  assert.match(html,/901~916동 · 솔빛초등학교/);
  assert.doesNotMatch(html,/나루초|미확인/);
});
