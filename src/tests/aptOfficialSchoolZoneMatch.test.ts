import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApartmentSearchResultCard, RepresentativeSchoolDetail, SchoolEnrollmentNote, type Complex } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { aptOfficialSchoolZoneMatch } from '../housing/aptOfficialSchoolZoneMatch';
import { aptSchoolEnrollmentNotice } from '../housing/aptSchoolEnrollmentNotice';
import data from '../housing/aptOfficialSchoolZoneMatch.20260920.json';
import { findAptMatches } from '../housing/aptSearchMatches';

const single = { id: 'A10020039', lawd: '41370', parcel: '397-0', homes: 1030 };
const split = { id: 'A10020329', lawd: '41210', parcel: '9-8', homes: 3585 };

test('the 2026 geometry cohort has exact active single and split outputs with no route data', () => {
  assert.equal(Object.keys(data.complexes).length, 559);
  const solo = aptOfficialSchoolZoneMatch(single);
  const dual = aptOfficialSchoolZoneMatch(split);
  assert.equal(solo?.coverage, 'single-zone');
  assert.equal(dual?.coverage, 'split-zone');
  assert.deepEqual(solo?.zones, [{ schoolId: 'B000023744', name: '마루초등학교', zoneId: 'Z000106495' }]);
  assert.deepEqual(dual?.zones.map(zone => zone.zoneId), ['Z000102055', 'Z000102056']);
  for (const status of [solo, dual]) {
    assert.equal(status?.edition, '2026-09-20');
    assert.equal(status?.schoolIdentityEdition, '2026-10-01');
    assert.equal(status?.method, 'full-compound-gis-overlap');
    assert.ok(!Object.hasOwn(status!, 'distance') && !Object.hasOwn(status!, 'score'));
  }
  assert.equal(aptOfficialSchoolZoneMatch({ ...single, lawd: '41371' }), undefined);
  assert.equal(aptOfficialSchoolZoneMatch({ ...single, parcel: '' }), undefined);
  assert.equal(aptOfficialSchoolZoneMatch({ ...single, homes: 1029 }), undefined);
  for (const excluded of ['A10023519', 'A10023160', 'A13176901', 'A10020620', 'A10020038', 'A10025188', 'A10025263'])
    assert.equal(Object.hasOwn(data.complexes, excluded), false, excluded);
});

test('the finder keeps school scoring while the map alone shows dated assignment and one distance', () => {
  for (const id of [single, split]) {
    const reviewed = aptOfficialSchoolZoneMatch(id);
    const grade = { grade: 5, score: 8, label: (id === split ? '광명동초등학교' : '마루초등학교') + ' · 지도 경계 최단 직선거리 123m' };
    const complex: Complex = { id: id.id, name: '검증 단지', dong: '', district: '', region: '', address: '',
      homes: id.homes, reviewedSchoolAssignment: reviewed, grades: [...Array.from({ length: 5 }, () => ({ grade: 1 })), grade] };
    const [match] = findAptMatches({ minimum: 0, maximum: 250000, workplaces: [] },
      { directory: [complex], prices: { [id.id]: [['2026-12-01', 59.97, 228000, 8]] } });
    const search = renderToStaticMarkup(createElement(ApartmentSearchResultCard, { match, rank: 1, workplaces: [] }));
    const market = renderToStaticMarkup(createElement('div', null,
      createElement(SchoolEnrollmentNote, { reviewed, representative:grade }), createElement(RepresentativeSchoolDetail, { grade, reviewed })));
    assert.equal(match.complex.grades[5].score, 8);
    assert.match(search, /초등학교 8\/10/);
    assert.doesNotMatch(search, /2026\.09\.20 학구도 기준|공식 학구도|마루초등학교|광명동초등학교|광명북초등학교|123m/);
    assert.match(market, /2026\.09\.20 학구도 기준/);
    assert.match(market, /data\.go\.kr.*공식 학구도/);
    assert.equal(market.split('123m').length - 1, 1);
    if (id === split) {
      assert.match(market, /주소별 배정이 다릅니다.*광명동초등학교/);
      assert.doesNotMatch(market, /광명북초등학교/);
    }
    else { assert.match(market, /마루초등학교/); assert.doesNotMatch(market, /주소별 다름/); }
    assert.doesNotMatch(market, /2027학년도|선택 가능/);
  }
});

test('Yangju final notice applies only to the verified 2027 buildings and not to a distance', () => {
  for (const [id, parcel, homes, schoolId, first, last] of [
    ['A10023519', '946-0', 1859, 'B000027079', 201, 215],
    ['A10023160', '945-0', 1409, 'B000027078', 401, 412],
  ] as const) {
    const identity = { id, parcel, homes, lawd: '41630' };
    assert.equal(aptSchoolEnrollmentNotice(identity, 2026), undefined);
    assert.equal(aptSchoolEnrollmentNotice(identity, 2027, first - 1), undefined);
    assert.equal(aptSchoolEnrollmentNotice(identity, 2027, last + 1), undefined);
    assert.equal(aptSchoolEnrollmentNotice({ ...identity, parcel: '1-0' }, 2027), undefined);
    const notice = aptSchoolEnrollmentNotice(identity, 2027, last);
    assert.equal(notice?.coverage, 'residential-buildings');
    if (notice?.coverage !== 'residential-buildings') throw new Error('missing building scope');
    assert.equal(notice.school.id, schoolId);
    assert.deepEqual(notice.confirmedAcademicYears, [2027]);
    assert.deepEqual(notice.buildings, Array.from({ length: last - first + 1 }, (_, n) => n + first));
    assert.equal(notice.boundaryDistance, undefined);
    const markup = renderToStaticMarkup(createElement(SchoolEnrollmentNote, { notice }));
    assert.match(markup, /배정 초등학교 \(2027학년도\)/);
    assert.doesNotMatch(markup, /2026학년도|2026·2027/);
  }
});
