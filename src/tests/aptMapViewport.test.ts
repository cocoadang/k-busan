import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogBounds, CatalogBoundary } from '../housing/aptCatalogBoundaryTiles';
import { aptLivingLabelGrid, createAptMapViewport } from '../../apps/apt/screens/aptMapViewport';

type Row = { id: string; coords: [number, number] };
const view = {
  bounds: [37,127,37.1,127.1] as CatalogBounds,
  width: 1200, height: 800, zoom: 5, showCatalog: true,
};
const tile = (id: string, rental = false): CatalogBoundary =>
  [id,id,[37.05,127.05],[37.05,127.05,37.05,127.05],[],undefined,rental];

function fixture(rows: Row[] = []) {
  const active = new Set<string>();
  const calls: string[] = [];
  const loads: ((shapes: CatalogBoundary[]) => void)[] = [];
  const viewport = createAptMapViewport(rows, {
    point: row => row.coords,
    mount(row) { calls.push('add '+row.id); active.add(row.id); },
    mountCatalog(shape) { calls.push('tile '+shape[0]); active.add(shape[0]); },
    unmount(id) { calls.push('remove '+id); active.delete(id); },
    refresh() { calls.push('paint'); },
    load() { return new Promise(resolve => loads.push(resolve)); },
  });
  return {...viewport, active, calls, loads};
}

test('both providers can pan and zoom without rebuilding retained markers or loading the same view twice', () => {
  const pins = fixture([
    {id:'near',coords:[37.05,127.05]}, {id:'edge',coords:[37,127]},
    {id:'far',coords:[35,129]}, {id:'invalid',coords:[NaN,127]},
  ]);
  pins.update(view);
  pins.update(view);
  assert.deepEqual([...pins.active],['edge','near']);
  assert.equal(pins.loads.length,1);
  pins.update({...view, bounds:[37.03,127.03,37.09,127.09], zoom:4});
  assert.deepEqual(pins.calls,['add edge','add near','paint','remove edge','paint']);
  pins.dispose();
  assert.equal(pins.active.size,0);
});

test('regional dots group only overlapping cells and keep the chosen pin, close views restore every ID', () => {
  const pins = fixture([
    {id:'a',coords:[37.05,127.05]}, {id:'b',coords:[37.05,127.05]},
    {id:'c',coords:[37.06,127.06]},
  ]);
  pins.update({...view,zoom:7,showCatalog:false,selected:'b'});
  assert.deepEqual([...pins.active],['b','c']);
  assert.equal(pins.loads.length,0);
  pins.update(view);
  assert.deepEqual(pins.active,new Set(['a','b','c']));
});

test('catalog preserves verified point handles, upgrades changed rental data and ignores aliases of offscreen IDs', async () => {
  const pins = fixture([{id:'canonical',coords:[36,128]}]);
  pins.update(view);
  pins.loads[0]([tile('canonical'),tile('extra')]);
  await Promise.resolve();
  pins.update({...view,zoom:4});
  pins.loads[1]([tile('extra')]);
  await Promise.resolve();
  assert.deepEqual([...pins.active],['extra']);
  assert.deepEqual(pins.calls.filter(c=>c!=='paint'),['tile extra']);
  pins.update({...view,zoom:3});
  pins.loads[2]([tile('extra',true)]);
  await Promise.resolve();
  assert.deepEqual(pins.calls.slice(-3),['remove extra','tile extra','paint']);
});

test('late catalog responses cannot overwrite a pan, a zoom-out or a released map', async () => {
  const pins = fixture();
  pins.update(view);
  pins.update({...view,zoom:4});
  pins.loads[1]([tile('latest')]);
  pins.loads[0]([tile('outdated')]);
  await Promise.resolve();
  assert.deepEqual([...pins.active],['latest']);
  pins.update({...view,zoom:3});
  pins.update({...view,zoom:7,showCatalog:false});
  pins.loads[2]([tile('old')]);
  await Promise.resolve();
  assert.equal(pins.active.size,0);
  pins.update(view);
  pins.dispose();
  pins.loads[3]([tile('late')]);
  await Promise.resolve();
  assert.equal(pins.active.size,0);
});

test('tier collision grid exactly matches the previous 62px by 36px overlap rule', () => {
  const grid = aptLivingLabelGrid();
  const earlier = [{x:62,y:36}];
  grid.place(earlier[0],true);
  const points = [{x:124,y:36},{x:62,y:72},{x:123.9,y:71.5},
    ...Array.from({length:2000},(_,i)=>({x:(i*137.1)%1920, y:(i*58.9)%900}))];
  for (const point of points) {
    const free = !earlier.some(p=>Math.abs(p.x-point.x)<62 && Math.abs(p.y-point.y)<36);
    assert.equal(grid.place(point),free);
    if (free) earlier.push(point);
  }
});
