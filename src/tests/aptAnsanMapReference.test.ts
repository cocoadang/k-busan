import assert from 'node:assert/strict';
import test from 'node:test';
import evidence from '../housing/aptAnsanMapReference.20261220.odbl.json';
import { reviewedAnsanMapReference } from '../housing/aptAnsanMapReference';

test('only the exact reviewed Ansan identity gets an attributed display boundary', () => {
  assert.equal(Object.keys(evidence.complexes).length, 11);
  assert.equal(evidence.licence, 'ODbL-1.0');
  for (const [id, row] of Object.entries(evidence.complexes)) {
    const complex = { ...row, id, grades: [7, 4, 10, 5, 9, 8] };
    const outline = reviewedAnsanMapReference(complex);
    assert.match(row.source, /^https:\/\/www\.openstreetmap\.org\/way\/\d+$/);
    assert.ok(Number.isInteger(row.wayVersion) && row.wayVersion > 0);
    assert.equal(outline?.outlineSource, 'osm');
    assert.equal(outline?.outlineReference, row.source);
    assert.deepEqual(outline?.outline, row.outline);
    assert.deepEqual(Object.keys(outline!).sort(), ['outline','outlineReference','outlineSource']);
    assert.deepEqual(complex.grades, [7, 4, 10, 5, 9, 8]);
    assert.equal(reviewedAnsanMapReference({ ...complex, parcel: '1-0' }), undefined);
    assert.equal(reviewedAnsanMapReference({ ...complex, homes: complex.homes + 1 }), undefined);
    assert.equal(reviewedAnsanMapReference({ ...complex, coordinates: [...complex.coordinates].reverse() }), undefined);
  }
  assert.equal(reviewedAnsanMapReference({ ...evidence.complexes.A42621003, id: 'A42514202' }), undefined);
});
