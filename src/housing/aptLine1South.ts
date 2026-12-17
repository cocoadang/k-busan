import type { AptTransitNetwork } from './aptTransitRouting';

// KRIC 전체_도시철도역사정보_20260630 (I4101, 한국철도공사).
// Operating order cross-checked against Korail's public metropolitan map.
// Coordinates are station reference points, not surveyed gate or platform access.
const stations = [
  ['1717', '세마', 37.187288, 127.043279],
  ['1718', '오산대', 37.169401, 127.063081],
  ['1719', '오산', 37.145472, 127.066708],
  ['1720', '진위', 37.109771, 127.062342],
  ['1721', '송탄', 37.075376, 127.054397],
  ['1722', '서정리', 37.056459, 127.052844],
  ['1723', '평택지제', 37.018822, 127.070269],
  ['1724', '평택', 36.990559, 127.085496],
] as const;

export function addAptLine1South(network: AptTransitNetwork): AptTransitNetwork {
  if (network.updatedOn !== '2026-11-29' || !network.lines.includes('1')) return network;
  const locate = (lat: number, lon: number) => {
    const indices = network.stations.flatMap(([a, b], i) => a === lat && b === lon ? [i] : []);
    return indices.length === 1 ? indices[0] : -1;
  };
  const byeongjeom = locate(37.206827, 127.033123);
  const seryu = locate(37.244152, 127.013712);
  if (byeongjeom < 0 || seryu < 0) return network;
  const existingRail = network.edges.filter(([a, b, transfer]) => !transfer && (a === byeongjeom || b === byeongjeom));
  if (existingRail.length !== 2 || !existingRail.some(([a, b]) => a === byeongjeom && b === seryu)
    || !existingRail.some(([a, b]) => a === seryu && b === byeongjeom)) return network;
  if (stations.some(([, , a, b]) => network.stations.some(([x, y]) => Math.abs(a - x) < .001 && Math.abs(b - y) < .001))) return network;
  const edges = [...network.edges];
  const points = [...network.stations];
  let previous = byeongjeom;
  for (const [, , lat, lon] of stations) {
    const next = points.length;
    points.push([lat, lon]);
    // Topology only: leave travel seconds unset rather than inventing a timetable.
    edges.push([previous, next, 0], [next, previous, 0]);
    previous = next;
  }
  return { ...network, stations: points, edges, line1South: {
    route: 'I4101',
    sourceUrl: 'https://data.kric.go.kr/rips/M_01_01/detail.do?id=32',
    operatorMapUrl: 'https://info.korail.com/info/contents.do?key=2950',
    stationCodes: stations.map(([code]) => code),
    method: 'topology-only',
  } };
}
