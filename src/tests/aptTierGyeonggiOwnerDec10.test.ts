import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import { aptLivingPriceRows, type AptTierComplex } from '../housing/aptLivingPriceMap';

test('owner-reviewed Gyeonggi representatives use exact trades rather than neighbors or management umbrellas',()=>{
  const directory:AptTierComplex[]=[
    {id:'A46377908',name:'수내푸른마을신성벽산쌍용',district:'성남시 분당구',dong:'수내동',homes:2598},
    {id:'A46392104',name:'수내양지마을청구 관리단지',district:'성남시 분당구',dong:'수내동',homes:896},
    {id:'retained',name:'파크타운아파트',district:'성남시 분당구',dong:'수내동',homes:3028},
    {id:'A10026888',name:'동탄역센트럴상록아파트',district:'화성시 동탄구',dong:'영천동',homes:1005},
    {id:'A10025483',name:'광교 중흥S-클래스 아파트',district:'수원시 영통구',dong:'원천동',homes:2231},
  ];
  const priceRows:[string,number,number,number][]=[['2026-11-01',84,900000,5]];
  const {rows}=aptLivingPriceRows({
    directory,prices:Object.fromEntries(directory.map(c=>[c.id,priceRows])),
    months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    referenceHouseholds:{'af3d65ad283614a90250bf81':958,'eb4e71791459f42194d2d62e':710,'8febe5b5eda21ff0a04399de':710},
    verifiedSupplement:[
      ['수원시 영통구','원천동','reference:af3d65ad283614a90250bf81','광교아이파크아파트','202611',84,0,1,900000],
      ['화성시 동탄구','여울동','reference:8febe5b5eda21ff0a04399de','동탄역 반도유보라 아이비파크7.0 아파트','202611',84,0,1,900000],
      ['화성시 동탄구','청계동','reference:eb4e71791459f42194d2d62e','동탄역 반도유보라 아이비파크7.0 아파트','202611',84,0,1,900000],
    ],
  });
  const names=(place:string)=>new Set(rows.find(r=>r.name===place)?.rankedComparisons.map(c=>c.name));
  assert.deepEqual(names('수내'),new Set(['파크타운아파트','양지마을1단지금호','양지마을2단지청구','양지마을3단지금호']));
  assert.deepEqual(names('오리'),new Set(['까치마을1단지대우롯데선경','까치마을3단지신원']));
  assert.deepEqual(names('신동탄'),new Set(['동탄역롯데캐슬','동탄역 시범 더샵 센트럴시티']));
  const row=rows.find(r=>r.name==='광교')?.rankedComparisons[0];
  assert.ok(row);
  assert.equal(row.id,'A10025483');
  assert.equal(row.price,156012);
  assert.deepEqual(names('광교'),new Set(['광교 중흥S-클래스 아파트']));
  assert.equal(rows.find(r=>r.name==='수내')?.rankedComparisons.find(c=>c.name==='양지마을2단지청구')?.homes,768);
});

test('missing Sunae and Dongtan outlines are shared by exact links on tier and market maps',()=>{
  const records=aptCatalogMarketDirectory();
  for(const [tier,id,source] of [
    ['수내','catalog-f7b5c9ec64a3b81a954c0996','osm'],
    ['수내','catalog-aa59aef395c56404a4c6eb7c','osm'],
    ['수내','catalog-76e820cfd14d0dc5a1a9d79e','osm'],
    ['신동탄','catalog-4c54b49cebb37f483fe1cceb','osm'],
    ['신동탄','catalog-9e4f36d61c3ae69716f8dfd8','vworld'],
  ]) {
    const record=records.find(r=>r.id===id);
    assert.ok(record?.outline?.length, id);
    const boundary=officialAptTierBoundary(tier, record);
    assert.equal(aptCatalogMarketTierLink(tier, record), id);
    assert.deepEqual(boundary?.outline,record.outline);
    assert.equal(boundary?.outlineSource,source);
  }
});
