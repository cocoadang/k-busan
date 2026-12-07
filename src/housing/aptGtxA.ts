import type { AptTransitNetwork } from './aptTransitRouting';

export const GTX_A_TIMING = {
  stationSource: 'https://data.kric.go.kr/rips/M_01_01/detail.do?id=1294',
  timetableSource: 'https://data.kric.go.kr/rips/M_01_02/detail.do?id=182&operation=stationTimetable&service=convenientInfo',
  timetableSnapshot: '2026-12-03',
  northSource: 'https://ms.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0066760.pdf?time=20260415173500#page=14',
  southSource: 'https://gits.gg.go.kr/web/newboard/3386.do?idx=194234993&mode=view',
  // The rail portal mirror provides departure-minute checkpoints, not all terminal arrivals.
  // Use published nominal running times; access, transfer, dwell and waiting are not a real-time itinerary.
  method: 'nominal_ride_not_live',
} as const;

// KRIC station rows X101–X111. For X101–X106 the source sheet has latitude
// in the longitude column (37° vs 126°); the coordinate order below corrects it.
const stations: AptTransitNetwork['stations'] = [
  [37.716044, 126.728133], [37.66528, 126.748166], [37.63237, 126.81043],
  [37.618855, 126.920859], [37.55585, 126.9726803],
  [37.486944, 127.101944], [37.394192, 127.120544], [37.298611, 127.105556],
  [37.200066805866, 127.09573727988],
];

// Seoul city diagram: north 4 / 4.5 / 5.75 / 5.5 min.
// South: Dec 3 weekday checkpoint 수서→성남 and 구성→성남 are each 7 min;
// MOLIT's published figures are 구성→수서 14 min and 구성→동탄 7 min.
const rides = [[0, 1, 240], [1, 2, 270], [2, 3, 345], [3, 4, 330],
  [5, 6, 420], [6, 7, 420], [7, 8, 420]] as const;

// Exact platform-coordinate identities in the base network snapshot, joined only at
// published physical interchanges, never by a fuzzy radius or by shifting graph index.
// Seoul Line 1/4: KRIC station data; AREX: https://mediahub.seoul.go.kr/archives/2019512.
const transfers: readonly [number, readonly (readonly [number, number])[]][] = [
  [2, [[37.631692, 126.810999], [37.631937, 126.80985], [37.631924, 126.809863]]], // 대곡 3 / 경의중앙 / 서해
  [3, [[37.619468, 126.920884], [37.618629, 126.920531]]], // 연신내 3 / 6
  [4, [[37.556036, 126.972442], [37.553233, 126.972634], [37.554101, 126.969866]]], // 서울 1 / 4 / 공항철도
  [5, [[37.48746, 127.101964], [37.48709, 127.101875]]], // 수서 3 / 수인분당
  [6, [[37.394705, 127.11965]]], // 성남 경강 (not 판교 or 이매)
  [7, [[37.299022, 127.10575]]], // 구성 수인분당
];

export function addAptGtxA(network: AptTransitNetwork): AptTransitNetwork {
  if (network.lines.includes('GTX-A')) return network;
  const base = network.stations.length;
  const pointIndex = new Map<string, number>();
  for (const [i, point] of network.stations.entries()) {
    const key = point.join(',');
    pointIndex.set(key, pointIndex.has(key) ? -1 : i); // ambiguous: do not guess
  }
  const edges = [...network.edges];
  for (const [from, to, seconds] of rides) {
    edges.push([base + from, base + to, 0, seconds], [base + to, base + from, 0, seconds]);
  }
  for (const [station, points] of transfers) {
    for (const point of points) {
      const other = pointIndex.get(point.join(','));
      if (other != null && other >= 0) edges.push([base + station, other, 1], [other, base + station, 1]);
    }
  }
  return { ...network, stations: [...network.stations, ...stations], edges, lines: [...network.lines, 'GTX-A'].sort(),
    gtxA: GTX_A_TIMING };
}
