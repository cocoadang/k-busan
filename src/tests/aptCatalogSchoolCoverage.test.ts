import assert from 'node:assert/strict';
import test from 'node:test';
import records from '../housing/aptCatalogSchoolCoverage.20261222.odbl.json';
import addressCoverage from '../housing/aptCatalogAddressCoverage.json';
import tierCoverage from '../housing/aptCatalogTierAddressCoverage.json';
import seoulCoverage from '../housing/aptCatalogSeoulAddressCoverage.json';
import rechecked from '../housing/aptCatalogRecheckedAddressCoverage.json';
import parcelReview from '../housing/aptCatalogParcelAddressCoverage.json';
import { reviewedCatalogSchoolGrade } from '../housing/aptCatalogSchoolCoverage';

test('catalogue school distances cover corrected addresses, without replacing earlier individual reviews', () => {
  for (const id of Object.keys({...addressCoverage, ...tierCoverage, ...seoulCoverage, ...rechecked, ...parcelReview})) {
    assert.ok(reviewedCatalogSchoolGrade(id),id);
  }
  for (const id of ['catalog-1f68c409956c39c48543032f', 'catalog-f7ca9356bb861c72f4bb46be',
    'catalog-d0e9a13aa3704e1e08bcc048', 'catalog-3b7333936d310ae4273acd33', '__proto__']) {
    assert.equal(reviewedCatalogSchoolGrade(id),undefined,id);
  }
});

test('all supplemental school scores retain the closest zone option and disclose missing evidence', () => {
  const rows = records.rows as unknown as Record<string, [string[], [string,string,number,string,string|null][]]>;
  let assumed = 0;
  let joint = 0;
  let close = 0;
  for (const [id,[zones, candidates]] of Object.entries(rows)) {
    const grade = reviewedCatalogSchoolGrade(id);
    assert.ok(grade,id);
    assert.ok(typeof grade.score==='number' && grade.score >= 0 && grade.score <= 10,id);
    const [,name,metres,method] = candidates[0];
    assert.equal(grade.schoolDistanceMetres,Math.min(...candidates.map(o=>o[2])),id);
    assert.ok(grade.label?.startsWith(name),id);
    assert.equal(grade.crossings,undefined,id);
    assert.notEqual(grade.distanceBasis,'walk',id);
    if (!zones.length) {
      assumed++;
      assert.equal(grade.schoolDistanceReference,'nearby-school',id);
      assert.match(grade.label!,/인근 학교 추정/,id);
    } else if (candidates.length > 1) {
      joint++;
      assert.equal(grade.schoolDistanceReference,'nearest-in-zone-options',id);
    }
    if (method === 'boundary' && metres < 10) {
      close++;
      assert.equal(grade.score,metres <= 5 ? 10 : 9,id);
    } else {
      assert.ok(grade.score <= 8,id);
    }
  }
  assert.ok(assumed > 0 && joint > 0 && close > 0);
});

test('the retired Cheonbo ID in KOIES maps to the active named school for both Yangju sites', () => {
  for (const id of ['catalog-454986b893e8bd502a8476d0','catalog-d7d9286ba060c39c939276f9']) {
    const grade = reviewedCatalogSchoolGrade(id);
    assert.ok(grade);
    assert.match(grade.label!,/^천보초등학교 · /);
    assert.notEqual(grade.schoolDistanceReference,'nearby-school');
  }
});
