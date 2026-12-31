import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { catalogBoundaries, type CatalogBoundaryIndex } from '../housing/aptCatalogBoundaryTiles';

// Keep this mock index isolated from tests that use the released, memoized index.
test('ranges recover from invalid responses, reuse full packs and bound speculative bytes',async t=>{
  type Tile=CatalogBoundaryIndex['tiles'][string];
  const packs=new Map<number,Buffer>();
  const requests=new Map<number,string[]>();
  const add=(pack:number,lat:number,name:string,gap=0,lng=127.03):Tile=>{
    const file=packs.get(pack) ?? Buffer.alloc(0);
    const data=gzipSync(JSON.stringify([['example',name,[lat,lng],[lat,lng,lat,lng],[]]]));
    packs.set(pack,Buffer.concat([file,Buffer.alloc(gap),data]));
    return [pack,file.length+gap,data.length];
  };
  const first=add(1,37.53,'base',7);
  const corrected=add(1,37.53,'corrected');
  const neighbor=add(1,37.53,'neighbor',0,127.13);
  const smallA=add(2,37.63,'a'),smallB=add(2,37.63,'b',3000),smallC=add(2,37.63,'c',3000);
  const largeA=add(3,37.73,'first'),largeB=add(3,37.73,'second'),largeC=add(3,37.73,'third',1);
  const last=add(3,37.73,'outside',50000,127.13);
  const broken=add(4,37.83,'bad');
  const index:CatalogBoundaryIndex={
    count:1,
    tiles:{'375_1270':first,'375_1271':neighbor,'376_1270':smallA,'377_1270':largeA,'377_1271':last,'378_1270':broken},
    extra:{'375_1270':corrected,'376_1270':smallB,'377_1270':largeB},
    precision:{'375_1270':first,'376_1270':smallC,'377_1270':largeC},
    officialCoordinates:{'375_1270':corrected},
  };
  t.mock.method(globalThis,'fetch',async (url:string,opts:RequestInit)=>{
    if(url.endsWith('index.json')) return Response.json(index);
    const pack=Number(url.match(/(\d+)\.pack$/)![1]);
    const file=packs.get(pack)!;
    const range=new Headers(opts.headers).get('Range')!;
    const history=requests.get(pack) ?? [];
    history.push(range);
    requests.set(pack,history);
    const [start,end]=range.slice(6).split('-').map(Number);
    const data=new Uint8Array(file.subarray(start,end+1));
    if(pack===1) {
      switch(history.length) {
        case 1: return new Response(null,{status:503});
        case 2: return new Response(data.slice(1),{status:206});
        case 3: return new Response(data,{status:206,headers:{'Content-Range':`bytes ${start+1}-${end+1}/${file.length}`}});
        case 4: return new Response(new Uint8Array(file.subarray(0,end+1)));
        default: return new Response(new Uint8Array(file));
      }
    }
    if(pack===4 && history.length===1) return new Response(new Uint8Array(file.length));
    return new Response(data,{status:206});
  });
  const query=(lat:number,lng=127.03)=>catalogBoundaries([lat,lng,lat+.001,lng+.001]);
  await assert.rejects(query(37.53),/APT_CATALOG_OUTLINE_TILE_UNAVAILABLE/);
  for(let i=0;i<3;i++) await assert.rejects(query(37.53),/APT_OUTLINE_TILE_PARTIAL/);
  assert.equal((await query(37.53))[0][1],'corrected');
  assert.equal((await query(37.53,127.13))[0][1],'neighbor');
  assert.deepEqual(requests.get(1),Array(5).fill(`bytes=${first[1]}-${corrected[1]+corrected[2]-1}`));
  const span=(from:Tile,to=from)=>`bytes=${from[1]}-${to[1]+to[2]-1}`;
  assert.equal((await query(37.63))[0][1],'c');
  assert.deepEqual(requests.get(2),[span(smallA,smallB),span(smallC)]);
  assert.equal((await query(37.73))[0][1],'third');
  assert.deepEqual(requests.get(3),[span(largeA,largeB),span(largeC)]);
  await assert.rejects(query(37.83));
  assert.equal((await query(37.83))[0][1],'bad');
  assert.deepEqual(requests.get(4),[span(broken),span(broken)]);
});
