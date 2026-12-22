import assert from 'node:assert/strict';
import test from 'node:test';
import { adjacentApartmentBoundary, correctDeogyuAccess } from '../housing/aptAdjacentApartmentBoundaries';
import { createAptDirectoryHandler } from '../housing/aptIndependentSearch';
import { aptVerifiedComplexIdentity } from '../housing/aptOfficialComplexFacts';
import { aptUnifiedCatalogDirectory } from '../housing/aptUnifiedCatalog';
import type { AptLocationGrade } from '../housing/aptLocationScores';
import type { AptOutline } from '../housing/aptComplexOutline';

function inside(outline: AptOutline, [y,x]: number[]) {
  return outline.some(([ring]) => {
    let contained = false;
    for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
      const [y1,x1] = ring[i], [y2,x2] = ring[j];
      if ((y1>y)!==(y2>y) && x<(x2-x1)*(y-y1)/(y2-y1)+x1) contained = !contained;
    }
    return contained;
  });
}

test('numbered estates on the same lot keep their own marker and outline', () => {
  for (const [id,other] of [
    ['A13599303',[37.488462,127.072374]],
    ['A42084908',[37.5084741,126.7652964]],
  ] as const) {
    const surface = adjacentApartmentBoundary(id)!;
    assert.deepEqual(aptVerifiedComplexIdentity(id)?.coordinates,surface.coordinates);
    assert.ok(inside(surface.outline,surface.coordinates));
    assert.ok(!inside(surface.outline,[...other]));
  }
  assert.equal(adjacentApartmentBoundary('unknown'),undefined);
});

test('Yangji Block 6 does not repeat the homes or location of the other managed sites', () => {
  const directory = new Map(aptUnifiedCatalogDirectory(new Date('2026-12-22T00:00:00Z')).map(r=>[r.id,r]));
  const block2 = directory.get('catalog-aa59aef395c56404a4c6eb7c')!;
  const block6 = directory.get('catalog-9aa86031075722a7dc19ec47')!;
  const geumho = directory.get('catalog-5ba43597d2161af85ec84de1')!;
  assert.equal(block6.homes,128);
  assert.equal(block2.homes + block6.homes,896);
  assert.equal(geumho.homes,158);
  assert.ok('outline' in block6 && block6.outline);
  assert.ok(inside(block6.outline,block6.coordinates!));
  assert.ok(!inside(block6.outline,geumho.coordinates!));
  assert.ok(!inside(block6.outline,block2.coordinates!));
  assert.equal(block6.grades[1].stationDistanceMetres,204.884284);
  assert.equal(block6.grades[5].schoolDistanceMetres,70.431);
});

test('newer measured walks and school assignments supersede a historical estimate', () => {
  const grades: AptLocationGrade[] = Array.from({length:6},()=>({grade:null}));
  grades[1] = {grade:3,label:'부천시청 4번 출구 · 카카오 도보 경로 · 최단 보행망 554m'};
  grades[5] = {grade:4,label:'부천부흥초등학교 · 공식 통학구역 · 경계 인근 또는 기준점 연결 추정 · 최단 보행망 240m',
    source:'https://www.data.go.kr/data/15159265/fileData.do'};
  const original = structuredClone(grades);
  correctDeogyuAccess('A42084908',grades,true);
  assert.deepEqual(grades,original);
  correctDeogyuAccess('A13599303',grades,false);
  assert.deepEqual(grades,original);
});

test('directory keeps Gaepo distances and uses both Deogyu catchments while preserving terrain', async () => {
  const gaepo = {
    id:'A13599303', region:'서울', lawd:'11680', name:'개포주공6단지', dong:'개포동', district:'강남구',
    coordinates:[37.488462,127.072374], homes:1060, address:'서울특별시 강남구 개포로 516', parcel:'185-0',
    grades:Array.from({length:6},()=>({grade:null})), approvalDate:'1983-10-26', seedSalesJson:'[]',
  };
  const manifest = { count:1, revision:'kapt-20261127-dbd055e8c9a1' };
  const db = {collection:()=>({doc:()=>({
    get:async()=>({data:()=>manifest}),
    collection:()=>({get:async()=>({size:1,docs:[{id:gaepo.id,data:()=>gaepo}]})}),
  })})};
  const handler = createAptDirectoryHandler(()=>db as never);
  type Site = {id:string; coordinates:number[]; outline:AptOutline; grades:AptLocationGrade[]};
  let rows:Site[]=[];
  await handler({} as never,{
    setHeader:()=>undefined,
    json:(data:{directory:Site[]})=>{rows=data.directory;},
    status:(code:number)=>assert.fail('HTTP '+code),
  } as never,()=>undefined);
  const old = rows.find(r=>r.id===gaepo.id)!;
  assert.ok(inside(old.outline,old.coordinates));
  assert.equal(old.grades[1].score,9);
  assert.equal(old.grades[5].score,8);
  const site = rows.find(r=>r.id==='A42084908')!;
  assert.ok(inside(site.outline,site.coordinates));
  assert.equal(site.grades[1].stationDistanceMetres,467.25519);
  assert.equal(site.grades[1].score,6);
  assert.equal(site.grades[5].schoolDistanceMetres,111.904);
  assert.equal(site.grades[5].score,8);
  assert.match(site.grades[5].summary!,/부천부흥초.*부천중원초/);
  assert.match(site.grades[4].label!,/6\.7m/);
  assert.equal(site.grades[4].score,8);
});
