import assert from 'node:assert/strict';
import test from 'node:test';
import expansion from '../housing/aptGyeonggiCatalog.json';
import { reviewedAptMapOutline } from '../housing/aptReviewedMapOutlines';

test('Gwangmyeong directory polygons cover Haan, Cheolsan and Gwangmyeong without a live map query', () => {
  const rows = expansion.complexes.filter(row => row.lawd === '41210');
  assert.equal(rows.length, 38);
  for (const row of rows) {
    const item = reviewedAptMapOutline(row.id);
    assert.ok(item?.outline.length, row.name);
    assert.equal(item.outlineSource, 'osm');
    assert.match(item.outlineReference, /^https:\/\/www\.openstreetmap\.org\/(way|relation)\/\d+$/);
    for (const polygon of item.outline) {
      assert.ok(polygon.length);
      for (const ring of polygon) {
        assert.ok(ring.length >= 4);
        assert.deepEqual(ring[0], ring.at(-1));
        assert.ok(ring.every(([lat, lon]) => lat > 37.40 && lat < 37.51 && lon > 126.83 && lon < 126.91));
      }
    }
  }
  assert.equal(reviewedAptMapOutline('A10020862')?.outline.length, 2);
  assert.equal(reviewedAptMapOutline('A10020329')?.outline.length, 3);
  assert.equal(reviewedAptMapOutline('A42383806')?.outline[0].length, 2);
  assert.equal(reviewedAptMapOutline('A00000000'), undefined);
});

test('shown Bucheon example and verified multi-part complexes have saved source outlines', () => {
  for (const [id, parts] of [['A42270608', 1], ['A10023362', 4], ['A42081209', 3]] as const) {
    const result = reviewedAptMapOutline(id);
    assert.ok(result, id);
    assert.equal(result.outline.length, parts, id);
    assert.equal(result.outlineSource, 'osm');
  }
});
