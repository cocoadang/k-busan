import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLeafletMascotProjection } from '../../apps/apt/screens/aptLeafletMascotProjection';

test('queued Leaflet mascot projection survives map removal and retains its original viewport', () => {
  let pane: { x: number; y: number } | undefined = { x: 40, y: -20 };
  let zoom: number | undefined = 10;
  const origin = { x: 400, y: 200 };
  const map = {
    getZoom() { assert.notEqual(zoom, undefined); return zoom!; },
    getPixelOrigin() { assert.ok(pane); return origin; },
    containerPointToLayerPoint() { return { x: -pane!.x, y: -pane!.y }; },
    project([lat, lng]: [number, number], z: number) { return { x: lng * z, y: lat * z }; },
    unproject([x, y]: [number, number], z: number) { return { lat: y / z, lng: x / z }; },
  };
  const projection = aptLeafletMascotProjection(map);
  assert.deepEqual(projection.project([37, 127]), { x: 910, y: 150 });
  assert.deepEqual(projection.project([37.04, 127.06]), { x: 911, y: 150 });
  pane = undefined;
  zoom = undefined;
  origin.x = 1000;
  assert.deepEqual(projection.project([37, 127]), { x: 910, y: 150 });
  assert.deepEqual(projection.unproject({ x: 910, y: 150 }), [37, 127]);
});
