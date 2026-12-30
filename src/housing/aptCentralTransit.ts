import network from './aptCentralTransit.json';
import type { AptCommute } from './aptTransitRouting';
import { compareAptCommutes, straightLineKm, type AptCoordinates } from './aptWorkplaceRanking';

// A separate directional network. Stop indices refer to BIS platform codes or
// Daejeon Transportation Corp. station codes, never metropolitan stop indices.
const points = network.points as AptCoordinates[];
const estimate = { method: 'central-transit-v1', networkEdition: network.asOf } as const;
const walkKm = (a: AptCoordinates, b: AptCoordinates) => 1.25 * straightLineKm(a, b);
const foot = (km: number) => km * 60 / 4.5;
export const isCentralTransitPoint = ([lat, lng]: AptCoordinates) => lat >= 36.18 && lat <= 36.76 && lng >= 127.07 && lng <= 127.63;

type Path = {
  km: number; minutes: number; walking: number; riding: number;
  transfer: number; waiting: number; bus: number; rail: number;
};
type Suffix = Path | undefined;
function fastest(a: Suffix, b: Suffix) {
  return !a || (b && (b.minutes < a.minutes || (b.minutes === a.minutes && b.km < a.km))) ? b : a;
}
function lastWalk(km: number): Path {
  return { km, minutes: foot(km), walking: foot(km), riding: 0, transfer: 0, waiting: 0, bus: 0, rail: 0 };
}

// Rail minutes use consecutive weekday 13:00 departure offsets (10 min
// intervals). The last leg uses the operator's 40 min end-to-end time.
// Rail distance apportions the published 20.5 km along the station sequence.
// Rail waiting = half of the 5–6 min peak headway. BRT waiting = half the
// mean interval from first/last service and daily run count for that pattern.
const patterns = [
  ...network.rail.map(r => ({ ...r, isRail: true })),
  ...network.bus.map(r => ({ ...r, isRail: false,
    // Travel is estimated, not live. BIS route-shape metres between stops
    // (one broken B5 shape segment uses stop distance x1.1). Assume 40 km/h
    // on trunk runs and 25 km/h on the B5 local loop, plus 24 s per stop.
    minutes: r.meters.map(m => m * 0.06 / (r.name === 'B5' ? 25 : 40) + 0.4),
  })),
];

function onwards(rides: Suffix[]) {
  // Same platform only. Do not join adjacent or similarly named bus stops.
  const next = rides.map(p => p && { ...p, minutes: p.minutes + 1, transfer: p.transfer + 1 });
  for (const [station, platform] of network.interchanges) {
    // The two named metro/BRT interchanges at Banseok and Daejeon.
    const km = walkKm(points[station], points[platform]);
    const minutes = 4 + foot(km);
    for (const [from, to] of [[station, platform], [platform, station]]) {
      const p = rides[to];
      if (p) next[from] = fastest(next[from], { ...p, km: p.km + km,
        minutes: p.minutes + minutes, transfer: p.transfer + minutes });
    }
  }
  return next;
}

// Reverse scans keep direction and trip boundaries intact. A round adds
// exactly one boarding. Only a real adjacent ride may precede a transfer.
function pathsTo(office: AptCoordinates) {
  let tails: Suffix[] = points.map(point => {
    const km = walkKm(point, office);
    return km <= 3 ? lastWalk(km) : undefined;
  });
  const best: Suffix[] = points.map(() => undefined);
  for (let round = 0; round < 3; round++) {
    const rides: Suffix[] = points.map(() => undefined);
    for (const route of patterns) {
      const wait = route.wait / 60;
      let aboard: Suffix;
      for (let i = route.stops.length - 2; i >= 0; i--) {
        const tail = fastest(aboard, tails[route.stops[i + 1]]);
        if (!tail) continue;
        const t = route.minutes[i];
        aboard = { ...tail, km: tail.km + route.meters[i] / 1000,
          minutes: tail.minutes + t, riding: tail.riding + t };
        const start = route.stops[i];
        const trip = { ...aboard, minutes: aboard.minutes + wait, waiting: aboard.waiting + wait,
          bus: aboard.bus + Number(!route.isRail), rail: aboard.rail + Number(route.isRail) };
        rides[start] = fastest(rides[start], trip);
        best[start] = fastest(best[start], trip);
      }
    }
    tails = onwards(rides);
  }
  return best;
}

function tripFrom(path: Path, km: number): AptCommute {
  const { bus, rail, transfer, waiting, riding } = path;
  const walk = foot(km);
  return {
    estimate, km: path.km + km, minutes: path.minutes + walk,
    mode: bus ? (rail ? 'mixed' : 'bus') : (rail ? 'rail' : 'walk'),
    ...(bus || rail ? { boardings: { rail, bus }, transfers: bus + rail - 1 } : {}),
    // The common duration.rail field includes time aboard buses, as in Kakao.
    duration: { walking: path.walking + walk, rail: riding, transfer, waiting },
  };
}

export function aptCentralCommutePlanner(offices: AptCoordinates[]) {
  const tables = offices.map(p => isCentralTransitPoint(p) ? pathsTo(p) : undefined);
  return (origin: AptCoordinates): (AptCommute | null)[] => {
    if (!isCentralTransitPoint(origin) || !tables.some(Boolean)) return offices.map(() => null);
    const access = points.map(point => walkKm(origin, point));
    return offices.map((office, i) => {
      const routes = tables[i];
      if (!routes) return null;
      const direct = walkKm(origin, office);
      let winner: AptCommute | null = direct <= 2 ? tripFrom(lastWalk(direct), 0) : null;
      for (let stop = 0; stop < routes.length; stop++) {
        const route = routes[stop];
        if (!route || access[stop] > 3) continue;
        const trip = tripFrom(route, access[stop]);
        if (!winner || compareAptCommutes(trip, winner) < 0) winner = trip;
      }
      return winner;
    });
  };
}

export function planCentralCommute(origin: AptCoordinates, destination: AptCoordinates) {
  return aptCentralCommutePlanner([destination])(origin)[0];
}
