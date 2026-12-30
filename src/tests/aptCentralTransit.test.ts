import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCentralCommutePlanner, planCentralCommute } from '../housing/aptCentralTransit';
import network from '../housing/aptCentralTransit.json';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';
import { findAptMatches } from '../housing/aptSearchMatches';
import { type AptCoordinates, rankingAptCommuteScore, verifiedAptCommuteScore } from '../housing/aptWorkplaceRanking';

const point = (code: string) => network.points[network.codes.indexOf(code)] as AptCoordinates;

test('Daejeon 1 uses the 22 operating stations and weekday directional timetable in both directions', () => {
  assert.equal(network.rail.length, 2);
  for (const dir of network.rail) {
    assert.equal(dir.stops.length, 22);
    assert.equal(new Set(dir.stops).size, 22);
    assert.equal(dir.minutes.length, 21);
    assert.equal(dir.minutes.reduce((a, b) => a + b, 0), 40);
  }
  for (const [a, b] of [['1101', '1122'], ['1122', '1101']]) {
    const t = planCentralCommute(point(a), point(b))!;
    assert.equal(t.mode, 'rail');
    assert.equal(t.duration?.rail, 40);
    assert.equal(t.duration?.waiting, 2.75);
    assert.ok(Math.abs(t.km - 20.5) < 0.01);
    assert.equal(t.transfers, 0);
    assert.deepEqual(t.boardings, { rail: 1, bus: 0 });
  }
});

test('BRT uses actual directional patterns and never connects buses by similar stop names', () => {
  assert.deepEqual([...new Set(network.bus.map(r => r.name))].sort(), ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B7']);
  assert.equal(new Set(network.codes).size, network.points.length);
  for (const r of network.bus) {
    assert.equal(r.meters.length, r.stops.length - 1);
    assert.ok(r.meters.every(x => x > 0 && x < 14000));
    assert.ok(r.stops.every(i => !!network.points[i]));
    assert.ok(r.wait > 0);
  }
  const lanes = network.bus.filter(r => r.name === 'B2').map(r => r.stops.map(i => network.codes[i]));
  assert.ok(lanes.some(p => p.includes('47280') && p[p.indexOf('47280') + 1] === '51012'));
  assert.ok(lanes.some(p => p.includes('51011') && p[p.indexOf('51011') + 1] === '47270'));
  assert.ok(lanes.every(p => !p.includes('47280') || !p.includes('47270')));
  for (const [a, b] of [['47280', '52029'], ['52030', '47270']]) {
    const t = planCentralCommute(point(a), point(b))!;
    assert.equal(t.mode, 'bus');
    assert.equal(t.transfers, 0);
    assert.deepEqual(t.boardings, { rail: 0, bus: 1 });
    assert.ok(t.duration!.waiting > 0 && t.duration!.walking === 0);
  }
});

test('Banseok transfers include interchange and waiting time and remain labelled as estimates', () => {
  assert.deepEqual(network.interchanges.map(pair => pair.map(i => network.codes[i])),
    [['1122', '47280'], ['1122', '47270'], ['1104', '14730'], ['1104', '12370']]);
  for (const [a, b] of [['1112', '52029'], ['52030', '1112']]) {
    const t = planCentralCommute(point(a), point(b))!;
    assert.equal(t.mode, 'mixed');
    assert.equal(t.transfers, 1);
    assert.deepEqual(t.boardings, { rail: 1, bus: 1 });
    assert.equal(t.estimate?.method, 'central-transit-v1');
    assert.equal(verifiedAptCommuteScore(t), null);
    assert.ok(t.duration!.transfer > 4 && t.duration!.waiting > 2.75);
    assert.ok(Math.abs(Object.values(t.duration!).reduce((s, v) => s + v, 0) - t.minutes) < 1e-6);
  }
});

test('two-office planning preserves order, near walking wins, and remote offices remain unresolved', () => {
  const seoul: AptCoordinates = [37.497925, 127.027602];
  const route = aptCentralCommutePlanner([seoul, point('1112')]);
  assert.deepEqual(route(seoul), [null, null]);
  assert.deepEqual(route([36.63, 127.3]), [null, null]);
  assert.deepEqual(route(point('1101')), [null, planCentralCommute(point('1101'), point('1112'))]);
  assert.equal(route([36.357, 127.381])[1]?.mode, 'walk');
  assert.equal(planCentralCommute([NaN,127.1],point('1112')), null);
});

const metro: AptTransitNetwork = {
  stations: [[37.501, 127.04], [37.567, 127.06]], lines: ['metro'], edges: [[0, 1, 0]], updatedOn: '2026-12-23',
};

test('a mixed-office search keeps separate networks and the original metropolitan estimate', () => {
  const [a,b] = metro.stations;
  const plan = aptCommutePlanner(metro, [b, point('52029')]);
  const [north] = aptCommutePlanner(metro, [b])(a);
  assert.equal(north?.estimate?.method, 'rail-graph-v1');
  assert.ok(rankingAptCommuteScore(north));
  assert.deepEqual(plan(a), [north, null]);
  const [local] = aptCommutePlanner(metro, [point('52029')])(point('1112'));
  assert.equal(local?.estimate?.method, 'central-transit-v1');
  assert.deepEqual(plan(point('1112')), [null, local]);
  assert.equal(rankingAptCommuteScore(local)?.railPenalty, 10);
  assert.equal(rankingAptCommuteScore(local)?.busPenalty, 20);
});

test('time, mode, boardings and transfers must agree before a central estimate is ranked', () => {
  const t = planCentralCommute(point('1112'), point('52029'))!;
  assert.ok(rankingAptCommuteScore(t));
  assert.equal(rankingAptCommuteScore({ ...t, minutes: t.minutes + 2 }), null);
  assert.equal(rankingAptCommuteScore({ ...t, mode: 'rail' }), null);
  assert.equal(rankingAptCommuteScore({ ...t, boardings: undefined }), null);
  assert.equal(rankingAptCommuteScore({ ...t, transfers: 0 }), null);
  assert.equal(rankingAptCommuteScore({ ...t, transfers: undefined }), null);
  assert.equal(rankingAptCommuteScore({ ...t, centerFallback: true }), null);
  assert.equal(rankingAptCommuteScore({ ...t, estimate: { method: 'rail-graph-v1', networkEdition: network.asOf } }), null);
  const walk = planCentralCommute([36.357,127.381], point('1112'))!;
  assert.ok(rankingAptCommuteScore(walk));
  assert.equal(rankingAptCommuteScore({ ...walk, boardings: { rail: 1, bus: 0 } }), null);
});

test('search uses a ranked Sejong estimate only in the absence of an eligible measured route', () => {
  const workplace = { label: '정부세종청사 남측', address: '', coordinates: point('52029') };
  const query = { minimum: 0, maximum: 100_000, workplaces: [{ number: 1, place: workplace }] };
  const feed = {
    directory: [{ id: 'local', name: '대전', coordinates: point('1112'), grades: [] }],
    prices: { local: [['2026-12-01', 59.97, 66_000, 4] as [string,number,number,number]] },
  };
  const [estimate] = findAptMatches(query, feed, metro);
  assert.equal(estimate.commutes[0]?.estimate?.method, 'central-transit-v1');
  assert.ok(estimate.points.commute! > 0);
  const trip = { minutes: 52, mode: 'mixed', km: 25, boardings: { rail: 1, bus: 1 }, transfers: 1, source: 'kakao' } as const;
  const [measured] = findAptMatches(query, feed, metro, new Map([['local', [trip]]]));
  assert.equal(measured.commutes[0], trip);
});
