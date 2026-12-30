import { aptCentralCommutePlanner, isCentralTransitPoint } from './aptCentralTransit';
import { compareAptCommutes, straightLineKm, type AptCoordinates, type AptTransitBoardings, type AptCommuteModel } from './aptWorkplaceRanking';

export type AptTransitNetwork = {
  updatedOn: string;
  stations: AptCoordinates[];
  edges: [from: number, to: number, transfer: 0 | 1, scheduledRideSeconds?: number, shinbundangDirection?: 1 | 2][];
  gtxA?: { method: string; timetableSnapshot: string };
  shinbundang?: {
    operator: string;
    sourceUrl: string;
    observedOn: string;
    appliesToGraph: string;
    method: 'adjacent-ride-and-dwell';
    intermediateDwellSeconds: 30;
    stationCodes: string[];
    directionalSegments: number;
  };
  line1South?: { route: string; sourceUrl: string; operatorMapUrl: string; stationCodes: string[]; method: 'topology-only' };
  lines: string[];
};
type Duration = { walking: number; rail: number; transfer: number; waiting: number };
export type AptCommute = { minutes: number; km: number; mode: 'rail' | 'walk' | 'bus' | 'mixed'; source?: 'kakao'; estimate?: AptCommuteModel; centerFallback?: true; comparedEntrances?: number; duration?: Duration; transfers?: number; railTransfers?: number; boardings?: AptTransitBoardings };

type Trip = { minutes: number; km: number; duration: Duration; railTransfers: number; boardsAtStart: boolean };
type Connection = { from: number; km: number; minutes: number; rail: boolean; direction: 0 | 1 | 2 };

const accessLimitKm = 3;
const footSpeedKmh = 4.5;
const initialWaitMinutes = 3.5;
const walkingPenalty = 1.25;
const walkMinutes = (km: number) => km * 60 / footSpeedKmh;

export function aptCommutePlanner(network: AptTransitNetwork, offices: AptCoordinates[]) {
  const { stations, edges } = network;
  // Do not stitch a long-distance transfer between these independent networks.
  // A mixed-office query keeps the original order and one planner per network.
  const central = offices.some(isCentralTransitPoint) ? aptCentralCommutePlanner(offices) : null;
  if (central && offices.every(isCentralTransitPoint) && !stations.some(isCentralTransitPoint)) return central;
  const estimate = network.lines.length && /^\d{4}-\d{2}-\d{2}$/.test(network.updatedOn)
    ? { method: 'rail-graph-v1' as const, networkEdition: network.updatedOn } : undefined;
  const incoming: Connection[][] = stations.map(() => []);
  for (const [from, to, transfer, scheduledRideSeconds, shinbundangDirection] of edges) {
    const gap = straightLineKm(stations[from], stations[to]);
    const km = gap * (transfer ? walkingPenalty : 1.1);
    incoming[to].push({ from, km, rail: !transfer, direction: !transfer && network.shinbundang ? shinbundangDirection ?? 0 : 0, minutes: transfer ? 4 + walkMinutes(km) : scheduledRideSeconds != null ? scheduledRideSeconds / 60 : 0.6 + km * 60 / 38 });
  }
  function closeStations(point: AptCoordinates) {
    return stations.map((station, index) => ({ index, km: straightLineKm(station, point) * walkingPenalty }))
      .filter(item => item.km <= accessLimitKm)
      .sort((a, b) => a.km - b.km).slice(0, 12);
  }
  const networksToOffices = offices.map(office => {
    const best: (Trip | undefined)[] = [];
    // Separate route states by first documented direction; a cheaper suffix
    // may cost more after the same-train dwell at its first station.
    const pending = new Set<number>();
    for (const { index, km } of closeStations(office)) {
      pending.add(index * 3);
      best[index * 3] = { minutes: walkMinutes(km), km, railTransfers: 0, boardsAtStart: false, duration: { walking: walkMinutes(km), rail: 0, transfer: 0, waiting: 0 } };
    }
    for (;;) {
      let next = -1;
      let shortest = Infinity;
      for (const index of pending) {
        const path = best[index];
        if (path && (path.minutes < shortest || (path.minutes === shortest && index < next))) {
          next = index;
          shortest = path.minutes;
        }
      }
      if (next < 0) break;
      pending.delete(next);
      const path = best[next]!;
      for (const edge of incoming[Math.floor(next / 3)]) {
        if (!edge.rail && path.duration.rail === 0) continue;
        const dwell = edge.direction && edge.direction === next % 3 ? (network.shinbundang?.intermediateDwellSeconds ?? 0) / 60 : 0;
        const legMinutes = edge.minutes + dwell;
        const minutes = legMinutes + path.minutes;
        const state = edge.from * 3 + edge.direction;
        if (minutes >= (best[state]?.minutes ?? Infinity)) continue;
        pending.add(state);
        const leg = edge.rail ? 'rail' : 'transfer';
        best[state] = { minutes, km: edge.km + path.km, railTransfers: path.railTransfers + Number(!edge.rail),
          boardsAtStart: edge.rail,
          duration: { ...path.duration, [leg]: path.duration[leg] + legMinutes } };
      }
    }
    return stations.map((_, index) => {
      const routes = best.slice(index * 3, index * 3 + 3);
      return routes.reduce<Trip | undefined>((winner, route) =>
        route && (!winner || route.minutes < winner.minutes) ? route : winner, undefined);
    });
  });

  return (origin: AptCoordinates): (AptCommute | null)[] => {
    const local = central && isCentralTransitPoint(origin) ? central(origin) : null;
    const candidates = closeStations(origin);
    return offices.map((office, index) => {
      if (local?.[index]) return local[index];
      const walkKm = straightLineKm(office, origin) * walkingPenalty;
      let best: AptCommute | null = walkKm <= 2 ? { km: walkKm, minutes: walkMinutes(walkKm), mode: 'walk', estimate,
        duration: { walking: walkMinutes(walkKm), rail: 0, transfer: 0, waiting: 0 } } : null;
      for (const { index: stop, km } of candidates) {
        const route = networksToOffices[index][stop];
        if (!route?.boardsAtStart) continue;
        const accessMinutes = walkMinutes(km);
        const minutes = accessMinutes + initialWaitMinutes + route.minutes;
        const trip: AptCommute = { minutes, km: km + route.km, mode: 'rail', estimate,
          railTransfers: route.railTransfers,
          duration: { ...route.duration, walking: accessMinutes + route.duration.walking, waiting: initialWaitMinutes } };
        if (!best || compareAptCommutes(trip, best) < 0) best = trip;
      }
      return best;
    });
  };
}
