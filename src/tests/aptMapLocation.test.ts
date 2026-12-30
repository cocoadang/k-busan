import assert from 'node:assert/strict';
import test from 'node:test';
import { requestMapLocation } from '../../apps/apt/screens/AptMapLocation';

function fixture() {
  const controller = new AbortController();
  const results: Parameters<Parameters<typeof requestMapLocation>[2]>[0][] = [];
  let found: PositionCallback;
  let failed: PositionErrorCallback;
  let options: PositionOptions;
  let calls = 0;
  const start = () => requestMapLocation({
    geolocation: {
      getCurrentPosition(success, error, config) {
        calls++;
        found = success;
        failed = error!;
        options = config!;
      },
    },
  }, controller.signal, result => results.push(result));
  return {
    controller, results, start,
    get calls() { return calls; },
    get options() { return options; },
    resolve(latitude: number, longitude: number, accuracy = 18) {
      found({ coords: { latitude, longitude, accuracy } } as GeolocationPosition);
    },
    reject(code: number) { failed({ code } as GeolocationPositionError); },
  };
}

test('request one fresh high-accuracy position in map coordinate order', () => {
  const geo = fixture();
  assert.equal(geo.calls, 0);
  geo.start();
  assert.equal(geo.calls, 1);
  assert.equal(geo.options.enableHighAccuracy, true);
  assert.equal(geo.options.maximumAge, 0);
  assert.ok(geo.options.timeout! > 0 && geo.options.timeout! <= 20_000);
  geo.resolve(37.51, 127.01);
  assert.deepEqual(geo.results[0].point, [37.51, 127.01]);
  assert.match(geo.results[0].message, /18m/);
  geo.start();
  geo.resolve(37.4, 127.2, 1200);
  assert.deepEqual(geo.results[1].point, [37.4, 127.2]);
  assert.match(geo.results[1].message, /1\.2km/);
});

test('a stale fix or error cannot override a newer apartment selection', () => {
  const geo = fixture();
  geo.start();
  geo.controller.abort();
  geo.resolve(37.51, 127.01);
  geo.reject(1);
  geo.start();
  assert.equal(geo.calls, 1);
  assert.deepEqual(geo.results, []);
});

test('permissions, absent provider and timeout produce guidance without a map target', () => {
  const geo = fixture();
  for (const [code, expected] of [[1, /허용/], [2, /위치 설정/], [3, /시간이 초과/]] as const) {
    geo.start();
    geo.reject(code);
    assert.match(geo.results.at(-1)!.message, expected);
  }
  const report = (result: typeof geo.results[number]) => geo.results.push(result);
  requestMapLocation({}, geo.controller.signal, report);
  assert.match(geo.results.at(-1)!.message, /브라우저/);
  requestMapLocation({ get geolocation(): never { throw new DOMException('', 'SecurityError'); } }, geo.controller.signal, report);
  assert.match(geo.results.at(-1)!.message, /허용/);
  assert.ok(geo.results.every(result => !result.point));
});

test('invalid coordinates never reach either map provider', () => {
  const geo = fixture();
  for (const [lat, lng] of [[NaN, 127], [37, Infinity], [91, 0], [0, -181]]) {
    geo.start();
    geo.resolve(lat, lng);
  }
  assert.equal(geo.results.length, 4);
  assert.ok(geo.results.every(result => !result.point));
});
