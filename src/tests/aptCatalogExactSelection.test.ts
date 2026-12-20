import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogBoundaries, catalogBoundaryRecordForSelection } from '../housing/aptCatalogBoundaryTiles';
// Separate process from released-fixture tests: the loader memoizes its index and packed bytes.

test('exact selected tile beats viewport limit and uses canonical corrected parcel point', async t => {
  const {gzipSync}=await import('node:zlib');
  const old='catalog-aaaaaaaaaaaaaaaaaaaaaaaa', target='A99999999', withdrawn='A99999998';
  const point=[37.532,127.032], bounds=[37.531,127.031,37.533,127.033];
  const outline=[[[[37.531,127.031],[37.533,127.031],[37.533,127.033],[37.531,127.031]]]];
  const row=(id:string)=>[id,'audit',point,bounds,outline,'vworld'];
  const packed=gzipSync(JSON.stringify([...Array.from({length:241},(_,i)=>row('A'+String(i).padStart(8,'0'))),row(old),row(withdrawn)]));
  let tileLoads=0;
  t.mock.method(globalThis,'fetch',async (path:string)=>{
    if(path.endsWith('index.json')) return Response.json({count:243,tiles:{'375_1270':[1,0,packed.length]},
      aliases:{[old]:target},correctedParcels:{[target]:['new parcel',point],A99999997:['unknown',null]},withdrawn:[withdrawn]});
    tileLoads++;
    return new Response(Uint8Array.from(packed),{status:206,
      headers:{'Content-Range':`bytes 0-${packed.length-1}/${packed.length}`}});
  });
  const rows=await catalogBoundaries([37.53,127.03,37.54,127.04]);
  assert.equal(rows.length,240);
  assert.equal(rows.some(row=>row[0]===target),false);
  assert.equal((await catalogBoundaryRecordForSelection(old,[36.1,128.1]))?.[0],target);
  assert.deepEqual((await catalogBoundaryRecordForSelection(target,[36.1,128.1]))?.[4],outline);
  assert.equal(await catalogBoundaryRecordForSelection(withdrawn,[37.532,127.032]),undefined);
  assert.equal(await catalogBoundaryRecordForSelection('A99999997',[37.532,127.032]),undefined);
  assert.equal(tileLoads,1);
});
