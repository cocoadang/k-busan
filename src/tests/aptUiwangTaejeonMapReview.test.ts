import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory, aptCatalogMarketTierLink, officialAptTierBoundary } from '../housing/aptOfficialTierMarket';
import { isAptReferenceOutline, outlineAttribution } from '../housing/aptComplexOutline';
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
  assert.equal(references['catalog-5b693594d444e85b51194bf1'].outlineSource,'lx_parcel');
});

test('Desian sales-plan outline includes all five apartments, not roads, public park, or separate retail', () => {
  const id='catalog-0b52061cbb81b106e7e3ab27';
  const entry=aptCatalogMarketDirectory().find(r=>r.id===id);
  assert.ok(entry?.outline);
  const source=references[id];
  assert.equal(source.outlineSource,'sales_plan');
  assert.deepEqual(officialAptTierBoundary('오전',{...entry,coordinates:source.tierAnchor as [number,number]})?.outline,entry.outline);
  const ring=source.outline[0][0];
  const inside=([lat,lng]:number[])=>ring.slice(1).reduce((hit,[y,x],i)=>{
    const [a,b]=ring[i];
    return (a>lat)!==(y>lat) && lng<(x-b)*(lat-a)/(y-a)+b ? !hit : hit;
  },false);
  for (const point of [
    [37.3602304,126.9646953],[37.3596747,126.9652106],[37.3596892,126.9657801],
    [37.3603494,126.9660649],[37.3608509,126.9653959],
  ]) assert.ok(inside(point));
  for (const point of [
    [37.3592382,126.9651428],[37.3591913,126.9654276],[37.3598732,126.9664852],
  ]) assert.ok(!inside(point));
  assert.equal(aptCatalogMarketHistory(id)?.rightsRows?.length,94);
});

test('Taejeon LX parcel reference is attributed covers known phase-three buildings without extending into other phases', () => {
  const ref=references['catalog-5b693594d444e85b51194bf1'];
  assert.equal(ref.pnu,'4161011000106870000');
  assert.equal(ref.outline.length,1);
  assert.ok(isAptReferenceOutline(ref.outlineSource as 'lx_parcel'));
  assert.match(outlineAttribution('lx_parcel',ref.outlineReference).label,/LX한국국토정보공사/);
  const ring=ref.outline[0][0];
  const inside=([lat,lng]:number[])=>ring.slice(1).reduce((hit,[y,x],i)=>{
    const [a,b]=ring[i];
    return (a>lat)!==(y>lat) && lng<(x-b)*(lat-a)/(y-a)+b ? !hit : hit;
  },false);
  for (const point of [
    [37.386214,127.236135],[37.386687,127.236397],[37.387096,127.236728],
    [37.387478,127.237226],[37.387912,127.237645],
  ]) assert.ok(inside(point));
  assert.ok(!inside([37.38636208,127.23714042])); // neighboring phase building
  assert.deepEqual(ring[0],ring.at(-1));
});
