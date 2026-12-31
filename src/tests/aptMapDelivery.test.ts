import assert from 'node:assert/strict';
import test from 'node:test';
import { indexMapRows } from '../housing/aptMapDelivery';
import { aptMapLabelPoint } from '../housing/aptMapDisplay';
import { loadMapDetail, loadMapPins, startMapRequests } from '../../apps/apt/screens/aptMapRequests';

test('map pins carry only the original point, interior label and rental flag, with full lookup even for tiles', () => {
  const base = {
    id: 'main', name: '본단지', coordinates: [37, 127] as [number, number],
    grades: [1,2,3,4,5,6], address: 'street',
    outlineSource: 'vworld' as const,
    outline: [[[[37,127],[37.01,127],[37.01,127.01],[37,127.01],[37,127]]]] as [number,number][][][],
    details: { rentalShare: 100, extra: 8 },
  };
  const tile = { ...base, id: 'tile', catalogTile: true };
  const keep = { ...base, id: 'keep', keepMapPoint: true as const, details: { rentalShare: 10 } };
  const index = indexMapRows([base,tile,keep]);
  const labelPoint = aptMapLabelPoint(base);
  assert.ok(labelPoint);
  assert.deepEqual(index.pins(), [
    { id: 'main', name: base.name, coordinates: base.coordinates, labelPoint, details: {rentalShare:100} },
    { id: 'keep', name: base.name, coordinates: base.coordinates },
  ]);
  assert.equal(index.pins(), index.pins());
  for (const item of [base,tile,keep]) assert.equal(index.detail(item.id),item);
  for (const missing of [undefined, 'unknown', '__proto__', ['main']]) assert.equal(index.detail(missing),null);
});

test('map bootstrap shares pending downloads, isolates mismatched responses and permits retry', async t => {
  const calls: string[] = [];
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async path => {
    const url = String(path);
    calls.push(url);
    if (url.includes('view=pins')) return Response.json({directory:[]});
    if (url.endsWith('error')) return new Response(null, {status:503});
    return Response.json({complex: {id:'A&1'}});
  };
  startMapRequests('A&1');
  const [, , detail] = await Promise.all([loadMapPins(true),loadMapPins(false),loadMapDetail('A&1')]);
  assert.equal(detail.complex?.id,'A&1');
  assert.equal(calls.length,3);
  assert.equal(calls.filter(x=>x.endsWith('?view=pins')).length,2);
  assert.ok(calls.includes('/api/apt/catalog-market-directory?view=detail&id=A%261'));
  await assert.rejects(loadMapDetail('B'),/APT_MAP_INVALID/);
  await assert.rejects(loadMapDetail('error'),/APT_MAP_UNAVAILABLE/);
  await assert.rejects(loadMapDetail('error'),/APT_MAP_UNAVAILABLE/);
  assert.equal(calls.length,6);
});
