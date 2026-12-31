import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import { aptCatalogMapMarkers, aptVerifiedPointPath, type CatalogBounds, type CatalogBoundary } from '../housing/aptCatalogBoundaryTiles';
import { createAptMapViewport } from '../../apps/apt/screens/aptMapViewport';
import { AptChunkBoundary, reloadAptChunkOnce } from '../../apps/apt/screens/AptChunkBoundary';

const view = { bounds:[37.51,127.01,37.52,127.02] as CatalogBounds, width:1000, height:700, zoom:4, showCatalog:true };
const pin:CatalogBoundary = ['old','old',[37.515,127.015],view.bounds,[]];
function fixture(load: typeof aptCatalogMapMarkers) {
  const active = new Set<string>();
  const viewport = createAptMapViewport([], {
    point:()=>undefined, mount(){}, mountCatalog:row=>active.add(row[0]),
    unmount:id=>active.delete(id), refresh(){}, load,
  });
  return { ...viewport, active };
}

test('a failed point file recovers in place without refetching a successful boundary index', async t => {
  let index = 0, points = 0;
  t.mock.method(globalThis,'fetch',async (url:string) => {
    if (url === aptVerifiedPointPath) return ++points === 1 ? new Response('', {status:503})
      : Response.json({points:{recovered:['단지',37.515,127.015,false]}});
    index++;
    return Response.json({tiles:{}});
  });
  t.mock.timers.enable({apis:['setTimeout']});
  const pins = fixture(aptCatalogMapMarkers);
  pins.update(view);
  await flush();
  assert.equal(points,1);
  assert.equal(pins.active.size,0);
  t.mock.timers.tick(500);
  await flush();
  assert.deepEqual([...pins.active],['recovered']);
  assert.deepEqual([points,index],[2,1]);
  pins.dispose();
});

test('incomplete responses preserve pins, confirmed empty responses remove them, and retries stop', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let calls = 0;
  const pins = fixture(async (_,incomplete) => {
    if (++calls===1) return [pin];
    if (calls===2) incomplete!();
    return [];
  });
  pins.update(view);
  await flush();
  pins.update({...view, zoom:3});
  await flush();
  assert.ok(pins.active.has('old'));
  t.mock.timers.tick(500);
  await flush();
  assert.equal(pins.active.size,0);
  t.mock.timers.tick(5000);
  assert.equal(calls,3);
  pins.dispose();
});

test('catalogue retries are bounded and cancelled on pan or disposal',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let calls=0;
  const pins=fixture(async()=>{ calls++; throw Error('offline'); });
  pins.update(view);
  await flush();
  for (let i=0;i<6;i++) { t.mock.timers.tick(5000); await flush(); }
  assert.equal(calls,4);
  pins.update(view);
  await flush();
  pins.update({...view, showCatalog:false});
  t.mock.timers.tick(5000);
  assert.equal(calls,5);
  pins.update(view);
  await flush();
  pins.dispose();
  t.mock.timers.tick(5000);
  assert.equal(calls,6);
});

test('stale chunks can reload once, never loop when storage is blocked, and ordinary errors propagate',()=>{
  const storage=new Map<string,string>();
  let reloads=0;
  const page={
    navigator:{onLine:true}, location:{reload(){reloads++;}},
    sessionStorage:{getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v)},
  } as unknown as Window;
  for (let i=0;i<3;i++) reloadAptChunkOnce(page);
  assert.equal(reloads,1);
  reloadAptChunkOnce({...page, get sessionStorage(): Storage { throw Error('blocked'); }});
  assert.equal(reloads,1);
  assert.deepEqual(AptChunkBoundary.getDerivedStateFromError(Error('Failed to fetch dynamically imported module')), {failed:true});
  assert.throws(()=>AptChunkBoundary.getDerivedStateFromError(Error('render failed')),/render failed/);
  const source=readFileSync('start.ts','utf8');
  assert.match(source,/express\.static\(distPath[\s\S]*app\.use\('\/assets'[\s\S]*?status\(404\)[\s\S]*app\.get\('\*'/);
});
