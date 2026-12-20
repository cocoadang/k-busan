import assert from 'node:assert/strict';
import test from 'node:test';
import evidence from '../housing/aptAdditionalPajuMapReference.20261220.odbl.json';
import { reviewedAdditionalPajuMapReference } from '../housing/aptAdditionalPajuMapReference';

test('only the exact reviewed Paju identity gets an attributed display boundary', () => {
  assert.equal(Object.keys(evidence.complexes).length, 4);
  assert.equal(evidence.licence, 'ODbL-1.0');
  for (const [id, row] of Object.entries(evidence.complexes)) {
    const complex = { ...row, id, grades: [7, 4, 10, 5, 9, 8] };
    const outline = reviewedAdditionalPajuMapReference(complex);
    assert.match(row.source, /^https:\/\/www\.openstreetmap\.org\/way\/\d+$/);
    assert.ok(Number.isInteger(row.wayVersion) && row.wayVersion > 0);
    assert.equal(outline?.outlineSource, 'osm');
    assert.equal(outline?.outlineReference, row.source);
    assert.deepEqual(outline?.outline, row.outline);
    assert.deepEqual(Object.keys(outline!).sort(), ['outline','outlineReference','outlineSource']);
    assert.deepEqual(complex.grades, [7, 4, 10, 5, 9, 8]);
    assert.match(row.identityEvidence, /^https:\/\//);
    assert.equal(reviewedAdditionalPajuMapReference({ ...complex, parcel: '9999-999' }), undefined);
    assert.deepEqual(row.outline[0][0][0],row.outline[0][0].at(-1));
    assert.equal(reviewedAdditionalPajuMapReference({ ...complex, homes: complex.homes + 1 }), undefined);
    assert.equal(reviewedAdditionalPajuMapReference({ ...complex, coordinates: [...complex.coordinates].reverse() }), undefined);
  }
  assert.equal(reviewedAdditionalPajuMapReference({ ...evidence.complexes.A41383141, id: 'A42514202' }), undefined);
});
