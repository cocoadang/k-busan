import assert from 'node:assert/strict';
import test from 'node:test';
import { aptWorkplaceHubForText, aptWorkplaceHubs, kakaoOfficeSelection, restoreAptOfficeOrder } from '../housing/aptWorkplaceHubs';
import { findAptMatches } from '../housing/aptSearchMatches';
import { isKoreanPoint, type AptWorkplace } from '../housing/aptWorkplaceRanking';
import type { AptCommute, AptTransitNetwork } from '../housing/aptTransitRouting';

test('four named work areas select a station locally without matching specific addresses', () => {
  assert.deepEqual(aptWorkplaceHubs.map(h => h.hub), ['강남', '여의도', '종로', '판교']);
  for (const hub of aptWorkplaceHubs) {
    assert.ok(isKoreanPoint(hub.coordinates));
    assert.equal(aptWorkplaceHubForText(' ' + hub.hub + ' '), hub);
  }
  assert.equal(aptWorkplaceHubForText('종각역')?.hub, '종로');
  assert.equal(aptWorkplaceHubForText('판교역로 166'), undefined);
});

test('preset-only searches have no Kakao offices; mixed searches preserve the office index', () => {
  const custom: AptWorkplace = { label: '가상 회사', address: '', coordinates: [37.55, 127.03] };
  assert.deepEqual(kakaoOfficeSelection(aptWorkplaceHubs.map(place => ({place}))), { indexes: [], coordinates: [] });
  const selected = kakaoOfficeSelection([{ place: aptWorkplaceHubs[0] }, { place: custom }]);
  assert.deepEqual(selected, { indexes: [1], coordinates: [custom.coordinates] });
  assert.deepEqual(restoreAptOfficeOrder(['kakaoRoute'], selected.indexes, 2), [null, 'kakaoRoute']);
});

test('a preset uses the railway graph even if supplied a Kakao result', () => {
  const place = aptWorkplaceHubs[0];
  const network: AptTransitNetwork = { updatedOn: '2026-12-07', lines: ['2'], stations: [place.coordinates], edges: [] };
  const complex = { id: 'fixture', name: '테스트', coordinates: [37.498,127.027] as [number,number],
    grades: Array.from({length: 6}, () => ({grade: 4})) };
  const kakao: AptCommute = { source: 'kakao', mode: 'rail', km: 123, minutes: 123 };
  const [match] = findAptMatches({ minimum: 0, maximum: 200000, workplaces: [{ number: 1, place }] },
    { directory: [complex], prices: { fixture: [['2026-12-01',59.9,180000,3]] } }, network, new Map([['fixture',[kakao]]]));
  assert.ok(match.commutes[0]);
  assert.notEqual(match.commutes[0]?.source, 'kakao');
  assert.ok(match.commutes[0]!.minutes < 5);
});
