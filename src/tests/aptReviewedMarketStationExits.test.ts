import assert from 'node:assert/strict';
import test from 'node:test';
import manifest from '../housing/aptReviewedMarketStationExits.20261220.odbl.json';
import { reviewedMarketStationExit } from '../housing/aptReviewedMarketStationExits';

test('reviewed station exits are display-only and preserve basis', async () => {
  const rows = Object.values(manifest.records);
  assert.equal(rows.length, 86);
  assert.equal(rows.filter(x=>x.basis==='boundary').length, 82);
  assert.equal(rows.filter(x=>x.outlineSource==='sales_plan').length, 4);
  assert.equal(rows.filter(x=>x.basis==='anchor').length, 4);
  assert.equal(manifest.licence, 'ODbL-1.0');
  assert.ok(rows.every(x=>Number.isSafeInteger(x.node) && x.officialLines.length && x.metres >= 0 && x.metres <= 1500));
  const fixture = {"id":"catalog-ad373f34aca1895cbc5976dc","marketOnly":true,"address":"서울특별시 용산구 서빙고로 35 (한강로3가 63-389)","coordinates":[37.525164,126.969498],"outline":[[[[37.5246714,126.9680744],[37.5242421,126.9688338],[37.5254335,126.9699085],[37.5258741,126.9691396],[37.5246714,126.9680744]]]],"outlineSource":"osm"};
  const match = await reviewedMarketStationExit(fixture);
  assert.equal(match?.basis,'boundary');
  assert.equal(await reviewedMarketStationExit({...fixture, outlineSource:'vworld'}),undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, outline:fixture.outline.slice(1)}),undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, outline:[[[[37.525,126.969]]]]}),undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, address:fixture.address+' 변경'}),undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, marketOnly:false}),undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, coordinates:[37,127]}),undefined);
  const id='A13402305', entry=manifest.records[id];
  const anchor={id, marketOnly:true, address:entry.address, coordinates:entry.coordinates};
  assert.equal((await reviewedMarketStationExit(anchor))?.basis, 'anchor');
  assert.equal(await reviewedMarketStationExit({...anchor, outline:fixture.outline}),undefined);
});
