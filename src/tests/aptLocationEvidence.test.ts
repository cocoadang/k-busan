import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptLocationEvidence } from '../housing/aptLocationEvidence';

test('location evidence joins by K-apt ID and keeps unverified grade inputs pending', () => {
  const missing = Array.from({ length: 6 }, () => ({ grade: null }));
  const grades = applyAptLocationEvidence('A10023043', missing);
  assert.deepEqual(grades.map(metric => metric.grade), [null, null, null, null, 4, null]);
  assert.match(grades[5].label ?? '', /서울잠원초등학교.*1,241m/);
  assert.match(grades[5].pending ?? '', /횡단/);
  assert.match(grades[1].label ?? '', /680m/);
  assert.match(grades[1].pending ?? '', /네이버지도/);
  const arteon = applyAptLocationEvidence('A10025010', missing)[5];
  assert.equal(arteon.grade, null);
  assert.match(arteon.label ?? '', /서울고현초등학교.*305m/);
  assert.match(arteon.pending ?? '', /횡단/);
  const verified = missing.map((value, index) => index === 1 ? { grade: 2 } : value);
  assert.equal(applyAptLocationEvidence('A10023043', verified)[1].grade, 2);
  assert.equal(applyAptLocationEvidence('other', missing)[1].grade, null);
  assert.equal(missing[1].grade, null);
});
