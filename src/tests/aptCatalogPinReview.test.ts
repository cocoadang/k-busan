import assert from 'node:assert/strict';
import test from 'node:test';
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
    assert.ok(Math.abs(stationMetres / distance(pin.point, rail[6] as number[]) - 1) < 0.01, id);
    const grade = reviewedCatalogSchoolGrade(id)!;
    assert.equal(grade.source, pin.assignmentSource, id);
    assert.ok(grade.label!.startsWith(pin.school), id);
    assert.equal(grade.distanceBasis, 'center', id);
    assert.ok(Math.abs(grade.schoolDistanceMetres! / distance(pin.point, pin.schoolPoint) - 1) < 0.01, id);
    assert.deepEqual(school[1][0].slice(0, 2), [pin.schoolId, pin.school]);
    assert.equal(grade.schoolProximity, undefined, id);
  }
});
