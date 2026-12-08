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

test('released packed tiles decode by exact ranges and count each complex only once', async () => {
  const {readFileSync}=await import('node:fs');
  const {gunzipSync}=await import('node:zlib');
  const root='public/apt-catalog-outlines/20261208/';
  const manifest=JSON.parse(readFileSync(root+'index.json','utf8')) as {
    count:number; tiles: Record<string,[number,number,number]>;
    extra?: Record<string,[number,number,number]>; precision?: Record<string,[number,number,number]>; renumbered?: Record<string,[number,number,number]>; correctedParcels?: Record<string,[string,[number,number]|null]>; withdrawn?: string[]; aliases?: Record<string,string>; aliasPoints?: Record<string,[number,number]>;
  };
  const buffers=new Map<number,Buffer>();
  const sizes=new Map<string,string>();
  for(const [pack,begin,length] of [...Object.values(manifest.tiles),...Object.values(manifest.extra ?? {}),...Object.values(manifest.precision ?? {}),...Object.values(manifest.renumbered ?? {})]){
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
  assert.equal(manifest.count,5972);
  assert.equal(Object.values(manifest.correctedParcels ?? {}).filter(row=>row[1]).length,47);
  assert.deepEqual(manifest.correctedParcels?.A10020620,['경기도 의왕시 내손동 861번지',null]);
  assert.ok(!sizes.has('A10020620'));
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
