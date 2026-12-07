import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAptLocationEvidence } from '../housing/aptLocationEvidence';

test('location evidence joins by K-apt ID and scores measured distances provisionally and keeps missing distances pending', () => {
  const missing = Array.from({ length: 6 }, () => ({ grade: null }));
  const grades = applyAptLocationEvidence('A10023043', missing);
  assert.deepEqual(grades.map(metric => metric.grade), [null, 3, null, null, 4, 1]);
  assert.match(grades[5].label ?? '', /서울잠원초등학교.*1,241m/);
  assert.match(grades[5].label ?? '', /거리 기준 추정.*횡단 미확인/);
  assert.match(grades[1].label ?? '', /680m/);
  assert.match(grades[1].label ?? '', /거리 기준 추정.*출입구 미확인/);
  const arteon = applyAptLocationEvidence('A10025010', missing)[5];
  assert.equal(arteon.grade, 4);
  assert.match(arteon.label ?? '', /서울고현초등학교.*305m/);
  assert.match(arteon.label ?? '', /거리 기준 추정.*횡단 미확인/);
  const verified = missing.map((value, index) => index === 1 ? { grade: 2 } : value);
  assert.equal(applyAptLocationEvidence('A10023043', verified)[1].grade, 2);
  assert.equal(applyAptLocationEvidence('other', missing)[1].grade, null);
  assert.equal(missing[1].grade, null);
});


test('reclassifies only unsupported scores previously stored in the Apt seed', () => {
  const input: Parameters<typeof applyAptLocationEvidence>[1] = Array.from({ length: 6 }, () => ({grade: null}));
  input[1] = { grade: 4, label: '자료의 단지 기준점 → 상일동역 · 도보 326m', source: 'https://imjangmap.co.kr/apt/A10025010' };
  input[5] = { grade: 5, label: '서울고현초등학교 · 도보 305m · 공개 입주민 후기에서 확인한 단지 내 통학로',
    source: 'https://www.geummaecatch.com/complex/119341/review' };
  const repaired = applyAptLocationEvidence('A10025010', input);
  assert.equal(repaired[1].grade, 4);
  assert.match(repaired[1].label ?? '', /거리 기준 추정.*출입구 미확인/);
  assert.equal(repaired[5].grade, 4);
  assert.match(repaired[5].label ?? '', /거리 기준 추정.*횡단 미확인/);
  assert.deepEqual(applyAptLocationEvidence('A10025010', repaired), repaired);
  assert.deepEqual(input.map(x => x.grade), [null, 4, null, null, null, 5]);
  const independent = input.map(x => ({...x, source: 'https://example.test/independent-evidence'}));
  assert.equal(applyAptLocationEvidence('A10025010', independent)[1].grade, 4);
  assert.equal(applyAptLocationEvidence('A10025010', independent)[5].grade, 5);
});
