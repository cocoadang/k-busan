import {test} from 'node:test';
import assert from 'node:assert/strict';
import { aptLivingAssignment, aptLivingPriceRows } from '../housing/aptLivingPriceMap';
import { aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import outlines from '../housing/apt-map-outlines/canonical-naeson-dec10.json';
import naeson from '../housing/aptTierNaesonReview.json';

test('Naeson is independent of Indeogwon and lists four requested nonduplicate identities', () => {
  const directory=naeson.complexes.flatMap(x=>x.kaptId ? [{
    id:x.kaptId,name:x.name,district:x.district,dong:x.dong,homes:x.homes,coordinates:x.coordinates as [number,number],
  }] : []);
  directory.push({ id:'A10019999',name:'포일동 비교',district:'의왕시',dong:'포일동',homes:1500,coordinates:[37.395,126.992] });
  assert.equal(aptLivingAssignment(directory.at(-1)!,{}),'인덕원');
  for (const row of directory.slice(0,-1)) assert.equal(aptLivingAssignment(row,{}),'내손');
  const x=aptLivingPriceRows({directory,prices:{A10019999:[['2026-07-15',84,160000,9]]},
    months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
  });
  const r=x.rows.find(x=>x.name==='내손');
  assert.equal(r?.rankedComparisons.length,4);
  assert.deepEqual(r?.rankedComparisons.map(v=>[v.name,v.price,v.tradeKind]),[
    ['인덕원센트럴자이',115358,0],['이편한세상인덕원더퍼스트',109686,0],
    ['래미안에버하임',103188,0],['인덕원자이SKVIEW',101299,1],
  ]);
  assert.ok(x.rows.find(x=>x.name==='인덕원')?.rankedComparisons.every(v=>!directory.slice(0,-1).some(a=>a.id===v.id)));
  const everheim=r?.rankedComparisons.find(v=>v.name==='래미안에버하임');
  assert.ok(everheim);
  assert.equal(aptCatalogMarketTierLink('내손',everheim),'catalog-b242d3948e965726e6287b16');
  assert.equal(aptCatalogMarketTierLink('호계',everheim),undefined);
  assert.equal(officialAptTierBoundary('내손',everheim)?.outlineSource,'vworld');
});

test('official gazette and developer plan are never presented as the same cadastral class',()=>{
  assert.equal(outlines.A43770703.outline.length,4);
  assert.equal(outlines.A43770703.outlineSource,'vworld');
  assert.equal(outlines.A10020620.outline.length,1);
  assert.equal(outlines.A10020620.outlineSource,'sales_plan');
  assert.match(outlines.A10020620.reference,/xi\.co\.kr/);
  const sk=naeson.complexes.find(c=>c.kaptId==='A10020620');
  assert.equal(sk?.rows.filter(x=>x[4]===1).length,10);
  assert.equal(sk?.rows.filter(x=>x[4]===2).length,4);
  assert.ok(sk?.rows.every(x=>x[4]!==0));
});
