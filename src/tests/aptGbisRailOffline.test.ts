import assert from 'node:assert/strict';
import test from 'node:test';
import { composeOfflineBusRailCandidates } from '../../ops/compose_apt_bus_rail_candidates';
import { aptCommutePlanner, type AptTransitNetwork } from '../housing/aptTransitRouting';

const station = [37.48,127.02] as [number,number];
const office = [37.497925,127.027602] as [number,number];
const graph: AptTransitNetwork = {updatedOn:'2026-11-29', stations:[station,office], lines:['test'],
  edges:[[0,1,0,600],[1,0,0,601]]};
const feeder = {routeId:'bus-test',route:'10',direction:'out' as const,boardStopId:'b',alightStopId:'a',
  alightStopName:'예시역',railStationIndex:0,railPoint:station,
  transferBasis:'station-named-stop-to-rail-point-straight-line-model' as const,
  initialWalkMinutes:3,busWaitMinutes:4,busRideMinutes:5,transferWalkMinutes:1};
const feed = {status:'offline-candidates-not-ranking' as const,railEdition:graph.updatedOn,
  origins:{A:{modeledFeederOptions:[feeder]}}};

test('offline graph forces the precise rail start without inventing another walk', () => {
  const plan = aptCommutePlanner(graph,[office]);
  assert.equal(plan(station,0)[0]?.mode,'rail');
  assert.equal(plan(station,1)[0],null);
  assert.equal(plan(station,3)[0],null);
});

test('incompatible source date, changed exact node and long modeled transfer fail closed', () => {
  assert.throws(()=>composeOfflineBusRailCandidates({...feed,railEdition:'2026-01-01'},graph));
  const bad = [{...feeder,railStationIndex:1},{...feeder,transferWalkMinutes:99}];
  assert.deepEqual(Object.keys(composeOfflineBusRailCandidates({...feed,origins:{A:{modeledFeederOptions:bad}}},graph).A),[]);
});

test('one bus boarding plus the existing directed rail itinerary with separate leg durations', () => {
  const trip = composeOfflineBusRailCandidates(feed,graph).A['강남'];
  assert.ok(trip);
  assert.deepEqual(trip.boardings,{bus:1,rail:1});
  assert.equal(trip.minutes,26.5);
  assert.equal(trip.footMinutes,4);
  assert.equal(trip.waitingMinutes,7.5);
  assert.equal(trip.ridingMinutes,15);
  assert.equal(trip.railTransferMinutes,0);
  assert.match(trip.bus.transferBasis,/model/);
});
