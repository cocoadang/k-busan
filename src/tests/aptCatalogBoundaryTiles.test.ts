import assert from 'node:assert/strict';
import test from 'node:test';
import { boundaryInView, catalogBoundaryTileIds } from '../housing/aptCatalogBoundaryTiles';
test('catalog outline tiles bound requests and cover a viewport crossing spatial cells', ()=>{
  assert.deepEqual(catalogBoundaryTileIds([37.5,127.02,37.51,127.03]),['375_1270']);
  assert.equal(catalogBoundaryTileIds([37.49,127.09,37.51,127.12]).length,4);
  assert.deepEqual(catalogBoundaryTileIds([37.2,126.7,37.7,127.5]),[]);
  assert.deepEqual(catalogBoundaryTileIds([37.6,127.02,37.5,127.03]),[]);
  assert.ok(boundaryInView([37.499,127.019,37.505,127.025],[37.5,127.02,37.51,127.03]));
  assert.ok(!boundaryInView([37.3,127.019,37.4,127.025],[37.5,127.02,37.51,127.03]));
});
