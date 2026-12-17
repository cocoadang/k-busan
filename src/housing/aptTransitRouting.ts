import { compareAptCommutes, straightLineKm, type AptCoordinates, type AptTransitBoardings } from './aptWorkplaceRanking';

export type AptTransitNetwork = {
  updatedOn: string;
  stations: AptCoordinates[];
  edges: [from: number, to: number, transfer: 0 | 1, scheduledRideSeconds?: number][];
  gtxA?: { method: string; timetableSnapshot: string };
  shinbundang?: {
    operator: string;
    sourceUrl: string;
    observedOn: string;
    appliesToGraph: string;
    method: 'adjacent-ride-only';
    stationCodes: string[];
    directionalSegments: number;
  };
  lines: string[];
};
type Duration = { walking: number; rail: number; transfer: number; waiting: number };
export type AptCommute = { minutes: number; km: number; mode: 'rail' | 'walk' | 'bus' | 'mixed'; source?: 'kakao'; centerFallback?: true; comparedEntrances?: number; duration?: Duration; transfers?: number; railTransfers?: number; boardings?: AptTransitBoardings };

type Trip = { minutes: number; km: number; duration: Duration; railTransfers: number; boardsAtStart: boolean };
type Connection = { from: number; km: number; minutes: number; rail: boolean };

const accessLimitKm = 3;
const footSpeedKmh = 4.5;
const initialWaitMinutes = 3.5;
const walkingPenalty = 1.25;
const walkMinutes = (km: number) => km * 60 / footSpeedKmh;

export function aptCommutePlanner(network: AptTransitNetwork, offices: AptCoordinates[]) {
  const { stations, edges } = network;
  const incoming: Connection[][] = stations.map(() => []);
  for (const [from, to, transfer, scheduledRideSeconds] of edges) {
    const gap = straightLineKm(stations[from], stations[to]);
    const km = gap * (transfer ? walkingPenalty : 1.1);
    incoming[to].push({ from, km, rail: !transfer, minutes: transfer ? 4 + walkMinutes(km) : scheduledRideSeconds != null ? scheduledRideSeconds / 60 : 0.6 + km * 60 / 38 });
  }
  function closeStations(point: AptCoordinates) {
    return stations.map((station, index) => ({ index, km: straightLineKm(station, point) * walkingPenalty }))
      .filter(item => item.km <= accessLimitKm)
      .sort((a, b) => a.km - b.km).slice(0, 12);
  }
  const networksToOffices = offices.map(office => {
    const best: (Trip | undefined)[] = [];
    const settled = new Set<number>();
    for (const { index, km } of closeStations(office)) best[index] = { minutes: walkMinutes(km), km, railTransfers: 0, boardsAtStart: false, duration: { walking: walkMinutes(km), rail: 0, transfer: 0, waiting: 0 } };
    for (;;) {
      let next = -1;
      let shortest = Infinity;
      for (let index = 0; index < stations.length; index++) {
        const path = best[index];
        if (path && !settled.has(index) && path.minutes < shortest) {
          next = index;
          shortest = path.minutes;
        }
      }
      if (next < 0) break;
      settled.add(next);
      const path = best[next]!;
      for (const edge of incoming[next]) {
        if (!edge.rail && path.duration.rail === 0) continue;
        const minutes = edge.minutes + path.minutes;
        if (minutes >= (best[edge.from]?.minutes ?? Infinity)) continue;
        const leg = edge.rail ? 'rail' : 'transfer';
        best[edge.from] = { minutes, km: edge.km + path.km, railTransfers: path.railTransfers + Number(!edge.rail),
          boardsAtStart: edge.rail,
          duration: { ...path.duration, [leg]: path.duration[leg] + edge.minutes } };
      }
    }
    return best;
  });

  return (origin: AptCoordinates): (AptCommute | null)[] => {
    const candidates = closeStations(origin);
    return offices.map((office, index) => {
      const walkKm = straightLineKm(office, origin) * walkingPenalty;
      let best: AptCommute | null = walkKm <= 2 ? { km: walkKm, minutes: walkMinutes(walkKm), mode: 'walk' } : null;
      for (const { index: stop, km } of candidates) {
        const route = networksToOffices[index][stop];
        if (!route?.boardsAtStart) continue;
        const accessMinutes = walkMinutes(km);
        const minutes = accessMinutes + initialWaitMinutes + route.minutes;
        const trip: AptCommute = { minutes, km: km + route.km, mode: 'rail',
          railTransfers: route.railTransfers,
          duration: { ...route.duration, walking: accessMinutes + route.duration.walking, waiting: initialWaitMinutes } };
        if (!best || compareAptCommutes(trip, best) < 0) best = trip;
      }
      return best;
    });
  };
}
