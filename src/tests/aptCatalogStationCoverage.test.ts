import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewedCatalogStationGrade } from '../housing/aptCatalogStationCoverage';
import pinReview from '../housing/aptCatalogPinReview.20261222.json';
import evidence from '../housing/aptCatalogStationCoverage.20261222.odbl.json';
import addresses from '../housing/aptCatalogAddressCoverage.json';
import tierAddresses from '../housing/aptCatalogTierAddressCoverage.json';
import seoulAddresses from '../housing/aptCatalogSeoulAddressCoverage.json';
import rechecked from '../housing/aptCatalogRecheckedAddressCoverage.json';
import parcelReview from '../housing/aptCatalogParcelAddressCoverage.json';
import { scoreAptLocation, scoreAptStationDistance } from '../housing/aptLocationScores';

test('station supplement uses recorded coordinates and the common distance scale', () => {
  const basis = new Set();
  for (const [id, row] of Object.entries(evidence.records)) {
    const grade = reviewedCatalogStationGrade(id);
    assert.ok(grade, id);
    const metres = grade.stationDistanceMetres!;
    assert.equal(metres, row[1]);
    assert.equal(grade.score, scoreAptStationDistance(metres));
    assert.equal(grade.distanceBasis, row[2]);
    basis.add(grade.distanceBasis);
    assert.match(grade.label!, /직선거리/);
    assert.doesNotMatch(grade.label!, /보행망|도보망/);
    assert.ok(grade.label!.includes(row[2] === 'boundary' ? '단지 외곽선' : '단지 기준점'));
    if (row[4] === 'osm-relation-13389684') {
      assert.equal(row[0], '차량기지임시승강장');
      assert.equal(row[3], 'L41U1');
      assert.equal(row[7], 9213371204);
      assert.equal(grade.stationOfficialReference, 'https://www.ulrt.co.kr/doc/contents/information/time.php');
      assert.match(grade.label!, /^차량기지임시승강장 출입구/);
    } else {
      assert.match(grade.stationOfficialReference!, /^https:\/\/data\.kric\.go\.kr\//);
    }
    assert.equal(grade.source, 'https://www.openstreetmap.org/node/' + row[7] + '/history/' + row[8]);
    const [a, b] = row[5] as number[];
    const [c, d] = row[6] as number[];
    const pointMetres = Math.hypot((a - c) * 111000, (b - d) * 111320 * Math.cos(a * Math.PI / 180));
    assert.ok(metres <= pointMetres * 1.01, id);
    if (grade.distanceBasis === 'center') assert.ok(metres >= pointMetres * .99, id);
    const empty = { grade: null };
    assert.equal(scoreAptLocation([empty, grade, empty, empty, empty, empty], 0, null)[1].score, grade.score);
  }
  assert.deepEqual(basis, new Set(['boundary', 'center']));
});

test('newly reviewed addresses use the same coordinates as the station measurements', () => {
  for (const source of [addresses, tierAddresses, seoulAddresses, rechecked, parcelReview]) {
    for (const [id, row] of Object.entries(source)) {
      const measurement = evidence.records[id as keyof typeof evidence.records];
      assert.ok(measurement, id);
      assert.deepEqual(measurement[5], row.coordinates, id);
      if (!('outline' in row)) {
        assert.equal(measurement[2], Object.hasOwn(pinReview.records, id) ? 'boundary' : 'center', id);
      }
    }
  }
});

test('station identity exceptions are resolved without assigning a default value', () => {
  const yangwon = reviewedCatalogStationGrade('catalog-76d7cef7e5dfb96625f97c4f');
  assert.match(yangwon?.label ?? '', /^양원역 /);
  for (const id of ['catalog-50e74c41ad5c8fe6a84f3b7d', 'catalog-6ca652c96ffd9a53895b5afa']) {
    assert.match(reviewedCatalogStationGrade(id)?.label ?? '', /^연천역 출입구 /);
  }
  for (const id of ['unknown', 'constructor', 'toString', '__proto__']) {
    assert.equal(reviewedCatalogStationGrade(id), undefined);
  }
});
