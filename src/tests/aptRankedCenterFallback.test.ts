import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { aptRankedStationCenter, aptRankedSchoolCenter } from '../housing/aptRankedCenterFallback';
import type { AptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';

const empty = {grade:null};
const asOf = new Date('2026-12-21T12:00:00Z');
const outline = [[[37,127],[37.01,127],[37.01,127.01],[37,127]]];
const site = {address:'fixture', outline, outlineSource:'osm'};
const evidence = {address:site.address,outlineSource:'osm' as const,
  outlineHash:createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
  metres:100.5,source:'https://example.com/official-points'};
const notice = {academicYear:2027, coverage:'whole-verified-compound', school:{id:'fixture-school',name:'예시초'},
  noticeUrl:'https://example.com/notice'} as Extract<AptSchoolEnrollmentNotice,{coverage:'whole-verified-compound'}>;
const school = {...evidence, assignmentYear:2027 as const, noticeUrl:notice.noticeUrl, schoolId:notice.school.id};
const station = {...evidence, station:'예시역'};

test('uses exact precomputed distance only for an unchanged verified complex exterior', () => {
  assert.equal(aptRankedStationCenter(empty,site,station).stationDistanceMetres,100.5);
  assert.equal(aptRankedStationCenter(empty,site,station).distanceBasis,'center');
  assert.equal(aptRankedStationCenter(empty,site,{...station,metres:150.01}).score,9);
  for (const invalid of [{...site,outline:[]},{...site,address:'another'}, {...site,outlineSource:'sales_plan'}]) {
    assert.equal(aptRankedStationCenter(empty,invalid,station),empty);
  }
});

test('keeps existing route and school exterior, refuses a mismatched school, and caps unverified crossings', () => {
  assert.equal(aptRankedSchoolCenter(empty,site,notice,school,asOf).score,8);
  assert.equal(aptRankedSchoolCenter(empty,site,notice,{...school,schoolId:'wrong'},asOf),empty);
  assert.equal(aptRankedSchoolCenter(empty,site,notice,{...school,buildings:[101]},asOf),empty);
  const routed = {grade:3, distanceBasis:'walk'} as const;
  const exterior = {grade:2, distanceBasis:'boundary'} as const;
  assert.equal(aptRankedStationCenter(routed,site,station),routed);
  assert.equal(aptRankedSchoolCenter(exterior,site,notice,school,asOf),exterior);
});

test('map preserves the ranked center data over stale geometry, but can show a reviewed walk', async () => {
  const {aptMapRadar} = await import('../housing/aptMapRadar');
  const stationGrade = aptRankedStationCenter(empty,site,station);
  const schoolGrade = aptRankedSchoolCenter(empty,site,notice,school,asOf);
  const complex = {id:'center-fixture',name:'예시단지',homes:300,marketOnly:true,grades:[empty,stationGrade,empty,empty,empty,schoolGrade]};
  const rendered = aptMapRadar(complex,2026,{access:{station:['다른역',45,'1','boundary',null],
    school:['다른초',6,'way/1','boundary',null]}});
  assert.equal(rendered[1],stationGrade);
  assert.equal(rendered[5],schoolGrade);
  const routed = aptMapRadar(complex,2026,{access:{station:['예시역',160,'1','walk',0,'https://map.kakao.com/?map_type=TYPE_MAP&target=walk&rt=123,456&test=1'],
    school:['예시초',155,'way/1','walk',0]}});
  assert.equal(routed[1].distanceBasis,'walk');
  assert.equal(routed[5].distanceBasis,'walk');
});

test('2026 center is held when a 2027 notice exists and expires at the KST school-year rollover', () => {
  const current = {...evidence, assignmentYear:2026 as const, schoolId:'koies-fixture', schoolName:'예시초'};
  assert.equal(aptRankedSchoolCenter(empty,site,undefined,current,asOf).schoolDistanceMetres,100.5);
  assert.equal(aptRankedSchoolCenter(empty,site,notice,current,asOf),empty);
  assert.equal(aptRankedSchoolCenter(empty,site,undefined,current,new Date('2027-02-28T14:59:59Z')).schoolDistanceMetres,100.5);
  assert.equal(aptRankedSchoolCenter(empty,site,undefined,current,new Date('2027-02-28T15:00:00Z')),empty);
});

test('exact reviewed named OSM compounds expose a versioned outline in the map directory', async () => {
  const {aptCatalogMarketDirectory} = await import('../housing/aptOfficialTierMarket');
  const rows = new Map(aptCatalogMarketDirectory(asOf).map(x=>[x.id,x]));
  for (const [id,way] of [['A13402305','895482732/history/4'],['A13813006','1078936525/history/3'],
    ['A12009304','463554709/history/5']]) {
    const row = rows.get(id);
    assert.equal(row?.outlineSource,'osm');
    assert.ok(row.outline?.length);
    assert.equal(row.outlineReference,'https://www.openstreetmap.org/way/'+way);
  }
});

test('actual finder sidecar carries the source-aligned center and the three perimeters',async()=>{
  const {catalogAptSearchSidecar} = await import('../housing/aptIndependentSearch');
  const {aptCatalogMarketDirectory} = await import('../housing/aptOfficialTierMarket');
  const directory = new Map(aptCatalogMarketDirectory(asOf).map(row=>[row.id,row]));
  const finder = new Map(catalogAptSearchSidecar(new Set(),new Set(),'2026-12-21',new Map(),[]).directory.map(row=>[row.id,row]));
  const gtx = directory.get('catalog-842acfbbdbad10ea6625bf00')?.grades[1];
  assert.equal(gtx?.stationDistanceMetres,1202.004);
  assert.equal(gtx?.score,1);
  assert.deepEqual(finder.get('catalog-842acfbbdbad10ea6625bf00')?.grades[1],gtx);
  for (const id of ['catalog-0a1a50b16aa54329d12f0c61','catalog-a3ba7b12c25d82260c2642ca','catalog-34ab74455c5a68975a382c54']) {
    const grade=directory.get(id)?.grades[5];
    assert.equal(grade?.distanceBasis,'boundary');
    assert.equal(grade?.score,8);
    assert.deepEqual(finder.get(id)?.grades[5],grade);
  }
});

test('confirmed mapped exit outranks the center record and keeps versioned provenance',async()=>{
  const {aptCatalogMarketDirectory} = await import('../housing/aptOfficialTierMarket');
  const rank=aptCatalogMarketDirectory(asOf).find(row=>row.id==='catalog-84e7f30c21c8fae6cfded37d')?.grades[1];
  assert.equal(rank?.distanceBasis,'boundary');
  assert.equal(rank?.stationDistanceMetres,193.865182);
  assert.equal(rank?.source,'https://www.openstreetmap.org/node/3403538155/history/4');
  assert.match(rank?.label??'',/백석역 4번 출입구/);
});
