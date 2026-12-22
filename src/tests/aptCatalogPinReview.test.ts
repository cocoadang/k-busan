import assert from 'node:assert/strict';
import test from 'node:test';
import sites from '../housing/apt-map-outlines/map-coverage-20261222.json';
import pins from '../housing/aptCatalogPinReview.20261222.json';
import inventory from '../../public/apt-catalog-points/20261209.json';
import addresses from '../housing/aptCatalogRecheckedAddressCoverage.json';
import stations from '../housing/aptCatalogStationCoverage.20261222.odbl.json';
import schools from '../housing/aptCatalogSchoolCoverage.20261222.odbl.json';
import { reviewedCatalogSchoolGrade } from '../housing/aptCatalogSchoolCoverage';
import { reviewedCatalogStationGrade } from '../housing/aptCatalogStationCoverage';

function distance([lat, lng]: number[], [y, x]: number[]) {
  return Math.hypot((lat-y)*111000, (lng-x)*111320*Math.cos(lat*Math.PI/180));
}

// Independent local-plane approximation of the nearest point on any segment.
function boundaryDistance([y, x]: number[], polygons: number[][][][]) {
  const scale = 111320 * Math.cos(y * Math.PI / 180);
  let nearest = Infinity;
  for (const polygon of polygons) for (const ring of polygon) {
    for (let i = 1; i < ring.length; ++i) {
      const a = (ring[i-1][1] - x) * scale, b = (ring[i-1][0] - y) * 111000;
      const dx = (ring[i][1] - x) * scale - a, dy = (ring[i][0] - y) * 111000 - b;
      const t = Math.min(1, Math.max(0, -(a * dx + b * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(a + t * dx, b + t * dy));
    }
  }
  return nearest;
}

test('corrected apartment pins, point inventory, school and rail refer to the same site', () => {
  for (const [id, pin] of Object.entries(pins.records)) {
    const marker = (inventory.points as Record<string, unknown[]>)[id];
    const address = (addresses as Record<string, {coordinates: number[]}>)[id];
    assert.deepEqual(marker ? marker.slice(1,3) : address.coordinates, pin.point, id);
    if (marker) assert.equal(marker[5], pin.school, id);
    const rail = (stations.records as unknown as Record<string, unknown[]>)[id];
    const school = (schools.rows as unknown as Record<string, [string[], unknown[][]]>)[id];
    assert.deepEqual(rail[5], pin.point, id);
    assert.ok(distance(pin.previous, pin.point) > 100, id);
    const stationMetres = reviewedCatalogStationGrade(id)!.stationDistanceMetres!;
    const site = sites[id as keyof typeof pins.records];
    assert.deepEqual(site.identity, { name: pin.name, homes: pin.homes }, id);
    assert.equal(site.source, 'seoul_kras', id);
    assert.deepEqual(site.point, pin.point, id);
    assert.equal(rail[2], 'boundary', id);
    const exit = rail[6] as number[];
    assert.ok(stationMetres < distance(pin.point, exit), id);
    assert.ok(Math.abs(stationMetres / boundaryDistance(exit, site.polygons) - 1) < 0.005, id);
    const grade = reviewedCatalogSchoolGrade(id)!;
    assert.ok(school[0].length, id);
    assert.equal(school[1][0][3], 'boundary', id);
    assert.match(String(school[1][0][4]), /^way\/\d+$/, id);
    assert.equal(grade.source, 'https://www.openstreetmap.org/' + school[1][0][4], id);
    assert.ok(grade.label!.startsWith(pin.school), id);
    assert.equal(grade.distanceBasis, 'boundary', id);
    assert.ok(grade.schoolDistanceMetres! > 0 && grade.schoolDistanceMetres! < distance(pin.point, pin.schoolPoint), id);
    assert.deepEqual(school[1][0].slice(0, 2), [pin.schoolId, pin.school]);
    assert.equal(grade.schoolProximity, undefined, id);
  }
});
