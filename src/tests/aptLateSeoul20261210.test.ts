import assert from 'node:assert/strict';
import test from 'node:test';
import cadastral from '../housing/aptSeoulCadastralOutlines.json';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';

test('Seongsan Siyoung replaces incomplete outline with cadastral multipart without changing identity',()=>{
  const s=cadastral.complexes.A12185004;
  assert.equal(s.parcelId,'1144012500104460000');
  assert.deepEqual(s.relatedParcelIds,['1144012500104500000']);
  assert.equal(s.replaceExisting,true);
  assert.equal(s.outline.length,2);
  assert.ok(s.outline.every(part=>part[0].length>20));
});

test('Seoul One, Hongje Hanyang, and Doksan 14 point to their own verified histories',()=>{
  const representatives=[
    ['광운대','서울원 아이파크',[37.6183129,127.0645121],2264,'catalog-598ce860ac986c697efa8996',0,'sales_plan'],
    ['홍제','홍제한양',[37.583006,126.947545],998,'catalog-bf79f5cd4a124e9781120899',53,'vworld'],
    ['독산','독산주공14단지',[37.4601188,126.8865685],840,'catalog-29e0f60d524ffece8a6c1605',67,null],
  ] as const;
  for (const [tier,name,coordinates,homes,id,count,outlineSource] of representatives) {
    const x={name,coordinates:[...coordinates] as [number,number],homes};
    assert.equal(aptCatalogMarketTierLink(tier,x),id);
    assert.equal(aptCatalogMarketTierLink(tier,{...x,homes:homes+1}),undefined);
    const history=aptCatalogMarketHistory(id);
    assert.equal(history?.rows.length,count);
    if (outlineSource) assert.equal(officialAptTierBoundary(tier,x)?.outlineSource,outlineSource);
    if (tier==='광운대') {
      assert.equal(history?.rightsRows?.length,111);
      assert.ok(history?.rightsRows?.every(r=>r[4]==='분양권'));
    }
  }
  assert.equal(aptCatalogMarketDirectory().some(x=>x.id===representatives[2][4]),false);
});
