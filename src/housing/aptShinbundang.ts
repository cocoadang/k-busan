import type { AptTransitNetwork } from './aptTransitRouting';

// The operator's row is the trip origin and the column is the destination.
// Adjacent cells are ride times; do not use their sum as the operator's through
// time (the latter includes intervening station dwell).
const source = {
  operator: '신분당선',
  sourceUrl: 'https://www.shinbundang.co.kr/dxline/dxline3_2.jsp',
  observedOn: '2026-12-17',
  appliesToGraph: '2026-11-29',
  method: 'adjacent-ride-and-dwell',
  // The source's full matrix explicitly uses 30 s at intermediate stops.
  intermediateDwellSeconds: 30,
} as const;

// These are exact platform coordinates in the audited graph, NOT exit points.
// Station codes come from the operator’s station timetable, not nearby road pins.
const platforms = [
  ['SB004', '강남', 37.497118, 127.027964],
  ['SB005', '양재', 37.483787, 127.034663],
  ['SB006', '양재시민의숲', 37.470136, 127.038316],
  ['SB007', '청계산입구', 37.448366, 127.054542],
  ['SB008', '판교', 37.394359, 127.111155],
] as const;
const durations = [[108, 101], [108, 104], [156, 155], [377, 376]] as const;

export function addAptShinbundangRideTimes(network: AptTransitNetwork): AptTransitNetwork {
  if (network.updatedOn !== source.appliesToGraph || !network.lines.includes('신분당')) return network;
  const indices = platforms.map(([, , lat, lon]) => {
    const matches = network.stations.flatMap(([a, b], index) => a === lat && b === lon ? [index] : []);
    return matches.length === 1 ? matches[0] : -1;
  });
  if (indices.includes(-1)) return network;

  const changes = new Map<number, [number, 1 | 2]>();
  for (const [offset, [forward, reverse]] of durations.entries()) {
    const a = indices[offset];
    const b = indices[offset + 1];
    for (const [from, to, seconds, direction] of [[a, b, forward, 1], [b, a, reverse, 2]] as const) {
      const matches = network.edges.flatMap(([start, end, transfer], index) =>
        start === from && end === to && transfer === 0 ? [index] : []);
      // On a shifted/ambiguous topology or existing times, don't relabel any
      // of these edges as coming from the operator.
      if (matches.length !== 1 || network.edges[matches[0]][3] !== undefined) return network;
      changes.set(matches[0], [seconds, direction]);
    }
  }

  const edges = network.edges.map((edge, index): AptTransitNetwork['edges'][number] => {
    const ride = changes.get(index);
    return ride === undefined ? edge : [edge[0], edge[1], 0, ...ride];
  });
  return {
    ...network, edges,
    shinbundang: { ...source, stationCodes: platforms.map(([code]) => code), directionalSegments: changes.size },
  };
}
