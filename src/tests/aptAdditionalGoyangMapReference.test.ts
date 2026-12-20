import assert from 'node:assert/strict';
import test from 'node:test';
import evidence from '../housing/aptAdditionalGoyangMapReference.20261220.odbl.json';
import { reviewedAdditionalGoyangMapReference } from '../housing/aptAdditionalGoyangMapReference';

test('only the exact reviewed Goyang identity gets an attributed display boundary', () => {
  assert.equal(Object.keys(evidence.complexes).length, 3);
  assert.equal(evidence.licence, 'ODbL-1.0');
  for (const [id, row] of Object.entries(evidence.complexes)) {
    const complex = { ...row, id, grades: [7, 4, 10, 5, 9, 8] };
    const outline = reviewedAdditionalGoyangMapReference(complex);
    assert.match(row.source, /^https:\/\/www\.openstreetmap\.org\/way\/\d+$/);
    assert.ok(Number.isInteger(row.wayVersion) && row.wayVersion > 0);
    assert.equal(outline?.outlineSource, 'osm');
    assert.equal(outline?.outlineReference, row.source);
    assert.deepEqual(outline?.outline, row.outline);
    assert.deepEqual(Object.keys(outline!).sort(), ['outline','outlineReference','outlineSource']);
    assert.deepEqual(complex.grades, [7, 4, 10, 5, 9, 8]);
    assert.match(row.identityEvidence, /^https:\/\//);
    assert.equal(reviewedAdditionalGoyangMapReference({ ...complex, parcel: '9999-999' }), undefined);
    assert.deepEqual(row.outline[0][0][0],row.outline[0][0].at(-1));
    assert.equal(reviewedAdditionalGoyangMapReference({ ...complex, homes: complex.homes + 1 }), undefined);
    assert.equal(reviewedAdditionalGoyangMapReference({ ...complex, coordinates: [...complex.coordinates].reverse() }), undefined);
  }
  assert.equal(reviewedAdditionalGoyangMapReference({ ...evidence.complexes.A10025296, id: 'A41282604' }), undefined);
});
