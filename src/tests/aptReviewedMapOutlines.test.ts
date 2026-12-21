import { verifiedAptBatchBoundary, verifiedAptBatchReferenceBoundary } from '../housing/aptBatchMapBoundaries';
import assert from 'node:assert/strict';
import test from 'node:test';
import { aptOutlineLabelPoint, type AptOutline } from '../housing/aptComplexOutline';
import expansion from '../housing/aptGyeonggiCatalog.json';
import newTierOutlines from '../housing/apt-map-outlines/tier-review-dec21-outlines.json';
import { reviewedAptMapOutline, reviewedAptTierReferenceOutline } from '../housing/aptReviewedMapOutlines';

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

test('new Gyeonggi outline supplements use address-matched, closed residential geometry', () => {
  const examples = [
    ['A10023717', '675072217'],
    ['A10024611', '808999873'],
  ];
  for (const [id, osmWay] of examples) {
    const result = reviewedAptMapOutline(id);
    assert.equal(result?.outlineSource, 'osm');
    assert.equal(result?.outlineReference, `https://www.openstreetmap.org/way/${osmWay}`);
    assert.ok(result?.outline.length);
    for (const part of result.outline) for (const ring of part) {
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1));
    }
  }
  // One block of a multi-block complex is not the complex's outline.
  assert.equal(reviewedAptMapOutline('A44277306'), undefined);
});

test('Apgujeong Misung phase 2 is matched separately without creating a market link', () => {
  const entry = reviewedAptTierReferenceOutline('압구정', { name: '미성2차', coordinates: [37.52357, 127.01943] });
  assert.equal(entry?.outlineReference,'https://www.data.go.kr/data/15045882/fileData.do');
  assert.equal(entry?.outlineSource,'vworld');
  assert.equal(entry?.outline.length,2);
  const ring = entry?.outline[0][0];
  assert.ok(ring && ring.length > 4);
  assert.deepEqual(ring[0],ring.at(-1));
  assert.ok(!('id' in entry!));
  assert.equal(reviewedAptTierReferenceOutline('압구정',{ name: '미성1차', coordinates: [37.52357, 127.01943] }),undefined);
  assert.equal(reviewedAptTierReferenceOutline('압구정',{ name: '미성2차', coordinates: [37.532, 127.022] }),undefined);
  assert.equal(reviewedAptTierReferenceOutline('다른 생활권',{ name: '미성2차', coordinates: [37.52357, 127.01943] }),undefined);
});

test('map label center stays inside its actual complex, including concave and multi-part sites', () => {
  const square = [[0,0],[0,4],[4,4],[4,0],[0,0]] as AptOutline[number][number];
  assert.deepEqual(aptOutlineLabelPoint([[square]]),[2,2]);
  const courtyard = [[1,1],[1,3],[3,3],[3,1],[1,1]] as AptOutline[number][number];
  const holeSafe = aptOutlineLabelPoint([[square,courtyard]])!;
  assert.ok(holeSafe[0] < 1 || holeSafe[0] > 3 || holeSafe[1] < 1 || holeSafe[1] > 3);
  const annex = [[8,8],[8,9],[9,9],[9,8],[8,8]] as AptOutline[number][number];
  assert.deepEqual(aptOutlineLabelPoint([[annex],[square]]),[2,2]);
  const concave = [[0,0],[0,4],[1,4],[1,1],[4,1],[4,0],[0,0]] as AptOutline[number][number];
  const inside = aptOutlineLabelPoint([[concave]])!;
  assert.ok(inside.every(v=>v>0 && v<4) && (inside[0]<1 || inside[1]<1));
  assert.equal(aptOutlineLabelPoint([]),undefined);
});

test('verified Gyeonggi cadastral and coordinate-gated tier outlines retain their own provenance', () => {
  const gypsum = verifiedAptBatchBoundary('A10027517');
  assert.equal(gypsum?.outlineSource,'vworld');
  assert.ok(gypsum?.outline.length);
  const jamwon = verifiedAptBatchReferenceBoundary('잠원','신반포자이',[37.510878519,127.008290077]);
  assert.equal(jamwon?.outlineReference,'https://www.openstreetmap.org/way/414371716');
  assert.equal(verifiedAptBatchReferenceBoundary('잠원','신반포자이',[37.520878519,127.008290077]),undefined);
  assert.equal(verifiedAptBatchReferenceBoundary('반포','신반포자이',[37.510878519,127.008290077]),undefined);
});


test('verified station representative outlines are attributed and guarded by identity', () => {
  const siheungSources = ['766597701', '1073232816', '1072940369'];
  const siheungEntries = Object.entries(newTierOutlines).filter(([key]) => key.startsWith('시흥능곡역|'));
  assert.deepEqual(siheungEntries.map(([, entry]) => entry.references[0].split('/').at(-1)), siheungSources);
  for (const [key, entry] of Object.entries(newTierOutlines)) {
    const [area, name] = key.split('|');
    const identity = {name, homes:entry.homes, coordinates:entry.anchor as [number,number]};
    const mapped = reviewedAptTierReferenceOutline(area, identity);
    assert.ok(mapped, key);
    assert.equal(mapped.outlineSource, 'osm');
    assert.equal(mapped.outlineReference, entry.references[0]);
    assert.equal(reviewedAptTierReferenceOutline(area, {...identity, homes:identity.homes + 1}), undefined);
    assert.equal(reviewedAptTierReferenceOutline(area, {...identity, coordinates:[identity.coordinates[0]+.001, identity.coordinates[1]]}), undefined);
    for (const part of mapped.outline) for (const ring of part) {
      assert.ok(ring.length >= 4, key);
      assert.deepEqual(ring[0], ring.at(-1), key);
    }
    if ('id' in entry) assert.deepEqual(reviewedAptMapOutline(entry.id)?.outline, mapped.outline, key);
  }
});
