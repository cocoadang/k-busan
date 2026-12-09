import assert from 'node:assert/strict';
import test from 'node:test';
import { aptOutlineLabelPoint, outlineAttribution, type AptOutline } from '../housing/aptComplexOutline';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import records from '../housing/apt-map-outlines/market-reviewed-dec09-user-tiers.json';

test('신촌푸르지오 keeps one trading identity and draws both Seoul boundary register parcels', () => {
  const id = 'catalog-369cafb253a99731a0156f53';
  const previousTierCandidate = { name: '신촌푸르지오', homes: 940, coordinates: [37.561909131,126.956000417] as [number,number] };
  const ref=records[id];
  const expected=[[37.559170014, 37.561347938], [126.950906173,126.95525703]];
  const official=officialAptTierBoundary('북아현',previousTierCandidate);
  assert.equal(aptCatalogMarketTierLink('북아현',previousTierCandidate),id);
  assert.ok(official?.outline);
  assert.equal(official.outlineSource,'seoul_kras');
  assert.equal(official.outline.length,2);
  assert.deepEqual(official.outline.map(p=>p[0].length),[32,24]);
  assert.ok(official.outline.every(p=>p.length===1));
  for(const [lat,lng] of official.outline.flat(2)) {
    assert.ok(lat>=expected[0][0] && lat<=expected[0][1]);
    assert.ok(lng>=expected[1][0] && lng<=expected[1][1]);
  }
  assert.ok(official.coordinates && official.coordinates[1]<126.9553);
  assert.ok(aptOutlineLabelPoint(official.outline as AptOutline,official.outlineSource));
  const detail=aptCatalogMarketDirectory().find(r=>r.id===id);
  assert.ok(detail);
  assert.deepEqual(detail.outline,official.outline);
  assert.deepEqual(detail.coordinates,official.coordinates);
  assert.equal(detail.outlineSource,'seoul_kras');
  assert.equal(aptCatalogMarketHistory(id)?.rows.length,25);
  assert.equal(official.outlineReference,outlineAttribution(official.outlineSource).href);
  assert.equal(ref.pnu,'1141011000110110000');
});
