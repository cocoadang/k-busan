import assert from 'node:assert/strict';
import test from 'node:test';
import pointInventory from '../../public/apt-catalog-points/20261209.json';
import { aptCatalogMapMarkers, catalogVerifiedPoint, aptVerifiedPointPath } from '../housing/aptCatalogBoundaryTiles';

test('New point-only markers never synthesize an outline or load at broad zoom', async () => {
  const stock=Object.entries(pointInventory.points);
  assert.equal(stock.length,176);
  assert.equal(stock.filter(([,point])=>point[3]===true).length,13);
  assert.equal(new Set(stock.map(([,point])=>point.slice(1,3).join('|'))).size, stock.length);
  const original = globalThis.fetch;
  const paths:string[]=[];
  globalThis.fetch = (async (path: string) => {
    paths.push(path);
    if(path===aptVerifiedPointPath) return Response.json(pointInventory);
    return Response.json({count:0,tiles:{}});
  }) as typeof fetch;
  try {
    assert.deepEqual(await aptCatalogMapMarkers([33,124,39,132]),[]);
    assert.equal(paths.length,0);
    const [id,[name,latValue,lngValue]] = stock.find(([,v])=>v[3]===true)!;
    const [lat,lng]=[Number(latValue),Number(lngValue)];
    const markers=await aptCatalogMapMarkers([lat-.00006,lng-.00006,lat+.00006,lng+.00006]);
    const rows=markers.filter(entry=>entry[0]===id);
    assert.deepEqual(rows,[[id,name,[lat,lng],[lat,lng,lat,lng],[],undefined,true]]);
    assert.deepEqual(await catalogVerifiedPoint(id),[name,lat,lng,true]);
    assert.ok(!(await aptCatalogMapMarkers([lat+.01,lng+.01,lat+.011,lng+.011])).some(entry=>id===entry[0]));
    assert.equal(paths.filter(x=>x===aptVerifiedPointPath).length,1);
  } finally { globalThis.fetch=original; }
});
