import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';
import { addAptGtxA } from '../housing/aptGtxA';

const network: AptTransitNetwork = {
  updatedOn: '2026-11-29',
  lines: ['1', '2'],
  stations: [[37.5, 126.9], [37.5, 126.96], [37.501, 126.96], [37.5, 127.02]],
  edges: [[0, 1, 0], [1, 2, 1], [2, 3, 0]],
};

test('finds a directed rail trip through a transfer, including first and last mile', () => {
  const plan = aptCommutePlanner(network, [[37.502, 127.02], [37.8, 127.2]]);
  const [trip, missing] = plan([37.502, 126.9]);
  assert.equal(trip?.mode, 'rail');
  assert.ok(trip!.km > 12);
  assert.ok(trip!.minutes > 25);
  assert.equal(missing, null);
  assert.deepEqual(aptCommutePlanner(network, [[37.502, 126.9]])([37.502, 127.02]), [null]);
});

test('supports short walking trips without a rail connection', () => {
  assert.equal(aptCommutePlanner(network, [[37.502, 126.9]])([37.503, 126.9])[0]?.mode, 'walk');
});

test('GTX-A uses nominal station running times in both directions and only on the opened sections', () => {
  const base: AptTransitNetwork = { stations: [], edges: [], lines: [], updatedOn: '2026-11-29' };
  const graph = addAptGtxA(base);
  const [unjeong, kintex, , , seoul, suseo, , , dongtan] = graph.stations;
  assert.equal(graph.stations.length, 9);
  assert.equal(graph.edges.length, 14);
  assert.equal(graph.gtxA?.timetableSnapshot, '2026-12-03');
  assert.strictEqual(addAptGtxA(graph), graph);
  for (const [from, to, minutes] of [
    [unjeong, seoul, 19.75], [seoul, kintex, 15.75], [suseo, dongtan, 21], [dongtan, suseo, 21],
  ] as const) {
    const [trip] = aptCommutePlanner(graph, [to])(from);
    assert.equal(trip?.duration?.rail, minutes);
    assert.equal(trip?.railTransfers, 0);
  }
  assert.deepEqual(aptCommutePlanner(graph, [suseo])(seoul), [null]);
});

test('GTX-A transfers match reviewed identities only (including ambiguity guard)', () => {
  const base: AptTransitNetwork = { updatedOn: '2026-11-29', lines: ['경강'],
    stations: [[37.394705, 127.11965], [37.394728, 127.111567], [37.486944, 127.101945]],
    edges: [[0, 1, 0], [1, 0, 0]] };
  const graph = addAptGtxA(base);
  const gtxSeongnam = base.stations.length + 6;
  assert.deepEqual(graph.edges.filter(edge => edge[2] === 1), [[gtxSeongnam, 0, 1], [0, gtxSeongnam, 1]]);
  const ambiguous = addAptGtxA({ ...base, stations: [...base.stations, base.stations[0]] });
  assert.equal(ambiguous.edges.filter(edge => edge[2] === 1).length, 0);
});
