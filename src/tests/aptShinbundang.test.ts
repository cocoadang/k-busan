import assert from 'node:assert/strict';
import test from 'node:test';
import { addAptShinbundangRideTimes } from '../housing/aptShinbundang';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';
import { verifiedAptCommuteScore } from '../housing/aptWorkplaceRanking';

const testGraph = (): AptTransitNetwork => ({
  updatedOn: '2026-11-29',
  lines: ['신분당', '2'],
  // Deliberately non-contiguous graph indices; #1 is the nearby Line 2 platform.
  stations: [[37.497118,127.027964],[37.497925,127.027602],[37.483787,127.034663],
    [37.470136,127.038316],[37.448366,127.054542],[37.394359,127.111155]],
  edges: [[0,2,0],[2,0,0],[2,3,0],[3,2,0],[3,4,0],[4,3,0],[4,5,0],[5,4,0],[0,1,1],[1,0,1]],
});

test('binds the eight directional operator times without changing transfers, platforms or topology', () => {
  const input = testGraph();
  const output = addAptShinbundangRideTimes(input);
  assert.deepEqual(output.edges.slice(0, 8).map(edge => edge[3]), [108,101,108,104,156,155,377,376]);
  assert.deepEqual(output.edges.slice(8), input.edges.slice(8));
  assert.ok(input.edges.every(edge => edge[3] === undefined));
  assert.deepEqual(output.shinbundang?.stationCodes, ['SB004','SB005','SB006','SB007','SB008']);
  assert.equal(output.shinbundang?.method, 'adjacent-ride-and-dwell');
  assert.strictEqual(addAptShinbundangRideTimes(output), output);
});

test('fails closed on perturbed, duplicate, partial, already-timed or unaudited graph inputs', () => {
  const moved = testGraph(); moved.stations[0] = [37.497119,127.027964];
  const duplicatePlatform = testGraph(); duplicatePlatform.stations.push(duplicatePlatform.stations[0]);
  const missing = testGraph(); missing.edges.shift();
  const duplicatedEdge = testGraph(); duplicatedEdge.edges.push(duplicatedEdge.edges[0]);
  const timed = testGraph(); timed.edges[0][3] = 100;
  const updated = { ...testGraph(), updatedOn: '2026-12-18' };
  for (const input of [moved, duplicatePlatform, missing, duplicatedEdge, timed, updated]) {
    assert.strictEqual(addAptShinbundangRideTimes(input), input);
    assert.equal(input.shinbundang, undefined);
  }
});

test('improves the ride input without upgrading the whole trip or replacing modeled wait', () => {
  const input = testGraph();
  const network = addAptShinbundangRideTimes(input);
  const [trip] = aptCommutePlanner(network, [network.stations[5]])(network.stations[0]);
  assert.ok(trip?.duration);
  assert.ok(Math.abs(trip.duration.rail * 60 - 839) < 1e-7);
  assert.equal(trip.duration.waiting, 3.5);
  assert.equal(trip.source, undefined);
  assert.equal(trip.boardings, undefined);
  assert.equal(verifiedAptCommuteScore(trip), null);
});

test('matches all 20 directed through-times in the operator matrix without endpoint dwell', () => {
  const net = addAptShinbundangRideTimes(testGraph());
  // Stretch geographic spacing only after binding to force an exact station
  // entrance/exit in this regression rather than the estimated nearby walks.
  net.stations = net.stations.map(([lat, lon]) => [37 + (lat - 37) * 3, 127 + (lon - 127) * 3]);
  const indices = [0, 2, 3, 4, 5];
  const exact = [[0,108,246,432,839],[101,0,108,294,701],[235,104,0,156,563],
    [420,289,155,0,377],[826,695,561,376,0]];
  const plan = aptCommutePlanner(net, indices.map(i => net.stations[i]));
  indices.forEach((station, from) => {
    const trips = plan(net.stations[station]);
    trips.forEach((trip, to) => {
      if (from === to) return;
      assert.equal(Math.round((trip?.duration?.rail ?? -1) * 60), exact[from][to], `${from} -> ${to}`);
    });
  });
});
