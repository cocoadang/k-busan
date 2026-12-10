import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import references from '../housing/apt-map-outlines/market-reviewed-dec10-uiwang-followup.json';

test('Uiwang City Hall, Taejeon, and the current Suji links preserve exact outline and sale data',()=>{
  const expected:Record<string,number>={
    'catalog-b7bc088606950ebad1723836':8,'catalog-01f47fe26e43f2e28c37f820':2,
    'catalog-e370fd4fe9e7459fa1fbafe8':5,'catalog-2cd284bfdb2e5ddac15ab4d4':0,
    'catalog-5b693594d444e85b51194bf1':13,'catalog-6fa2c9f252a42b4d67ceef76':22,
    'catalog-626a2b64642e86b230f8154a':50,'catalog-5c58251d0b616cf9aba0c1c4':53,
  };
  const dir=aptCatalogMarketDirectory();
  for (const [id,count] of Object.entries(expected)){
    const record=references[id as keyof typeof references];
    const entry=dir.find(r=>r.id===id);
    assert.ok(entry?.outline?.length);
    assert.equal(aptCatalogMarketTierLink(record.tierArea,{...entry,coordinates:record.tierAnchor as [number,number]}),id);
    assert.deepEqual(officialAptTierBoundary(record.tierArea,{...entry,coordinates:record.tierAnchor as [number,number]})?.outline,entry.outline);
    assert.equal(aptCatalogMarketHistory(id)?.rows.length,count);
  }
  const presale=aptCatalogMarketHistory('catalog-2cd284bfdb2e5ddac15ab4d4');
  assert.equal(presale?.rightsRows?.length,3);
  assert.ok(presale?.rightsRows?.every(r=>r.at(-1)==='입주권'));
  assert.equal(references['catalog-5b693594d444e85b51194bf1'].outlineSource,'building_footprints');
});
