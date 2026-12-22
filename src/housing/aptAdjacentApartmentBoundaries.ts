import geometry from './aptAdjacentApartmentBoundaries.20261222.odbl.json';
import type { AptOutline } from './aptComplexOutline';
import type { AptLocationGrade } from './aptLocationScores';

// 2026-12-20 Geofabrik South Korea extract, © OpenStreetMap contributors.
// The address and lot are shared by different numbered apartment sites.
// Gaepo 6 has buildings 601–609, Deogyu 4 has 205–210 and 217.
// Deogyu 4 uses the common edge of way 490723748 between the two shared
// vertices, removing a 6.25 m² sliver that would otherwise belong to both.
export function adjacentApartmentBoundary(id: string) {
  if (id !== 'A13599303' && id !== 'A42084908') return;
  const row = geometry[id];
  return {
    coordinates: row.coordinates as [number,number],
    outline: row.outline as AptOutline,
    outlineSource: 'osm' as const,
    outlineReference: row.outlineReference,
  };
}

// The previous approximate walks were anchored in Deogyu 2. Only replace
// those two estimates. A verified walk, crossing review or a school notice
// must keep its priority. For Gaepo 6 the existing distances already agree
// with its correct polygon to the precision of the original measurements.
export function correctDeogyuAccess(id: string, grades: AptLocationGrade[], hasAssignment: boolean) {
  if (id !== 'A42084908') return;
  const station = grades[1];
  if (station.label?.includes('경계 인근 또는 기준점 연결 추정 · 최단 보행망 554m')
      && station.label.startsWith('부천시청 4번 출구') && station.source === 'https://www.openstreetmap.org/copyright') {
    grades[1] = {
      grade: 4, stationDistanceMetres: 467.25519, distanceBasis: 'boundary',
      stationOfficialReference: 'https://data.kric.go.kr/rips/M_01_01/detail.do?id=32',
      source: 'https://www.openstreetmap.org/node/2735909669/history/6',
      label: '부천시청역 5번 출입구 · 단지 외곽선 직선거리 468m · © OpenStreetMap contributors',
      summary: '단지 경계에서 가장 가까운 역 출입구까지의 직선거리입니다. 실제 보행거리와 다를 수 있습니다.',
    };
  }
  const school = grades[5];
  if (!hasAssignment && school.crossings === undefined && !school.schoolDistanceReference
      && school.label?.includes('경계 인근 또는 기준점 연결 추정 · 최단 보행망 240m')
      && school.label.startsWith('부천부흥초등학교') && school.source === 'https://www.data.go.kr/data/15159265/fileData.do') {
    // KOIES 2026-09-20: building centres 205–208 are in Z000102023
    // (B000003797, way/488831172), 209/210/217 in Z000102010
    // (B000003799, way/221440031). EPSG:5186 distances are 136.855 and 111.904 m.
    grades[5] = {
      grade: 1, distanceBasis: 'boundary', schoolDistanceMetres: 111.904,
      schoolDistanceReference: 'nearest-in-zone-options',
      label: '부천부흥초등학교 · 단지와 학교 경계 사이 직선거리 112m',
      source: 'https://www.openstreetmap.org/way/221440031',
      summary: '동별 통학구역이 달라 부천부흥초(112m)와 부천중원초(137m) 중 가까운 학교를 표시했습니다. 실제 통학로와 차도 횡단은 확인 전입니다. © OpenStreetMap contributors',
    };
  }
}
