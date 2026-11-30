import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Firestore } from '@google-cloud/firestore';
import { validBuildingWalks, type BuildingWalk } from '../src/housing/aptBuildingWalks';

type Grade = { grade: number | null; label?: string | null; source?: string; pending?: string };
type Complex = { id: string; region: string; grades: Grade[]; approvalDate?: string; outlineJson?: string; routeEntrances?: [number, number][]; buildingWalks?: BuildingWalk[] };
type Terrain = { relief: number; samples: number; source: string };
type Walk = { station?: { name: string; meters: number; from: string; method: string; source: string };
  school?: { name: string; source: string; meters?: number; method?: string };
  outline?: [number, number][][][]; routeEntrances?: [number, number][]; buildingWalks?: BuildingWalk[] };
const osm = 'https://www.openstreetmap.org/copyright';
const dem = 'https://registry.opendata.aws/copernicus-dem/';
const schoolSource = 'https://www.data.go.kr/data/15159265/fileData.do';
const score = (value: number, boundaries: number[]) => 5 - boundaries.filter(limit => value > limit).length;
const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

async function read<T>(path: string): Promise<Record<string, T>> {
  const data = JSON.parse(await readFile(path, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(id => !/^A\d{8}$/.test(id))) {
    throw Error('Invalid K-apt evidence input');
  }
  return data;
}

const schoolKey = (value: string) => value.normalize('NFKC')
  .replace(/[^\p{L}\p{N}]/gu, '').replace(/통학구역$/, '').replace(/등학교$/, '');

const [terrainPath, walkPath, action, mode] = process.argv.slice(2);
if (!terrainPath || !walkPath || !['--dry-run', '--apply'].includes(action) || (mode !== undefined && !['--complex-routes', '--outlines-only'].includes(mode))) {
  throw Error('Usage: script terrain.json walks.json --dry-run|--apply [--complex-routes|--outlines-only]');
}
const complexRoutes = mode === '--complex-routes';
const outlinesOnly = mode === '--outlines-only';
const [terrain, walks] = await Promise.all([read<Terrain>(terrainPath), read<Walk>(walkPath)]);
const db = new Firestore({ projectId: 'busan-redevelopment', databaseId: 'apt-data' });
const pointer = db.doc('apt_search_v1/active');
const active = (await pointer.get()).data();
if (!active || !/^kapt-\d{8}-[a-f0-9]{12}$/.test(active.revision)) throw Error('Invalid active Apt directory');
const scope = (revision: string) => db.collection('apt_search_seeds_v1').doc(revision).collection('apt_complexes_v1');
const snapshot = await scope(active.revision).get();
if (snapshot.size !== active.count) throw Error('Apt directory count mismatch');
if (process.env.APT_EXPECTED_DIRECTORY_REVISION && active.revision !== process.env.APT_EXPECTED_DIRECTORY_REVISION) {
  throw Error('Apt directory changed since the source data was selected');
}
const verified = new Set(snapshot.docs.map(doc => doc.id));
if ([...Object.keys(terrain), ...Object.keys(walks)].some(id => !verified.has(id))) throw Error('Evidence references an unknown complex');

if ((complexRoutes || outlinesOnly) && (!Object.keys(walks).length || Object.values(walks).some(walk => !walk.outline))) {
  throw Error('Grouped walks require at least one matched complex boundary');
}
const changes = { terrain: 0, station: 0, school: 0, entrances: 0, buildingWalks: 0, outlines: 0 };
const regions: Record<string, { terrain: number; station: number; school: number }> = {};
function updateOutline(row: Complex, outline: Walk['outline']) {
  if (outline) {
    if (!Array.isArray(outline) || !outline.length || !outline.every(polygon => Array.isArray(polygon) && polygon.length &&
        polygon.every(ring => Array.isArray(ring) && ring.length >= 4 && ring.every(point => Array.isArray(point) && point.length === 2 &&
          point.every(valid) && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132) &&
          ring[0][0] === ring.at(-1)?.[0] && ring[0][1] === ring.at(-1)?.[1]))) throw Error('Invalid complex outline for ' + row.id);
    const outlineJson = JSON.stringify(outline);
    if (outlineJson !== row.outlineJson) {
      row.outlineJson = outlineJson;
      changes.outlines++;
    }
  }
}
const rows = snapshot.docs.map(doc => {
  const row = doc.data() as Complex;
  if (outlinesOnly) {
    if (row.outlineJson) return row;
    updateOutline(row, walks[row.id]?.outline);
    return row;
  }
  const grades = [...row.grades];
  const local = regions[row.region] ??= { terrain: 0, station: 0, school: 0 };
  const ground = terrain[row.id];
  if (ground && grades[4].grade === null && valid(ground.relief) && ground.relief >= 0 &&
      ground.relief <= 150 && Number.isInteger(ground.samples) && ground.samples >= 30 && ground.source === dem) {
    const rating = score(ground.relief, [5, 10, 20, 35]);
    grades[4] = { grade: rating, label: '추정 · 단지 주변 표면고도차 ' + ground.relief + 'm · © OpenStreetMap contributors · Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved', source: dem };
    changes.terrain++; local.terrain++;
  }
  const walk = walks[row.id];
  const station = walk?.station;
  if (station && (complexRoutes || grades[1].grade === null || (station.method === 'osm_entrances' && grades[1].source === osm)) &&
      (complexRoutes ? ['osm_boundary_walk', 'osm_entrances'] : ['osm_network', 'osm_entrances']).includes(station.method) && station.source === osm &&
      valid(station.meters) && station.meters > 0 && station.meters <= 2650 && station.name.trim()) {
    const basis = complexRoutes ? (station.method === 'osm_entrances' ? '단지 출입구 기준 최단 도보 · ' : '단지 경계 기준 최단 도보 · 보행망 추정 · ')
      : (station.method === 'osm_entrances' ? '등록된 출입구 기준 · ' : '추정 · ');
    const label = basis + station.name
      + ' · 보행망 ' + station.meters.toLocaleString('ko-KR') + 'm · © OpenStreetMap contributors';
    if (grades[1].label !== label) {
      grades[1] = { grade: score(station.meters, [300, 500, 750, 1000]), source: osm, label };
      changes.station++; local.station++;
    }
  }
  if (complexRoutes && walk && !station) {
    const label = [grades[1].label, '단지 기준 경로 미확인'].filter(Boolean).join(' · ');
    if (!grades[1].label?.endsWith('단지 기준 경로 미확인')) {
      grades[1] = { ...grades[1], label };
      changes.station++; local.station++;
    }
  }
  const school = walk?.school;
  const oldSchool = grades[5].label?.split('·')[0].trim() ?? '';
  const sameSchool = school && schoolKey(oldSchool) === schoolKey(school.name);
  if (school && !complexRoutes && (grades[5].grade === null || grades[5].label?.includes('횡단 미확인')) && school.source === schoolSource && typeof school.name === 'string' &&
      school.name.trim() && (!oldSchool || sameSchool || (grades[5].source === schoolSource && grades[5].grade === null))) {
    const meters = school.method === 'osm_entrances' && valid(school.meters) && school.meters > 0 && school.meters <= 3000
      ? school.meters : null;
    const label = meters === null ? school.name : school.name + ' · 등록된 출입구 기준 · 보행망 '
      + meters.toLocaleString('ko-KR') + 'm · 거리 기준 추정 · 횡단 미확인';
    if (grades[5].label !== label && (meters !== null || grades[5].grade === null)) {
      grades[5] = { grade: meters === null ? null : Math.min(4, score(meters, [200, 350, 500, 750])),
        label, source: schoolSource, pending: '통학로 차도 횡단 횟수·차선 수 확인 필요' };
      changes.school++; local.school++;
    }
  }
  if (complexRoutes && walk) {
    const meters = school?.meters;
    const hasRoute = school?.source === schoolSource && (school.method === 'osm_entrances' || school.method === 'osm_boundary_walk')
      && valid(meters) && meters > 0 && meters <= 3000;
    if (hasRoute && school && valid(meters)) {
      const basis = school.method === 'osm_entrances' ? '단지 출입구 기준 최단 도보' : '단지 경계 기준 최단 도보 · 보행망 추정';
      const label = school.name + ' · ' + basis + ' · 보행망 ' + meters.toLocaleString('ko-KR') + 'm · 횡단 미확인 · © OpenStreetMap contributors';
      if (grades[5].label !== label) {
        grades[5] = { grade: Math.min(4, score(meters, [200, 350, 500, 750])),
          label, source: schoolSource, pending: '통학로 차도 횡단 횟수·차선 수 확인 필요' };
        changes.school++; local.school++;
      }
    } else if (!grades[5].label?.endsWith('단지 기준 경로 미확인')) {
      const previous = grades[5].label || school?.name;
      const label = [previous, '단지 기준 경로 미확인'].filter(Boolean).join(' · ');
      grades[5] = { ...grades[5], label, ...(!grades[5].source && school?.name && { source: schoolSource }) };
      changes.school++; local.school++;
    }
  }
  const updated = { ...row, grades };
  if (complexRoutes) {
    updateOutline(updated, walk?.outline);
    if (row.buildingWalks) {
      delete updated.buildingWalks;
      changes.buildingWalks++;
    }
    return updated;
  }
  if (walk?.buildingWalks !== undefined) {
    if (!validBuildingWalks(walk.buildingWalks)) throw Error('Invalid building walk data for ' + row.id);
    if (JSON.stringify(walk.buildingWalks) !== JSON.stringify(row.buildingWalks)) {
      updated.buildingWalks = walk.buildingWalks;
      changes.buildingWalks++;
    }
  }
  const entrances = walk?.routeEntrances;
  if (entrances?.length && entrances.every(point => point.length === 2 && point.every(valid)
      && point[0] >= 33 && point[0] <= 39 && point[1] >= 124 && point[1] <= 132)
      && JSON.stringify(entrances) !== JSON.stringify(row.routeEntrances)) {
    changes.entrances++;
    updated.routeEntrances = entrances;
  }
  return updated;
});
const counts = Array.from({ length: 6 }, (_, i) => rows.filter(row =>
  i === 3 ? !!row.approvalDate : row.grades[i].grade !== null).length);
console.log(JSON.stringify({ action, counts, changes, regions }));
if (action === '--apply' && Object.values(changes).some(Boolean)) {
  const revision = active.revision.split('-').slice(0, 2).join('-') + '-' +
    createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 12);
  const destination = scope(revision);
  for (let start = 0; start < rows.length; start += 350) {
    const batch = db.batch();
    for (const row of rows.slice(start, start + 350)) batch.set(destination.doc(row.id), row);
    await batch.commit();
  }
  if ((await destination.count().get()).data().count !== active.count) throw Error('Staged Apt directory count mismatch');
  await db.runTransaction(async transaction => {
    if ((await transaction.get(pointer)).get('revision') !== active.revision) throw Error('Apt directory changed concurrently');
    transaction.set(pointer, { ...active, revision });
  });
  console.log('APT_GEO_SAVED ' + revision);
}
