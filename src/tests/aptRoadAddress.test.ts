import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapSearchCandidates, type Complex } from '../../apps/apt/screens/ApartmentBudgetSearch';
import { aptDisplayRoadAddress, aptParcelCorrectionAddress, parseAptParcelAddress, parseAptRoadAddress } from '../housing/aptRoadAddress';
import { aptRoadAddressFields } from '../housing/aptRoadAddressEvidence';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';

test('the published road address does not overwrite the matching address or parcel',()=>{
  const original={id:'A10023043',name:'래미안원베일리',lawd:'11650',homes:2990,
    address:'서울특별시 서초구 반포동 1번지',parcel:'1-0'};
  const fields=aptRoadAddressFields(original);
  assert.equal(fields.roadAddress,'서울특별시 서초구 반포대로 333');
  assert.match(fields.roadAddressSource ?? '',/k-apt\.go\.kr/);
  assert.equal(aptDisplayRoadAddress({...original,...fields}),'서울특별시 서초구 반포대로 333');
  const wire={...original,address:'서울특별시 서초구 반포대로 333',...fields};
  const corrected={...wire,...aptParcelCorrectionAddress(wire,'서울특별시 서초구 반포동 1번지')};
  assert.equal(corrected.address,'서울특별시 서초구 반포동 1번지');
  assert.equal(aptDisplayRoadAddress(corrected),'서울특별시 서초구 반포대로 333');
  assert.equal(original.address,'서울특별시 서초구 반포동 1번지');
  assert.equal(original.parcel,'1-0');
  assert.equal(aptRoadAddressFields({...original,lawd:'41135'}).roadAddress,undefined);
});

test('the shared formatter keeps full road-number lists, never returning a lot as road',()=>{
  assert.equal(parseAptRoadAddress('서울특별시 서초구 신반포로 251 메이플자이','메이플자이'),'서울특별시 서초구 신반포로 251');
  assert.equal(parseAptRoadAddress('서울특별시 용산구 서빙고로 67·69 (한강로3가)'),'서울특별시 용산구 서빙고로 67·69');
  assert.equal(parseAptRoadAddress('경기도 안산시 단원구 석수로 5,경기도 안산시 단원구 석수로 6'),'경기도 안산시 단원구 석수로 5, 경기도 안산시 단원구 석수로 6');
  assert.equal(parseAptRoadAddress('서울특별시 노원구 월계동 85-7 일원'),undefined);
  assert.equal(parseAptRoadAddress('서울특별시 서초구 반포대로 333,서울특별시 서초구 반포동 1'),undefined);
  assert.equal(aptDisplayRoadAddress({address:'경기도 의왕시 고천동 265번지 일원'}),'경기도 의왕시 고천동 265번지 일원 (지번)');
  assert.equal(aptDisplayRoadAddress({address:''}),'주소 확인 전');
});

test('the live market directory attaches road evidence without replacing its map identity',()=>{
  const row=aptCatalogMarketDirectory().find(x=>x.id==='catalog-1d0bf2b1c5c43e44331166c3');
  assert.ok(row);
  assert.equal(row.address,'경기도 의왕시 포일동 646');
  assert.equal(row.roadAddress,'경기도 의왕시 포일세거리로 73');
  assert.equal(row.roadAddressSource,'https://www.uiwang.go.kr/UWKOREDU0506');
});

test('verified in-compound address provenance never claims a complex-wide address',()=>{
  const row={id:'A10019956',name:'매교역 팰루시드아파트',address:'경기도 수원권선구 세류동 0',homes:2178,lawd:'41113'};
  const published=aptRoadAddressFields(row);
  assert.equal(published.roadAddress,'경기도 수원시 권선구 효원로 146');
  assert.equal(aptDisplayRoadAddress({...row,...published}),'경기도 수원시 권선구 효원로 146 (단지 내 확인 주소)');
  assert.equal(aptRoadAddressFields({...row,homes:999}).roadAddress,undefined);
});

test('the finder uses the same road-first, parcel-fallback label as map details',()=>{
  const row: Complex={id:'A10023043',name:'래미안원베일리',dong:'반포동',district:'서초구',region:'서울',homes:2990,
    address:'서울특별시 서초구 반포동 1번지',roadAddress:'서울특별시 서초구 반포대로 333',grades:[]};
  const pending: Complex={...row,id:'catalog-2cd284bfdb2e5ddac15ab4d4',name:'의왕시청역 SK VIEW IPARK',
    address:'경기도 의왕시 고천동 265번지 일원',roadAddress:undefined};
  const markup=renderToStaticMarkup(createElement(MapSearchCandidates,{directory:[row,pending],rows:[
    {complex:row,reason:'no-sale'},{complex:pending,reason:'no-sale'},
  ]}));
  assert.match(markup,/서울특별시 서초구 반포대로 333/);
  assert.match(markup,/고천동 265번지 일원 \(지번\)/);
  assert.doesNotMatch(markup,/반포동 1번지/);
});

test('parcel fallback rejects placeholders and preserves all complete source lots',()=>{
  for (const value of ['', '경기도 용인처인구 모현읍 왕산리 -', '경기도 안양동안구 호계동 929-',
    '경기도 용인시 처인구 고림동 0', '경기도 광주시 초월읍 쌍동리 401,경기도 광주시 초월읍 쌍동리 402-',
    '경기도 용인시 처인구 모현읍 왕산로 14', '경기도 용인시 처인구 모현읍 왕산리 1 103동']) {
    assert.equal(parseAptParcelAddress(value),undefined);
  }
  assert.equal(aptDisplayRoadAddress({address:'경기도 파주시 금촌동 337-15'}),'경기도 파주시 금촌동 337-15 (지번)');
  assert.equal(parseAptParcelAddress('경기도 과천시 별양동 7번지 일원'),'경기도 과천시 별양동 7번지 일원');
  assert.equal(parseAptParcelAddress('경기도 안성시 당왕동 586,경기도 안성시 당왕동 121'),'경기도 안성시 당왕동 586, 경기도 안성시 당왕동 121');
  assert.equal(aptDisplayRoadAddress({address:'경기도 용인처인구 모현읍 왕산리 -'}),'주소 확인 전');
});

test('new official road references win for both core and market-only identities',()=>{
  const core={id:'A10020879',name:'힐스테이트 몬테로이2단지',homes:1318,address:'경기도 용인처인구 모현읍 왕산리 954-'};
  assert.equal(aptDisplayRoadAddress({...core,...aptRoadAddressFields(core)}),'경기도 용인시 처인구 모현읍 왕산로 14');
  assert.equal(aptRoadAddressFields({...core,homes:1317}).roadAddress,undefined);
  const market=aptCatalogMarketDirectory().find(x=>x.id==='catalog-5c58251d0b616cf9aba0c1c4');
  assert.ok(market);
  assert.equal(aptDisplayRoadAddress(market),'경기도 용인시 수지구 진산로34번길 24');
});
