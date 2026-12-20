import { readFileSync } from 'node:fs';
import { aptCommutePlanner, type AptTransitNetwork } from '../src/housing/aptTransitRouting';
import { aptWorkplaceHubs } from '../src/housing/aptWorkplaceHubs';
import { straightLineKm, type AptCoordinates } from '../src/housing/aptWorkplaceRanking';

type BusFeeder = {
  routeId: string; route: string; direction: 'out'|'in';
  boardStopId: string; alightStopId: string; alightStopName: string;
  railStationIndex: number; railPoint: AptCoordinates;
  transferBasis: 'station-named-stop-to-rail-point-straight-line-model';
  initialWalkMinutes: number; busWaitMinutes: number;
  busRideMinutes: number; transferWalkMinutes: number;
};
type Inputs = {
  railEdition: string;
  status: 'offline-candidates-not-ranking';
  origins: Record<string, { modeledFeederOptions?: BusFeeder[] }>;
};
type Result = {
  basis: 'weekday-08:00-gbis-historical-speed-plus-rail-graph-model';
  minutes: number;
  footMinutes: number; waitingMinutes: number; ridingMinutes: number; railTransferMinutes: number;
  bus: BusFeeder; boardings: { bus: 1; rail: number };
};

export function composeOfflineBusRailCandidates(feed: Inputs, network: AptTransitNetwork) {
  if (feed.status !== 'offline-candidates-not-ranking' || feed.railEdition !== network.updatedOn) {
    throw new Error('GBIS candidate scope or exact rail network date mismatch');
  }
  const planner = aptCommutePlanner(network, aptWorkplaceHubs.map(h => h.coordinates));
  const cached = new Map<number, ReturnType<typeof planner>>();
  const result = Object.create(null) as Record<string, Record<string, Result>>;
  for (const [origin, row] of Object.entries(feed.origins)) {
    const byHub = Object.create(null) as Record<string, Result>;
    for (const bus of row.modeledFeederOptions ?? []) {
      if (!Number.isSafeInteger(bus.railStationIndex) || !network.stations[bus.railStationIndex]
        || !Array.isArray(bus.railPoint) || bus.railPoint.length !== 2 || !bus.railPoint.every(Number.isFinite)
        || straightLineKm(network.stations[bus.railStationIndex], bus.railPoint) > .001
        || bus.transferBasis !== 'station-named-stop-to-rail-point-straight-line-model'
        || ![bus.initialWalkMinutes,bus.busWaitMinutes,bus.busRideMinutes,bus.transferWalkMinutes].every(v=> Number.isFinite(v) && v >= 0)
        || !bus.busWaitMinutes || !bus.busRideMinutes || bus.transferWalkMinutes > (1.25 * .10 * 60 / 4.5 + .001)) continue;
      let paths = cached.get(bus.railStationIndex);
      if (!paths) {
        paths = planner(bus.railPoint, bus.railStationIndex);
        cached.set(bus.railStationIndex, paths);
      }
      for (const [i, rail] of paths.entries()) {
        if (!rail || rail.mode !== 'rail' || !rail.duration || rail.duration.rail <= 0
          || rail.estimate?.networkEdition !== network.updatedOn) continue;
        const footMinutes = bus.initialWalkMinutes + bus.transferWalkMinutes + rail.duration.walking;
        const waitingMinutes = bus.busWaitMinutes + rail.duration.waiting;
        const ridingMinutes = bus.busRideMinutes + rail.duration.rail;
        const railTransferMinutes = rail.duration.transfer;
        const total = footMinutes + waitingMinutes + ridingMinutes + railTransferMinutes;
        const hub = aptWorkplaceHubs[i].hub;
        const minutes = Math.round(total * 100) / 100;
        if (!byHub[hub] || byHub[hub].minutes > minutes) {
          byHub[hub] = { basis:'weekday-08:00-gbis-historical-speed-plus-rail-graph-model',
            minutes, footMinutes, waitingMinutes, ridingMinutes, railTransferMinutes, bus,
            boardings:{bus:1,rail:(rail.railTransfers ?? 0)+1} };
        }
      }
    }
    result[origin] = byHub;
  }
  return result;
}

if (process.argv[1]?.endsWith('compose_apt_bus_rail_candidates.ts')) {
  const [rawBus,rawRail] = process.argv.slice(2);
  if (!rawBus || !rawRail) throw new Error('Expected offline GBIS candidate JSON and exact rail graph JSON paths');
  const feed = JSON.parse(readFileSync(rawBus,'utf8')) as Inputs;
  const rail = JSON.parse(readFileSync(rawRail,'utf8')) as AptTransitNetwork;
  console.log(JSON.stringify({
    status:'offline-model-not-measured-not-ranking',
    railEdition:rail.updatedOn,
    origins:composeOfflineBusRailCandidates(feed,rail),
  }));
}
