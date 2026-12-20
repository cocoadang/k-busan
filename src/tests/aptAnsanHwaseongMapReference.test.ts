import assert from 'node:assert/strict';
import test from 'node:test';
import evidence from '../housing/aptAnsanHwaseongMapReference.20261220.odbl.json';
import { reviewedAnsanHwaseongMapReference } from '../housing/aptAnsanHwaseongMapReference';

test('only the exact reviewed Ansan and Hwaseong identity gets an attributed display boundary', () => {
  assert.equal(Object.keys(evidence.complexes).length, 5);
  assert.equal(evidence.licence, 'ODbL-1.0');
  for (const [id, row] of Object.entries(evidence.complexes)) {
    const complex = { ...row, id, grades: [7, 4, 10, 5, 9, 8] };
    const outline = reviewedAnsanHwaseongMapReference(complex);
    assert.match(row.source, /^https:\/\/www\.openstreetmap\.org\/way\/\d+$/);
    assert.ok(Number.isInteger(row.wayVersion) && row.wayVersion > 0);
    assert.equal(outline?.outlineSource, 'osm');
    assert.equal(outline?.outlineReference, row.source);
    assert.deepEqual(outline?.outline, row.outline);
    assert.deepEqual(Object.keys(outline!).sort(), ['outline','outlineReference','outlineSource']);
    assert.deepEqual(complex.grades, [7, 4, 10, 5, 9, 8]);
    assert.match(row.identityEvidence, /^https:\/\//);
    assert.equal(reviewedAnsanHwaseongMapReference({ ...complex, parcel: '9999-999' }), undefined);
    assert.deepEqual(row.outline[0][0][0],row.outline[0][0].at(-1));
    assert.equal(reviewedAnsanHwaseongMapReference({ ...complex, homes: complex.homes + 1 }), undefined);
    assert.equal(reviewedAnsanHwaseongMapReference({ ...complex, coordinates: [...complex.coordinates].reverse() }), undefined);
  }
  assert.equal(reviewedAnsanHwaseongMapReference({ ...evidence.complexes.A42672901, id: 'A42514202' }), undefined);
});
