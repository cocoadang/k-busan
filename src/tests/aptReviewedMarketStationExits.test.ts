import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import manifest from '../housing/aptReviewedMarketStationExits.20261220.odbl.json';
import { aptMarketStationOfficialEvidence, aptMarketStationOfficialSource, reviewedMarketStationExit } from '../housing/aptReviewedMarketStationExits';

test('reviewed station exits are display-only and preserve basis', async () => {
  const rows = Object.values(manifest.records);
  assert.equal(rows.length, 98);
  assert.equal(rows.filter(x=>x.basis==='boundary').length, 94);
  assert.equal(rows.filter(x=>x.outlineSource==='sales_plan').length, 5);
  assert.equal(rows.filter(x=>x.basis==='anchor').length, 4);
  assert.equal(manifest.licence, 'ODbL-1.0');
  assert.ok(rows.every(x=>Number.isSafeInteger(x.node) && x.officialLines.length && x.metres >= 0 && x.metres <= 1500));
  const legacy = Object.fromEntries(Object.entries(manifest.records).filter(([,x])=>!('officialReference' in x)));
  assert.equal(Object.keys(legacy).length, 86);
  assert.equal(createHash('sha256').update(JSON.stringify(legacy)).digest('hex'), '53447aa105b837f9ac8647c8b7b5f5fafc18054658e34e7f0af5ed09aeeb3130');
  const added = rows.filter(x=>'officialReference' in x);
  assert.equal(added.length, 12);
  assert.ok(added.every(x=>x.basis==='boundary' && 'osmStopArea' in x && Number.isSafeInteger(x.osmStopArea)));
  const fixture = {"id":"catalog-ad373f34aca1895cbc5976dc","marketOnly":true,"address":"서울특별시 용산구 서빙고로 35 (한강로3가 63-389)","coordinates":[37.525164,126.969498],"outline":[[[[37.5246714,126.9680744],[37.5242421,126.9688338],[37.5254335,126.9699085],[37.5258741,126.9691396],[37.5246714,126.9680744]]]],"outlineSource":"osm"};
  const match = await reviewedMarketStationExit(fixture);
  assert.equal(match?.basis,'boundary');
  assert.deepEqual(aptMarketStationOfficialEvidence(match!), {url:aptMarketStationOfficialSource,label:'출입구 목록(2025.08.05)'});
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

test('new Gyeonggi records use the authority link and never substitute a changed outline', async () => {
  const fixture = {"id":"catalog-76e820cfd14d0dc5a1a9d79e","marketOnly":true,"address":"경기도 성남시 분당구 내정로 151","coordinates":[37.3740085,127.1177415],"outline":[[[[37.37276,127.1178652],[37.3735125,127.1189005],[37.3736105,127.1188791],[37.3747956,127.1175196],[37.3740048,127.1164091],[37.3727781,127.1177956],[37.37276,127.1178652]]]],"outlineSource":"osm"};
  const review = await reviewedMarketStationExit(fixture);
  assert.equal(review?.station, '수내');
  assert.equal(review?.basis, 'boundary');
  assert.deepEqual(aptMarketStationOfficialEvidence(review!), {
    url: 'https://korean.visitkorea.or.kr/detail/rem_detail.do?cotid=5ccffafc-ed8a-4b69-8e74-7844b8f50ebf',
    label: '기관 출입구 안내',
  });
  assert.equal(await reviewedMarketStationExit({...fixture, outline:[]}), undefined);
  assert.equal(await reviewedMarketStationExit({...fixture, marketOnly:false}), undefined);
});

test('the exact catalog-issued extended plan ID is recognized and stays plan-basis', async () => {
  const fixture = {"id":"catalog-28d332097b302b33ffd531077","marketOnly":true,"address":"경기도 성남시 분당구 정자동 88","coordinates":[37.36738223,127.11111914],"outline":[[[[37.36842691,127.11229931],[37.36641076,127.11232441],[37.36639714,127.1110724],[37.36721306,127.11106541],[37.36721302,127.11106003],[37.3672163,127.11106],[37.3672065,127.11023618],[37.36720402,127.1099237],[37.36754933,127.10992804],[37.36796666,127.10995273],[37.36833868,127.10995444],[37.36840692,127.11004922],[37.36842691,127.11229931]]]],"outlineSource":"sales_plan"};
  const review = await reviewedMarketStationExit(fixture);
  assert.equal(review?.outlineSource, 'sales_plan');
  assert.equal(review?.metres, 138.6);
  assert.equal(await reviewedMarketStationExit({...fixture, id:fixture.id.slice(0,-1)+'8'}), undefined);
});
