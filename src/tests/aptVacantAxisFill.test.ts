import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fetchCatalogAptHexAccess, hexAccessGrade, type AptHexAccess } from '../housing/aptHexAccess';
import { scoreAptLocation } from '../housing/aptLocationScores';

const folder = 'public/apt-hex-access/20261209/';
const fill = JSON.parse(readFileSync(folder + 'vacant-axis-fill.json', 'utf8')) as Record<string, AptHexAccess>;

test('map access fill supplies only vacant school and station axes with validated distance provenance', () => {
  const baseline = Object.assign({}, ...Array.from('0123456789abcdef', hex =>
    JSON.parse(readFileSync(folder + hex + '.json', 'utf8')))) as Record<string, AptHexAccess>;
  const totals = { station: 0, school: 0 };
  for (const [token, row] of Object.entries(fill)) {
    assert.match(token, /^[a-f0-9]{24}$/);
    for (const axis of ['station', 'school'] as const) {
      const value = row[axis];
      if (!value) continue;
      totals[axis]++;
      assert.equal(baseline[token]?.[axis], undefined);
      assert.equal(value[3], 'boundary');
      assert.ok(value[1] >= (axis === 'school' ? 10 : 0.1));
      const grade = hexAccessGrade(axis, value);
      assert.ok(grade?.source?.startsWith('https://www.openstreetmap.org/'));
      const grades = Array.from({length: 6}, () => ({grade: null}));
      const idx = axis === 'school' ? 5 : 1;
      const scored = scoreAptLocation(grades.map((g,i) => i === idx ? grade : g), 0, null)[idx];
      assert.notEqual(scored.score, null);
      if (axis === 'school') assert.ok(scored.score! <= 8);
    }
  }
  assert.equal(Object.keys(fill).length, 389);
  assert.deepEqual(totals, { station: 6, school: 386 });
});

test('catalog access loading fills a gap without replacing any preexisting metric', async () => {
  const originalFetch = globalThis.fetch;
  const token = '164d8a01c2580a3dd9abdf3c';
  const prior = { station: ['암사 3번 출구', 199, '3396455842', 'walk', 0] } satisfies AptHexAccess;
  try {
    let priorAvailable = false;
    globalThis.fetch = (async (url: string) => new Response(JSON.stringify(url.endsWith('vacant-axis-fill.json')
      ? fill : priorAvailable ? {[token]: prior} : {}))) as typeof fetch;
    assert.deepEqual(await fetchCatalogAptHexAccess('catalog-' + token), fill[token]);
    // The cached shard stays immutable across lookups; use a fresh prefix to verify precedence.
    priorAvailable = true;
    const other = '9ac9aa45354121a7ec9768e8';
    globalThis.fetch = (async () => new Response(JSON.stringify({[other]: prior}))) as typeof fetch;
    assert.deepEqual((await fetchCatalogAptHexAccess('catalog-' + other))?.station, prior.station);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
