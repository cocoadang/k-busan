import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Firestore } from '@google-cloud/firestore';

type Grade = { grade: number | null; label?: string | null; source?: string; pending?: string };
type Complex = { id: string; region: string; grades: Grade[]; approvalDate?: string };
type Terrain = { relief: number; samples: number; source: string };
type Walk = { station?: { name: string; meters: number; from: string; method: string; source: string };
  school?: { name: string; source: string } };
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

const [terrainPath, walkPath, action] = process.argv.slice(2);
if (!terrainPath || !walkPath || !['--dry-run', '--apply'].includes(action)) {
  throw Error('Usage: script terrain.json walks.json --dry-run|--apply');
}
const [terrain, walks] = await Promise.all([read<Terrain>(terrainPath), read<Walk>(walkPath)]);
const db = new Firestore({ projectId: 'busan-redevelopment', databaseId: 'apt-data' });
const pointer = db.doc('apt_search_v1/active');
const active = (await pointer.get()).data();
if (!active || !/^kapt-\d{8}-[a-f0-9]{12}$/.test(active.revision)) throw Error('Invalid active Apt directory');
const scope = (revision: string) => db.collection('apt_search_seeds_v1').doc(revision).collection('apt_complexes_v1');
const snapshot = await scope(active.revision).get();
if (snapshot.size !== active.count) throw Error('Apt directory count mismatch');
const verified = new Set(snapshot.docs.map(doc => doc.id));
if ([...Object.keys(terrain), ...Object.keys(walks)].some(id => !verified.has(id))) throw Error('Evidence references an unknown complex');

const changes = { terrain: 0, station: 0, school: 0 };
const regions: Record<string, { terrain: number; station: number; school: number }> = {};
const rows = snapshot.docs.map(doc => {
  const row = doc.data() as Complex;
  const grades = [...row.grades];
  const local = regions[row.region] ??= { terrain: 0, station: 0, school: 0 };
  const ground = terrain[row.id];
  if (ground && grades[4].grade === null && valid(ground.relief) && ground.relief >= 0 &&
      ground.relief <= 150 && Number.isInteger(ground.samples) && ground.samples >= 30 && ground.source === dem) {
    const rating = score(ground.relief, [5, 10, 20, 35]);
    grades[4] = { grade: rating, label: '추정 · 단지 주변 표면고도차 ' + ground.relief + 'mm'.slice(1) + ' · © OpenStreetMap contributors · Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved', source: dem };
    changes.terrain++; local.terrain++;
  }
  const station = walks[row.id]?.station;
  if (station && grades[1].grade === null && station.method === 'osm_network' && station.source === osm &&
      valid(station.meters) && station.meters > 0 && station.meters <= 2650 && station.name.trim()) {
    grades[1] = { grade: score(station.meters, [300, 500, 750, 1000]), source: osm,
      label: '추정 · ' + station.name + ' · 공개 보행망 ' + station.meters.toLocaleString('ko-KR') + 'm · © OpenStreetMap contributors' };
    changes.station++; local.station++;
  }
  const school = walks[row.id]?.school;
  if (school && grades[5].grade === null && school.source === schoolSource && typeof school.name === 'string' &&
      school.name.trim() && (!grades[5].label || grades[5].source === schoolSource)) {
    if (grades[5].label !== school.name) { changes.school++; local.school++; }
    grades[5] = { grade: null, label: school.name, source: schoolSource, pending: '통학로 차도 횡단 횟수·차선 수 확인 필요' };
  }
  return { ...row, grades };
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
