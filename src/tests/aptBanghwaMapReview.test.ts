import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';

test('방화4단지는 831번지 지적 경계와 국토부 원본 거래를 같은 좌표로 연결한다', () => {
  const id='catalog-3f0ba9c357f994860440a34d';
  const found=aptCatalogMarketDirectory().find(row=>row.id===id);
  assert.ok(found);
  assert.equal(found.homes,680);
  assert.equal(aptCatalogMarketTierLink('방화',found),id);
  const boundary=officialAptTierBoundary('방화',found);
  assert.equal(boundary?.outlineSource,'vworld');
  assert.deepEqual(found.outline,boundary?.outline);
  assert.equal(aptCatalogMarketHistory(id)?.rows.length,19);
});
