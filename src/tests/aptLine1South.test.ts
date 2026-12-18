import assert from 'node:assert/strict';
import test from 'node:test';
import { addAptLine1South } from '../housing/aptLine1South';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';
import { verifiedAptCommuteScore } from '../housing/aptWorkplaceRanking';

const base = (): AptTransitNetwork => ({
  updatedOn: '2026-11-29', lines: ['1'],
  stations: [[37.206827, 127.033123], [37.244152, 127.013712]],
  edges: [[0, 1, 0], [1, 0, 0]],
});
test('restores eight operating stops and both directions with no fabricated ride seconds', () => {
  const n = addAptLine1South(base());
  assert.deepEqual(n.line1South?.stationCodes, ['1717','1718','1719','1720','1721','1722','1723','1724']);
  assert.equal(n.stations.length, 10);
  assert.equal(n.edges.length, 18);
  let previous = 0;
  for (let next = 2; next < n.stations.length; next++) {
    assert.ok(n.edges.some(edge => edge.join(',') === [next, previous, 0].join(',')));
    assert.ok(n.edges.some(edge => edge.join(',') === [previous, next, 0].join(',')));
    previous = next;
  }
  const [outbound] = aptCommutePlanner(n, [n.stations[1]])(n.stations[9]);
  const [reverse] = aptCommutePlanner(n, [n.stations[9]])(n.stations[1]);
  assert.equal(outbound?.mode, 'rail');
  assert.equal(reverse?.mode, 'rail');
  assert.equal(verifiedAptCommuteScore(outbound), null);
  assert.equal(verifiedAptCommuteScore(reverse), null);
});
test('fails closed at a changed anchor, snapshot, existing extension or nearby duplicate station', () => {
  const shifted = base(); shifted.stations[0] = [37.2068, 127.033123];
  const updated = { ...base(), updatedOn: '2026-12-18' };
  const expanded = base(); expanded.edges.push([0, 0, 0]);
  const duplicate = base(); duplicate.stations.push([37.1873, 127.0433]);
  for (const n of [shifted, updated, expanded, duplicate]) assert.equal(addAptLine1South(n), n);
});

test('preserves existing operator timings and metadata and is idempotent', () => {
  const input = base();
  input.stations.push([37.497925, 127.027602], [37.484846, 127.034153]);
  input.edges.push([2, 3, 0, 138, 1]);
  input.gtxA = { method: 'official-scheduled-travel', timetableSnapshot: '2026-11-06' };
  input.shinbundang = { operator: 'Shinbundang', sourceUrl: 'https://www.shinbundang.co.kr/', observedOn: '2026-12-17',
    appliesToGraph: input.updatedOn, method: 'adjacent-ride-and-dwell', intermediateDwellSeconds: 30,
    stationCodes: ['D07', 'D08'], directionalSegments: 1 };
  const next = addAptLine1South(input);
  assert.equal(next.gtxA, input.gtxA);
  assert.equal(next.shinbundang, input.shinbundang);
  assert.deepEqual(next.edges.slice(0, input.edges.length), input.edges);
  assert.equal(addAptLine1South(next), next);
});
