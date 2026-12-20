import assert from 'node:assert/strict';
import test from 'node:test';
import { boundaryInView, catalogBoundaries, catalogBoundaryRecordForSelection, catalogBoundaryTileIds } from '../housing/aptCatalogBoundaryTiles';
import naesonOutlines from '../housing/apt-map-outlines/canonical-naeson-dec10.json';
test('catalog outline tiles bound requests and cover a viewport crossing spatial cells', ()=>{
  assert.deepEqual(catalogBoundaryTileIds([37.5,127.02,37.51,127.03]),['375_1270']);
  assert.equal(catalogBoundaryTileIds([37.49,127.09,37.51,127.12]).length,4);
  assert.deepEqual(catalogBoundaryTileIds([37.2,126.7,37.7,127.5]),[]);
  assert.deepEqual(catalogBoundaryTileIds([37.6,127.02,37.5,127.03]),[]);
  assert.ok(boundaryInView([37.499,127.019,37.505,127.025],[37.5,127.02,37.51,127.03]));
  assert.ok(!boundaryInView([37.3,127.019,37.4,127.025],[37.5,127.02,37.51,127.03]));
});

test('released packed tiles decode by exact ranges and count each complex only once', async () => {
  const {readFileSync}=await import('node:fs');
  const {gunzipSync}=await import('node:zlib');
  const root='public/apt-catalog-outlines/20261208/';
  const manifest=JSON.parse(readFileSync(root+'index.json','utf8')) as {
    count:number; tiles: Record<string,[number,number,number]>;
    extra?: Record<string,[number,number,number]>; precision?: Record<string,[number,number,number]>; renumbered?: Record<string,[number,number,number]>; officialCoordinates?: Record<string,[number,number,number]>; correctedParcels?: Record<string,[string,[number,number]|null]>; withdrawn?: string[]; aliases?: Record<string,string>; aliasPoints?: Record<string,[number,number]>;
  };
  const buffers=new Map<number,Buffer>();
  const sizes=new Map<string,string>();
  for(const [pack,begin,length] of [...Object.values(manifest.tiles),...Object.values(manifest.extra ?? {}),...Object.values(manifest.precision ?? {}),...Object.values(manifest.renumbered ?? {}),...Object.values(manifest.officialCoordinates ?? {})]){
    let data=buffers.get(pack);
    if(!data){data=readFileSync(root+pack+'.pack');buffers.set(pack,data);}
    const decoded=JSON.parse(gunzipSync(data.subarray(begin,begin+length)).toString('utf8')) as [string,string][];
    for(const [id,name] of decoded){
      if(manifest.withdrawn?.includes(id))continue;
      if(sizes.has(id))assert.equal(sizes.get(id),name);
      else sizes.set(id,name);
    }
  }
  assert.equal(sizes.size,manifest.count);
  assert.equal(manifest.count,5975);
  assert.equal(Object.values(manifest.correctedParcels ?? {}).filter(row=>row[1]).length,50);
  assert.equal(manifest.correctedParcels?.A10020620?.[0],'경기도 의왕시 내손동 861번지');
  assert.ok(sizes.has('A10020620'));
  assert.ok(sizes.has('A10020154'));
  const aliases = Object.entries(manifest.aliases ?? {});
  assert.equal(aliases.length,153);
  assert.equal(Object.keys(manifest.aliasPoints ?? {}).length,aliases.length);
  assert.deepEqual(manifest.aliasPoints?.A10020247,[37.1735195,127.1390659]);
  assert.deepEqual(manifest.aliasPoints?.A10027488,[37.6083273,126.7329173]);
  const canonicalIds = new Set(aliases.map(([,id]) => id));
  assert.equal(canonicalIds.size, aliases.length);
  for (const [oldId,newId] of aliases) {
    assert.ok(sizes.has(oldId) && !sizes.has(newId));
    assert.match(newId,/^A\d{8}$/);
  }
  assert.equal(manifest.aliases?.['catalog-5882951c5c38ad8227a8333e'],'A43770703');
  assert.ok([...sizes.values()].some(name=>/미성.*2차/.test(name)));
});

test('three government coordinate polygons resolve by canonical map ID with exact source', async () => {
  const fs = await import('node:fs');
  const {canonicalAptMapId,catalogBoundaryRecordForSelection,verifiedAptParcelCorrections} = await import('../housing/aptCatalogBoundaryTiles');
  const {outlineAttribution} = await import('../housing/aptComplexOutline');
  const savedFetch=globalThis.fetch;
  globalThis.fetch=async (url,opts)=>{
    const file=fs.readFileSync('public/apt-catalog-outlines/20261208/'+String(url).split('/').at(-1));
    const range=new Headers(opts?.headers).get('Range');
    if(!range)return new Response(new Uint8Array(file));
    const [start,end]=range.slice(6).split('-').map(Number);
    return new Response(new Uint8Array(file.subarray(start,end+1)),{status:206});
  };
  try {
    const corrections=await verifiedAptParcelCorrections();
    for (const [id,vertices,address] of [
      ['A10020620',22,'내손동 861번지'],
      ['catalog-8e4fd307097098cb581ae774',21,'일원동 742번지'],
      ['catalog-b214e419ab0710a37a94e953',37,'신수동 464번지'],
    ] as const) {
      assert.equal(await canonicalAptMapId(id),id);
      const [legalAddress,point]=corrections[id];
      assert.ok(legalAddress.endsWith(address));
      assert.ok(point);
      const record=await catalogBoundaryRecordForSelection(id,point);
      assert.ok(record);
      assert.deepEqual(record[2],point);
      assert.equal(record[4][0][0].length,vertices+1);
      assert.equal(record[5],'gov24');
      if (id === 'A10020620') {
        const canonical = naesonOutlines[id];
        assert.deepEqual(canonical.outline,record[4]);
        assert.deepEqual(canonical.coordinates,record[2]);
        assert.equal(canonical.outlineSource,record[5]);
      }
      const attribution=outlineAttribution(record[5]);
      assert.match(attribution.href,/^https:\/\/www\.gov\.kr\//);
      assert.match(attribution.label,/정부24 경계점좌표등록부/);
    }
  } finally { globalThis.fetch=savedFetch; }
});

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
    tileLoads++;return new Response(Uint8Array.from(packed));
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
