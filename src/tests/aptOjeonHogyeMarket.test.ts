import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';

test('Ojeon retains an existing apartment and a separately labelled rights history with distinct outlines', ()=>{
  const dir=aptCatalogMarketDirectory();
  for (const [id,kind,sales,rights] of [
    ['catalog-31448007f48ea9fe5117f36a','osm',66,0],
    ['catalog-0b52061cbb81b106e7e3ab27','sales_plan',0,94],
  ] as const){
    const item=dir.find(x=>x.id===id);
    assert.ok(item);
    assert.equal(aptCatalogMarketTierLink('오전',item),id);
    assert.equal(aptCatalogMarketTierLink('호계',item),undefined);
    const tier=officialAptTierBoundary('오전',item);
    assert.equal(tier?.outlineSource,kind);
    assert.deepEqual(tier?.outline,item.outline);
    const book=aptCatalogMarketHistory(id);
    assert.equal(book?.rows.length,sales);
    assert.equal(book?.rightsRows?.length ?? 0,rights);
    if(rights)assert.deepEqual(new Set(book?.rightsRows?.map(v=>v[4])),new Set(['입주권','분양권']));
  }
});
