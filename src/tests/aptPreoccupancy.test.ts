import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AptLocationGrade } from '../housing/aptLocationScores';
import { applyAptPreoccupancyGrade, aptKstMonth, aptPreoccupancyGrade } from '../housing/aptPreoccupancy';

const yongdap = 'catalog-3eb342de667d836b8744596a';
const prestier = 'catalog-a9acbd7896c008a2a0dd54bf';
const unknown = 'catalog-000000000000000000000000';

test('only identified developments with official, still-future occupancy receive freshness ten', () => {
  for (const [id, month] of [[yongdap, '2월'], [prestier, '10월']]) {
    const grade = aptPreoccupancyGrade(id, null, '2026-12');
    assert.equal(grade?.score, 10);
    assert.ok(grade?.label?.includes(month));
    assert.ok(grade?.source?.startsWith('https://xi.co.kr/'));
  }
  assert.equal(aptPreoccupancyGrade(unknown, null, '2026-12'), undefined);
  assert.equal(aptPreoccupancyGrade(yongdap, '2026-11-15', '2026-12'), undefined);
  assert.equal(aptPreoccupancyGrade(yongdap, null, '2027-02'), undefined);
  assert.equal(aptPreoccupancyGrade(prestier, null, '2027-10'), undefined);
  assert.equal(aptPreoccupancyGrade(prestier, null, '2026-10'), undefined);
});

test('preoccupancy is freshness-only and does not override an existing age score', () => {
  const grades: AptLocationGrade[] = Array.from({ length: 6 }, () => ({ grade: null }));
  const added = applyAptPreoccupancyGrade(grades, yongdap, null, '2026-12');
  assert.equal(added[3].score, 10);
  assert.equal(added[1], grades[1]);
  assert.equal(added[5], grades[5]);
  const already = [...grades];
  already[3] = {grade: 1};
  assert.equal(applyAptPreoccupancyGrade(already, yongdap, null, '2026-12'), already);
  assert.equal(aptKstMonth(Date.parse('2027-01-31T15:00:00Z')), '2027-02');
});
