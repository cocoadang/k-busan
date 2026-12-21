import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptRankedStationComplexCenter } from '../housing/aptRankedCenterFallback';
import { scoreAptStationDistance } from '../housing/aptLocationScores';
import stationRows from '../housing/aptStationComplexCenter.20261221.json';
import exitSource from '../housing/aptStationComplexCenterExits.20261221.odbl.json';

test('15 exact complexes show supported station distances in the shared map/finder directory', () => {
  const rows = aptCatalogMarketDirectory();
  const exits: Record<string,{metres:number;coordinates:number[]}> = exitSource.records;
  assert.equal(Object.keys(stationRows).length, 15);
  assert(Object.keys(exits).length >= 7);
  for (const [id, data] of Object.entries(stationRows)) {
    const row = rows.find(value => value.id === id);
    assert(row, id);
    assert.equal(row.name, data.name, id);
    assert.deepEqual(row.coordinates, data.coordinates, id);
    const grade = row.grades?.[1];
    assert(grade, id);
    const metres = exits[id]?.metres ?? data.metres;
    assert.equal(grade.distanceBasis, 'center', id);
    assert.equal(grade.stationDistanceMetres, metres, id);
    assert.equal(grade.score, scoreAptStationDistance(metres), id);
    assert.equal(Boolean(grade.stationOfficialReference), Boolean(exits[id]), id);
    assert.match(grade.label, /직선거리/);
    assert.doesNotMatch(grade.label, /보행망/);
  }
});

test('station reference-point fallback preserves stronger or changed identity evidence', () => {
  const id = 'A13402002';
  const frozen = stationRows[id];
  const center = {id, name:frozen.name, address:frozen.address, coordinates:[...frozen.coordinates] as [number,number]};
  const pending = {grade:null, score:null, label:'확인 전'} as const;
  const valid = aptRankedStationComplexCenter(pending, center);
  assert.equal(valid.distanceBasis, 'center');
  assert.equal(valid.stationDistanceMetres, exitSource.records[id].metres);
  assert.equal(aptRankedStationComplexCenter(pending, {...center, name:center.name+' 별도'}), pending);
  assert.equal(aptRankedStationComplexCenter(pending, {...center, address:center.address+' 별도'}), pending);
  assert.equal(aptRankedStationComplexCenter(pending, {...center, coordinates:[37.5,127.1]}), pending);
  assert.equal(aptRankedStationComplexCenter(pending, {...center, outlineSource:'osm', outline:[[[[37.5,127.1]]]]}), pending);
  const already = {...pending, score:0};
  assert.equal(aptRankedStationComplexCenter(already, center), already);
});
