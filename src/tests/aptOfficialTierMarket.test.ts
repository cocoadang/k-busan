import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, cleanKnownAptOutlineOverlap, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
test('verified Jamwon boundaries preserve the existing two tier reference identities', () => {
  for(const [name,coords] of [
    ['아크로리버뷰신반포',[37.513555,127.006052] as [number,number]],
    ['반포센트럴자이',[37.507069,127.001701] as [number,number]],
  ] as const){
    const found=officialAptTierBoundary('잠원',{name,coordinates:coords});
    assert.ok(found?.outline.length);
    assert.equal(found.outlineSource,'vworld');
    assert.equal(officialAptTierBoundary('반포',{name,coordinates:coords}),undefined);
  }
});
test('map-only identities link to source-matched transaction history, not the existing search IDs', () => {
  const row=(name:string)=>aptCatalogMarketDirectory().find(row=>row.name.replaceAll(' ','')===name);
  for(const [name,expected] of [['아크로리버뷰신반포',12],['반포센트럴자이',10],['미성2차',8]] as const){
    const known=row(name) ?? aptCatalogMarketDirectory().find(x=>x.name.includes(name));
    assert.ok(known,name);
    assert.ok(known.marketOnly);
    assert.match(known.id,/^catalog-[a-f0-9]{24}$/);
    assert.equal(aptCatalogMarketHistory(known.id)?.rows.length,expected);
  }
  const records=aptCatalogMarketDirectory();
  assert.equal(records.length,114);
  assert.equal(records.reduce((n,value)=>n+(aptCatalogMarketHistory(value.id)?.rows.length ?? 0),0),4662);
  assert.equal(aptCatalogMarketHistory('toString'),undefined);
  assert.match(aptCatalogMarketTierLink('잠원',{name:'반포센트럴자이',homes:757,coordinates:[37.507069,127.001701]}) ?? '',/^catalog-/);
  assert.equal(aptCatalogMarketTierLink('잠원',{name:'반포센트럴자이',homes:758,coordinates:[37.507069,127.001701]}),undefined);
});

test('removes only the known foreign southern component of Bukhan Mountain Prugio', () => {
  const poly=(y:number): [number,number][][]=>[[[y,127],[y,127.001],[y+.0001,127],[y,127]]];
  const s=poly(37.601),n=poly(37.606);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10027816',[s,n]),[n]);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10000001',[s,n]),[s,n]);
  assert.deepEqual(cleanKnownAptOutlineOverlap('A10027816',[s]),[s]);
});
