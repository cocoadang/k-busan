import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { aptCatalogSchoolBoundaryGrade, type AptCatalogMapExtras } from '../housing/aptCatalogMapDetails';

test('catalog map details provide authoritative marker coordinates and bounded school scores', () => {
  const all = new Map<string,AptCatalogMapExtras>();
  for (const h of '0123456789abcdef') {
    const rows = JSON.parse(readFileSync('public/apt-catalog-map-details/20261208/'+h+'.json','utf-8')) as Record<string,AptCatalogMapExtras>;
    for (const [id,row] of Object.entries(rows)) {
      assert.equal(id[0],h);
      assert.ok(!all.has(id));
      assert.ok(row[0][0]>=36.8 && row[0][0]<38.3 && row[0][1]>126.4 && row[0][1]<128);
      if (row[1]) assert.ok(aptCatalogSchoolBoundaryGrade(row[1]));
      if (row[2]) {
        assert.equal(row[1],null);
        assert.match(row[2], /초등학교/);
      }
      all.set(id,row);
    }
  }
  assert.equal(all.size,5304);
  assert.equal([...all.values()].filter(row=>row[2]).length,881);
  assert.equal(all.get('0acd6ec38d5a4933aea1b79c')?.[2],'서울명원초등학교');
  assert.equal([...all.values()].filter(row=>row[1]).length,3285);
  assert.deepEqual(all.get('1e919067ebbcf599f1e6c236')?.slice(1),[null,'서당초등학교']);
  assert.deepEqual(all.get('369cafb253a99731a0156f53')?.slice(1),[null,'서울북성초등학교']);
  assert.equal(all.get('3eb342de667d836b8744596a')?.[3]?.[0],'2027년 2월');
  const pentas = all.get('616a8a87bb1ef080361b1664')?.[1];
  assert.ok(pentas);
  assert.deepEqual(pentas.slice(0, 2), ['서울반포초등학교', 106]);
  assert.equal(aptCatalogSchoolBoundaryGrade(pentas)?.score, 8);
  const known = all.get('a41fc8a631f3a070abd90593')?.[1];
  assert.ok(known);
  const fallback = aptCatalogSchoolBoundaryGrade(known);
  assert.equal(fallback?.score,8);
  assert.ok(fallback?.label?.includes('서울선사초'));
  assert.equal(aptCatalogSchoolBoundaryGrade(['학교',0,'https://www.openstreetmap.org/way/124'])?.score,8);
  assert.equal(aptCatalogSchoolBoundaryGrade(['미확인',0,'https://example.com']),undefined);

  for (const [id, name, metres, score] of [
    ['1f68c409956c39c48543032f', '서울대영초등학교', 193.03, 8],
    ['d0e9a13aa3704e1e08bcc048', '서울문창초등학교', 677.56, 2],
    ['3b7333936d310ae4273acd33', '서울문창초등학교', 443.64, 4],
    ['f7ca9356bb861c72f4bb46be', '서울대길초등학교', 12.63, 8],
  ] as const) {
    const school = all.get(id)?.[1];
    assert.ok(school, id);
    assert.deepEqual(school.slice(0, 2), [name, metres], id);
    assert.equal(aptCatalogSchoolBoundaryGrade(school)?.score, score, id);
  }
  const sharedSite = all.get('1f68c409956c39c48543032f')?.[1];
  assert.ok(sharedSite);
  assert.equal(sharedSite[3], 'shared-school-site');
  assert.match(aptCatalogSchoolBoundaryGrade(sharedSite)?.label ?? '', /^서울대영초등학교 · 공동 학교부지 경계 /);
});
