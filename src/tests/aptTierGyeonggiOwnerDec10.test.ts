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


test('West Pangyo replaces only Sanun 13 and 14, allowing the two requested complexes below 400 households',()=>{
  const directory:AptTierComplex[]=[
    {id:'A46341003',name:'판교원한림풀에버9단지',district:'성남시 분당구',dong:'운중동',homes:1045,coordinates:[37.389256,127.094884]},
    {id:'A46379108',name:'산운마을13단지',district:'성남시 분당구',dong:'운중동',homes:1396},
    {id:'unselected-small',name:'산운마을 미선정 단지',district:'성남시 분당구',dong:'운중동',homes:360},
  ];
  const priceRows:[string,number,number,number][]=[['2026-11-01',84,250000,5]];
  const {rows}=aptLivingPriceRows({
    directory,prices:Object.fromEntries(directory.map(c=>[c.id,priceRows])),
    months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    referenceHouseholds:{e1e570a96a0f9b58e81a7183:504,b27f11cc903adbbf0b6837ef:492,'1038496135c545adcf57f729':492},
    verifiedSupplement:[
      ['성남시 분당구','운중동','reference:e1e570a96a0f9b58e81a7183','산운마을11단지판교포레라움아파트','202611',59,0,1,163506],
      ['성남시 분당구','운중동','reference:b27f11cc903adbbf0b6837ef','산운마을14단지경남아너스빌아파트','202611',59,0,1,220000],
      ['성남시 분당구','운중동','reference:1038496135c545adcf57f729','산운마을14단지경남아너스빌아파트','202611',59,0,1,220000],
    ],
  });
  const west=rows.find(r=>r.name==='서판교');
  assert.ok(west);
  const byName=new Map(west.rankedComparisons.map(r=>[r.name,r]));
  assert.deepEqual([...byName.keys()].sort(),[
    '산운마을10단지(대광로제비앙)','산운마을11단지판교포레라움아파트',
    '산운마을9단지(대방노블랜드)','판교원한림풀에버9단지',
  ]);
  assert.equal(byName.get('산운마을9단지(대방노블랜드)')?.homes,266);
  assert.equal(byName.get('산운마을10단지(대광로제비앙)')?.homes,257);
  assert.equal(byName.get('산운마을9단지(대방노블랜드)')?.price,171005);
  assert.equal(byName.get('산운마을10단지(대광로제비앙)')?.price,165363);
  assert.equal(west.excludedBySize.belowMinimum,1);
});

test('owner moves Winner to Yeomchang and replaces only Haemoro with Central IPark rights in Gwangmyeong',()=>{
  const directory:AptTierComplex[]=[
    {id:'A42376401',name:'광명해모로이연',district:'광명시',dong:'광명동',homes:1267},
    {id:'A10020377',name:'광명센트럴아이파크',district:'광명시',dong:'광명동',homes:1957},
    {id:'A15805303',name:'목동롯데캐슬위너',district:'양천구',dong:'목동',homes:1067},
  ];
  const {rows,recommendationTiers}=aptLivingPriceRows({
    directory, prices:{A42376401:[['2026-11-01',84,850000,5]]},
    months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
  });
  const representatives=(name:string)=>rows.find(r=>r.name===name)?.rankedComparisons;
  const gwangmyeong=representatives('광명');
  assert.deepEqual(gwangmyeong?.map(x=>[x.id,x.price,x.tradeKind]),[['A10020377',127874,1]]);
  assert.deepEqual(representatives('염창')?.map(x=>[x.id,x.price,x.tradeKind]),[['A15805303',133778,0]]);
  assert.equal(recommendationTiers.A15805303?.name,'염창');
});
