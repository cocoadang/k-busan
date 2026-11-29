import assert from 'node:assert/strict';
import test from 'node:test';
import { projectAptHistoryMonth } from '../housing/aptIndependentSearch';

test('Apt history uses saved summaries only for months without a complete Apt collection', () => {
  const id = 'A42703002';
  const seed: [string, number, number, number][] = [['2026-10-05', 59.9, 140000, 8], ['2026-11-01', 59.9, 150000, 9]];
  const report = { lawd: '41290', month: '202610', salesJson: '{}', fetchedAt: '2026-11-29T09:00:00Z', unresolved: [] as string[] };
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed), { rows: [seed[0]], complete: false });
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed, report), { rows: [], complete: true });
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed, { ...report, unresolved: [id] }), { rows: [seed[0]], complete: false });
});
