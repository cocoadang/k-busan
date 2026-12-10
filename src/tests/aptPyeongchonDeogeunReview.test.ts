import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import { reviewedAptMapOutline } from '../housing/aptReviewedMapOutlines';

test('known Pyeongchon boundaries keep residential phases separate', () => {
  for(const [id,count] of [['A10022268',3],['A10022506',2]] as const){
    const known=reviewedAptMapOutline(id);
    assert.ok(known);
    assert.equal(known.outlineSource,'osm');
    assert.equal(known.outline.length,count);
    assert.ok(known.outlineReference?.startsWith('https://www.openstreetmap.org/way/'));
    for (const part of known.outline) for(const ring of part) assert.deepEqual(ring[0],ring.at(-1));
  }
});

test('four Deogeun representatives link to their own exact outline and ordinary transaction', () => {
  const inventory=aptCatalogMarketDirectory();
  for (const [id,name,homes,tierPin,n] of [
    ['catalog-e9b625382649c36885d630fa','DMC한강호반써밋',560,[37.5814877,126.8602005],25],
    ['catalog-8e4253fc9552b55ff13cfd54','DMC한강숲중흥S-CLASS',894,[37.583064,126.8684653],36],
    ['catalog-46094eaeea15c64f909ff909','DMC디에트르한강',622,[37.5801251,126.8649549],45],
    ['catalog-4b64b9f7fe42bdcb0a33f9a6','DMC자이더리버',702,[37.5802285,126.8685972],54],
  ] as [string,string,number,[number,number],number][]){
    const request={name,homes,coordinates:tierPin};
    const row=inventory.find(c=>c.id===id);
    assert.ok(row?.outline?.length);
    assert.equal(aptCatalogMarketTierLink('덕은',request),id);
    assert.equal(aptCatalogMarketTierLink('덕은',{...request,homes:homes-1}),undefined);
    assert.equal(aptCatalogMarketTierLink('수지',request),undefined);
    assert.deepEqual(officialAptTierBoundary('덕은',request)?.outline,row.outline);
    assert.equal(aptCatalogMarketHistory(id)?.rows.length,n);
  }
});

test('Bisan Xi approved sales-plan outlines and rights are not posted as legal lines or ordinary sales', () => {
  const id='catalog-1dc98fa28ce385c20c430641';
  const known=aptCatalogMarketDirectory().find(r=>r.id===id);
  assert.ok(known);
  assert.equal(known.homes,2737);
  assert.equal(aptCatalogMarketTierLink('비산',known),id);
  const geometry=officialAptTierBoundary('비산',known);
  assert.equal(geometry?.outlineSource,'sales_plan');
  assert.equal(geometry?.outline?.length,2);
  const history=aptCatalogMarketHistory(id);
  assert.deepEqual(history?.rows,[]);
  assert.equal(history?.rightsRows?.length,34);
  assert.ok(history?.rightsRows?.some(x=>x[0]==='2025-12-11' && x[1]===59.9833 && x[2]===103800 && x[3]===18 && x[4]==='입주권'));
});
