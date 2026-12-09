import assert from 'node:assert/strict';
import test from 'node:test';
import { aptMixedTenure, mergeAptMixedTenureDirectory, mixedTenureHouseholds, mixedTenureOwnershipId } from '../housing/aptMixedTenure';
import { aptOfficialComplexFacts } from '../housing/aptOfficialComplexFacts';
import { aptDisplayName } from '../housing/aptComplexNames';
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
