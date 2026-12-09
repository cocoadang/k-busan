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


test('Indeogwon The First uses its official MOLIT alias by verified lot, not the adjacent apartment', async () => {
  const { projectSales } = await import('../housing/aptIndependentSearch');
  const { default: archive } = await import('../housing/aptIndeogwonTheFirstSales.json');
  const complex = {id:'A43770703', name:'이편한세상인덕원더퍼스트', dong:'내손동', parcel:'846',lawd:'41430',homes:2422};
  const row = {aptNm:'의왕내손e편한세상', umdNm:'내손동',jibun:'846',dealYear:'2026',dealMonth:'11',dealDay:'28',excluUseAr:'84.92',dealAmount:'118,000',floor:'3'};
  assert.equal(archive.rows.length,311);
  const result = projectSales([row,{...row,aptNm:'인덕원퍼스비엘',jibun:'661'}],[complex],'202611');
  assert.deepEqual(result.sales[complex.id],[['2026-11-28',84.92,118000,3]]);
});

import { aptBrandNameGrade } from '../housing/aptBrandNameGrade';
test('market-only API directory exposes the same name-only brand score', () => {
  for (const row of aptCatalogMarketDirectory()) assert.deepEqual(row.grades[0], aptBrandNameGrade(row.name));
});
