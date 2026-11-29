import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptLocationEvidence } from '../housing/aptLocationEvidence';

test('location evidence joins by K-apt ID and grades a documented walking path and terrain', () => {
  const missing = Array.from({ length: 6 }, () => ({ grade: null }));
  const grades = applyAptLocationEvidence('A10023043', missing);
  assert.deepEqual(grades.map(metric => metric.grade), [null, 3, null, null, 4, null]);
  assert.match(grades[5].label ?? '', /서울잠원초등학교.*1,241m/);
  assert.match(grades[5].pending ?? '', /횡단/);
  assert.equal(applyAptLocationEvidence('A10025010', missing)[5].grade, 5);
  assert.equal(applyAptLocationEvidence('other', missing)[1].grade, null);
  assert.equal(missing[1].grade, null);
});
