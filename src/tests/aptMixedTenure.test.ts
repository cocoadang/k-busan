import assert from 'node:assert/strict';
import test from 'node:test';
import { aptMixedTenure, mergeAptMixedTenureDirectory, mixedTenureHouseholds, mixedTenureOwnershipId } from '../housing/aptMixedTenure';
import { aptOfficialComplexFacts } from '../housing/aptOfficialComplexFacts';
import { aptDisplayName } from '../housing/aptComplexNames';
import { aptCatalogMarketDirectory, aptCatalogMarketHistory } from '../housing/aptOfficialTierMarket';
import { canonicalAptMapId } from '../housing/aptCatalogBoundaryTiles';

test('verified management divisions show one record with true total households and percent, retaining ownership id', async ()=>{
  for (const [id, pair] of Object.entries(aptMixedTenure)) {
    const combined = pair.saleHomes + pair.rentalHomes;
    const sale = {id, homes:pair.saleHomes, saleHistory:'owned'};
    const rental = {id:pair.rentalId, homes:pair.rentalHomes, saleHistory:'none'};
    const raw = [rental,sale];
    assert.deepEqual(mergeAptMixedTenureDirectory(raw),[{...sale,homes:combined}]);
    assert.equal(sale.homes,pair.saleHomes);
    assert.deepEqual(mergeAptMixedTenureDirectory([rental]),[rental]);
    assert.equal(aptOfficialComplexFacts(id).rentalShare,100*pair.rentalHomes/combined);
    assert.equal(await canonicalAptMapId(pair.rentalId),id);
  }
  assert.equal(aptOfficialComplexFacts('A13307204').rentalShare?.toFixed(2),'29.52');
  assert.equal(aptDisplayName({id:'A10045302',name:'신당남산타운(분양)'}),'남산타운');
});

test('never combine independent phases or pure rental developments with no verified owner', async ()=>{
  const independent = ['A14276311','A48003008','A48077007','catalog-9b2bf36db8e440d8e5c7de23','catalog-73d677522b97604ecfefe7f8'];
  const rows = independent.map(id=>({id,homes:1234}));
  assert.deepEqual(mergeAptMixedTenureDirectory(rows),rows);
  for (const id of independent) {
    assert.equal(mixedTenureOwnershipId(id),undefined);
    assert.equal(mixedTenureHouseholds(id),undefined);
  }
});

test('mixed map supplements have one listing and verified MOLIT reports without absorbing separate phases', async ()=>{
  const ids=["A13302001", "A13373301", "A15210107", "A41183811", "A41183807", "A12119007", "A13402305", "A14207202", "A13813006", "A13402002", "A12009304"];
  const rows=aptCatalogMarketDirectory();
  for (const id of ids) {
    const listed=rows.filter(x=>x.id===id);
    assert.equal(listed.length,1,id);
    const [row]=listed;
    const mixed=mixedTenureHouseholds(id)!;
    assert.equal(row.homes,mixed.homes,id);
    assert.equal(row.details?.rentalShare,100*mixed.rentalHomes/mixed.homes,id);
    assert.ok(row.coordinates.every(Number.isFinite),id);
    assert.ok(aptCatalogMarketHistory(id)?.rows.length,id);
  }
  assert.equal(await canonicalAptMapId('catalog-ad121ce86764b8ee88d696ff'),'A13302001');
  assert.equal(await canonicalAptMapId('catalog-6696931c0522b8c1689f8c16'),'A13302001');
  assert.equal(rows.find(x=>x.id==='catalog-f5fe1acece67ceed18e9c35b')?.homes,774);
  for (const separate of ['A10045401','A12179003','A12170602','A15722314','A42575907','A10025428']) {
    assert.equal(mixedTenureOwnershipId(separate),undefined);
  }
});
