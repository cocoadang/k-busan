import test from 'node:test';
import assert from 'node:assert/strict';
import review from '../../ops/apt_gis_review_20261222.json';
import records from '../housing/apt-map-outlines/map-coverage-20261222.json';
import chowol from '../housing/apt-map-outlines/chowol-20261222.json';
import type { AptOutline } from '../housing/aptComplexOutline';
import { withAptMapCoverage } from '../housing/aptMapCoverage';
import { aptMapAttribution, aptMapLabelPoint, aptMapReference } from '../housing/aptMapDisplay';
import { aptMascotBoundary } from '../../apps/apt/screens/aptPinWalk';

function inside([y, x]: number[], ring: number[][]) {
  let hit = false;
  for (let i = 1; i < ring.length; ++i) {
    const [a,b] = ring[i-1], [c,d] = ring[i];
    if ((a > y) !== (c > y) && x < b + (y-a)*(d-b)/(c-a)) hit = !hit;
  }
  return hit;
}

const vworld = 'https://www.data.go.kr/data/15083092/fileData.do';

test('reviewed map additions preserve identity, score rows and marker coordinates', () => {
  const totals: Record<string, number> = {};
  for (const [id, { point, source, polygons, reference }] of Object.entries(records)) {
    const identity = (records as unknown as Record<string, { identity?: { name: string; homes: number } }>)[id].identity;
    const original = { id, ...identity, coordinates: point, grades: [{ label: '기존 평지 점수' }] };
    const mapped = withAptMapCoverage(original);
    assert.equal(mapped.coordinates, point, id);
    assert.equal(mapped.grades, original.grades, id);
    assert.deepEqual(Object.keys(original), ['id', ...Object.keys(identity ?? {}), 'coordinates', 'grades']);
    assert.equal(aptMapLabelPoint(mapped), undefined, id);
    assert.equal(aptMapAttribution(mapped).href, reference, id);
    totals[source] = (totals[source] || 0) + 1;
    for (const part of polygons) for (const ring of part) {
      assert.ok(ring.length >= 4, id);
      assert.deepEqual(ring[0], ring.at(-1), id);
      assert.ok(ring.every(([lat,lon]) => lat > 36 && lat < 39 && lon > 125 && lon < 130), id);
    }
    // A multi-building address can have its original marker in a courtyard.
    // Only individually registered building layers allow that exception.
    if (source === 'building_footprints' && identity) {
      if (reference !== vworld) assert.match(reference, /^https:\/\/(smap\.seoul|gris\.gg)\.go\.kr\//);
      assert.ok(polygons.some(([outer]) => outer.some(([y,x]) =>
        Math.hypot((point[0]-y)*111000, (point[1]-x)*89000) < 200)), id);
      const renamed = { ...original, name: identity.name + ' 변경' };
      assert.equal(withAptMapCoverage(renamed), renamed);
    } else {
      assert.ok(polygons.some(([outer,...holes]) => inside(point, outer) && !holes.some(h => inside(point,h))), id);
    }
    if (source === 'kras_parcel' || source === 'building_footprints') {
      assert.ok(!('outline' in mapped) && !('outlineSource' in mapped), id);
      assert.equal(aptMapReference(mapped)?.polygons, polygons, id);
      assert.equal(mapped.mapReference?.source, source, id);
      assert.equal(aptMascotBoundary(mapped.outlineSource), false, id);
      assert.match(aptMapAttribution(mapped).label, source === 'kras_parcel' ? /필지 참고선/ : /건물 윤곽 참고선/);
    } else {
      assert.equal(mapped.outline, polygons, id);
      assert.equal(mapped.outlineSource, source, id);
      assert.equal(aptMapReference(mapped), undefined, id);
      assert.equal(aptMascotBoundary(mapped.outlineSource), true, id);
      assert.match(aptMapAttribution(mapped).label, /단지 경계/);
    }
  }
  assert.deepEqual(totals, { osm: 96, gg_kras: 163, seoul_kras: 176, gg_parcel: 16, seoul_parcel: 31, kras_parcel: 115, building_footprints: 163 });
});

test('mixed-use Seoul sites retain registered households and a single cadastral site', () => {
  const checks = [
    ['catalog-075c189302362a3b8167e29e', 225],
    ['catalog-82b4ca114f54f5e02a02029c', 298],
    ['catalog-3825c0ca3d4e7617cb2c4099', 181],
    ['catalog-09cac0d7c77437c8705da068', 232],
  ] as const;
  for (const [id, homes] of checks) {
    const { point, identity } = records[id];
    assert.equal(identity.homes, homes);
    const row = { id, name: identity.name, homes, coordinates: point, grades: [{ score: 6 }] };
    const result = withAptMapCoverage(row);
    assert.equal(result.outlineSource, 'seoul_parcel');
    assert.equal(result.outline?.length, 1);
    assert.equal(result.grades, row.grades);
    assert.equal(result.mapReference, undefined);
    const changed = { ...row, homes: homes * 2 };
    assert.equal(withAptMapCoverage(changed), changed);
    const existing = { ...row, outline: result.outline, outlineSource: 'gov24' as const };
    assert.equal(withAptMapCoverage(existing), existing);
  }
});

test('VWorld parcel upgrades preserve registered identity, existing boundaries and scores', () => {
  const checks = [
    ['catalog-05682ff82b2d2d7ca7cdac86', 298],
    ['catalog-59c1d07394ffd067f9133028', 125],
  ] as const;
  for (const [id, homes] of checks) {
    const { point, identity } = records[id];
    assert.equal(identity.homes, homes);
    const row = { id, name: identity.name, homes, coordinates: point, grades: [{ score: 6 }] };
    const result = withAptMapCoverage(row);
    assert.equal(result.outlineSource, 'gg_parcel');
    assert.equal(result.outline?.length, 1);
    assert.equal(result.grades, row.grades);
    assert.equal(result.mapReference, undefined);
    const changed = { ...row, homes: homes * 2 };
    assert.equal(withAptMapCoverage(changed), changed);
    const existing = { ...row, outline: result.outline, outlineSource: 'gov24' as const };
    assert.equal(withAptMapCoverage(existing), existing);
  }
});

test('only the reviewed Chowol 1BL ring is replaced and the public road is not bridged', () => {
  const old = { id: 'A10020544', name: '힐스테이트초월역', homes: 1097,
    coordinates: [37.3666342, 127.3006002], outlineSource: 'osm' as const,
    outlineReference: 'https://www.openstreetmap.org/way/1512119139',
    outline: structuredClone(chowol.previous.polygons) as AptOutline, grades: [{ score: 7 }] };
  const next = withAptMapCoverage(old);
  assert.equal(next.outlineSource as string, 'gg_kras');
  assert.equal(next.outline?.length, 2);
  assert.deepEqual(next.outline, chowol.blocks.map(block => block.polygon));
  assert.deepEqual(chowol.blocks.map(block => [block.pnu, block.homes]),
    [['4161025322104010000', 591], ['4161025322104020000', 506]]);
  assert.equal(next.coordinates, old.coordinates);
  assert.equal(next.grades, old.grades);
  assert.equal(aptMapLabelPoint(next), undefined);
  assert.equal(withAptMapCoverage(next), next);
  assert.equal(old.outline.length, 1);
  for (const changed of [
    { ...old, id: 'other' }, { ...old, homes: 591 }, { ...old, name: old.name + '1BL' },
    { ...old, coordinates: [37.3666343, 127.3006002] },
    { ...old, outlineSource: 'gov24' }, { ...old, outlineReference: 'other' },
    { ...old, outline: [old.outline[0], old.outline[0]] }, { ...old, outline: undefined },
    { ...old, mapReference: { source: 'kras_parcel', reference: 'other', polygons: old.outline } },
  ]) assert.equal(withAptMapCoverage(changed), changed);
});

test('a reviewed site is withheld after the apartment name or household count changes', () => {
  const id = 'catalog-03bb4cf869f4dbbab62f5fdb';
  const { point, identity } = records[id];
  const row = { id, coordinates: point, ...identity };
  const mapped = withAptMapCoverage(row);
  assert.equal(mapped.outlineSource, 'seoul_kras');
  assert.equal(aptMapReference(mapped), undefined);
  for (const changed of [
    { ...row, name: '천왕이펜하우스5단지' },
    { ...row, homes: identity.homes + 1 },
    { ...row, coordinates: [point[0] + 0.000001, point[1]] },
    { id, coordinates: point },
  ]) assert.equal(withAptMapCoverage(changed), changed);
});

test('point-only tiles keep their reviewed layer on selection, and an existing site takes priority', () => {
  const id = 'catalog-012acbeebbd7b48dd84eb164';
  const row = { id, catalogTile: true, coordinates: records[id].point };
  const mapped = withAptMapCoverage(row);
  assert.equal(mapped.catalogTile, true);
  assert.equal(aptMapReference(mapped)?.source, 'kras_parcel');
  const siteId = 'catalog-11147600522aa609faa4862d';
  const site = withAptMapCoverage({ ...row, id: siteId, coordinates: records[siteId].point });
  assert.ok(site.outline?.length);
  const verified = { ...row, outline: site.outline, outlineSource: 'gov24' as const };
  assert.equal(withAptMapCoverage(verified), verified);
  assert.equal(aptMapReference({ ...mapped, ...verified }), undefined);
  assert.equal(withAptMapCoverage(mapped), mapped);
});

test('unreviewed identities, corrected locations and withheld shared sites have no overlay', () => {
  for (const row of [
    {id: 'A14207202', coordinates: [37.645, 127.018]},
    {id: 'A14207202'},
    {id: 'catalog-1b02db8ac0a5852855f38999', coordinates: [37.5014488, 126.9517257]},
    {id: 'A44370903', coordinates: [37.26,127.03]},
  ]) assert.equal(withAptMapCoverage(row), row);
});

test('separate STX blocks share a listing, while the rental site in Bulgwang stays separate', () => {
  const stx = records['catalog-2030091e1f73325c2788b26e'];
  assert.equal(stx.identity.homes, 947);
  assert.equal(stx.polygons.length, 2);
  assert.equal(stx.polygons.filter(([outer]) => inside(stx.point, outer)).length, 1);
  const sale = records['catalog-623ac4c9fcb3d366c6b9acca'];
  const rental = records['catalog-fabc75c1d844e7d3cbff91d0'];
  assert.deepEqual([sale.identity.homes, rental.identity.homes], [647, 135]);
  for (const [site, other] of [[sale, rental], [rental, sale]]) {
    assert.ok(!site.polygons.some(([outer,...holes]) =>
      inside(other.point, outer) && !holes.some(hole => inside(other.point, hole))));
  }
});

test('mixed-use counts keep the original register totals separate from residential homes', () => {
  for (const [id, homes, shops, raw] of [
    ['catalog-90e764af603bb657d293f061', 250, 14, 264],
    ['catalog-f9e22b564f36adcf54d62bc6', 261, 35, 296],
  ] as const) {
    const audit = review[id];
    assert.equal(audit.rawSummaryHouseholds, raw);
    assert.equal(audit.unitReview.summaryHouseholds, raw);
    assert.equal(audit.unitReview.nonResidentialUnits, shops);
    assert.ok(!audit.titles.some(b => b.title === audit.unitReview.nonResidentialTitle));
    assert.equal(audit.titles.reduce((sum, b) => sum + b.homes, 0), homes);
    assert.equal(homes + shops, raw);
    const { identity, point, polygons } = records[id];
    const row = { id, ...identity, coordinates: point, grades: [{ score: 9 }] };
    const mapped = withAptMapCoverage(row);
    assert.equal(mapped.homes, homes);
    assert.equal(mapped.grades, row.grades);
    assert.equal(mapped.outline, polygons);
    assert.equal(mapped.outlineSource, 'seoul_parcel');
    assert.equal(aptMapReference(mapped), undefined);
    const wrong = { ...row, homes: raw };
    assert.equal(withAptMapCoverage(wrong), wrong);
    const existing = { ...row, outline: mapped.outline, outlineSource: 'gov24' as const };
    assert.equal(withAptMapCoverage(existing), existing);
  }
});

test('VWorld residential buildings are unique by title and geometry and stay reference-only', () => {
  const seen = new Set<string>();
  const pairs: string[] = [];
  for (const [id, item] of Object.entries(review)) {
    if (item.kind !== 'buildings' || item.buildingSource !== vworld) continue;
    const record = records[id as keyof typeof records];
    if (!('identity' in record)) assert.fail(id);
    const row = { id, ...record.identity, coordinates: record.point, grades: [{ score: 5 }] };
    const mapped = withAptMapCoverage(row);
    assert.equal(mapped.grades, row.grades);
    assert.equal(mapped.outline, undefined);
    assert.equal(aptMapReference(mapped)?.polygons, record.polygons);
    assert.equal(aptMapAttribution(mapped).href, vworld);
    assert.match(aptMapAttribution(mapped).label, /대지 경계 아님 .*GIS건물통합정보/);
    let totalHomes = 0;
    for (const building of item.titles) totalHomes += building.homes;
    assert.equal(totalHomes, row.homes);
    if (row.name.startsWith('중동포도마을')) pairs.push(row.name);
    for (const key of [
      ...item.titles.flatMap(b => [b.title, b.managementNo, 'gisId' in b ? String(b.gisId) : '']),
      ...record.polygons.map(p => JSON.stringify(p)),
    ]) {
      assert.ok(key && !seen.has(key), id);
      seen.add(key);
    }
  }
  assert.deepEqual(pairs.sort(), ['중동포도마을삼보', '중동포도마을영남']);
});
