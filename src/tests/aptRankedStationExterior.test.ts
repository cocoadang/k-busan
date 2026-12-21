import assert from 'node:assert/strict';
import test from 'node:test';
import { aptMapRadar } from '../housing/aptMapRadar';
import { scoreAptStationDistance } from '../housing/aptLocationScores';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptRankedStationExterior } from '../housing/aptRankedStationExterior';
import distances from '../housing/aptRankedStationExterior.20261221.odbl.json';
import manifest from '../housing/aptReviewedMarketStationExits.20261220.odbl.json';
import supplemental from '../housing/aptSupplementalStationExits.20261221.odbl.json';

test('only identified physical outlines gain sourced station straight-line scores in map and search', () => {
  const catalog = aptCatalogMarketDirectory(new Date('2026-12-21T10:00Z'));
  const originalIds = new Set([...Object.keys(distances), ...Object.keys(supplemental.records)]);
  const selected = catalog.filter(row => originalIds.has(row.id));
  assert.equal(selected.length, 98);
  assert.deepEqual(selected.map(row=>row.id).sort(),[...Object.keys(distances), ...Object.keys(supplemental.records)].sort());
  for (const row of selected) {
    const added = supplemental.records[row.id as keyof typeof supplemental.records];
    const datum = added ?? manifest.records[row.id as keyof typeof manifest.records];
    const m = added?.metres ?? distances[row.id as keyof typeof distances];
    const grade = row.grades[1];
    assert.ok(row.outlineSource === 'osm' || row.outlineSource === 'vworld');
    assert.equal(grade.stationDistanceMetres,m);
    assert.equal(grade.distanceBasis,'boundary');
    assert.equal(grade.source,'https://www.openstreetmap.org/node/'+datum.node);
    assert.equal(grade.score,scoreAptStationDistance(m));
    assert.ok(grade.stationOfficialReference?.startsWith('https://'));
    assert.match(grade.label ?? '', /직선거리/);
    assert.equal(aptMapRadar(row,2026,{access:{station:['다른역 1번 출구',1,'123','walk',1]}})[1],grade);
    const missing = {grade:null,score:null};
    assert.equal(aptRankedStationExterior(missing,{...row,outline:undefined}),missing);
    assert.equal(aptRankedStationExterior(missing,{...row,outline:row.outline?.slice(1)}),missing);
    assert.equal(aptRankedStationExterior(missing,{...row,address:row.address+'!'}),missing);
    assert.equal(aptRankedStationExterior(missing,{...row,coordinates:[0,0]}),missing);
    const existing = {grade:1,score:0};
    assert.equal(aptRankedStationExterior(existing,row),existing);
  }
  assert.notEqual(catalog.find(row=>row.id==='catalog-3dc7839829b50407a5a49d6b')?.grades[1]?.distanceBasis,'boundary');
  assert.equal(scoreAptStationDistance(150),10);
  assert.equal(scoreAptStationDistance(150.01),9);
  assert.equal(scoreAptStationDistance(1250.01),0);
});
