import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseNumberedRoad, unpackCandidates, unpackKakaoPlaces, unpackKakaoRoadAddresses } from '../housing/aptWorkplaceLookup';

function feature(properties: Record<string, string>, coordinates: [number, number]) {
  return {
    properties: { countrycode: 'KR', city: '서울특별시', district: '여의동', locality: '여의도동', ...properties },
    geometry: { coordinates },
  };
}

test('merges matching street segments and retains the road name in the selected address', () => {
  const street = { name: '의사당대로', type: 'street' };
  assert.deepEqual(unpackCandidates({ features: [
    feature(street, [126.9218704, 37.5243489]),
    feature(street, [126.926284, 37.5193935]),
    feature(street, [126.9172966, 37.528369]),
  ] }), [{
    label: '의사당대로',
    address: '서울특별시 여의동 여의도동 의사당대로',
    coordinates: [37.5243489, 126.9218704],
  }]);
});

test('retains different building numbers and merges results that share a numbered address', () => {
  const building = { name: '업무시설', street: '의사당대로' };
  const candidates = unpackCandidates({ features: [
    feature({ ...building, housenumber: '1' }, [126.9173, 37.5283]),
    feature({ ...building, name: '별관', housenumber: '1' }, [126.9174, 37.5284]),
    feature({ ...building, housenumber: '11' }, [126.9182, 37.5262]),
  ] });
  assert.deepEqual(candidates.map(c => c.address), [
    '서울특별시 여의동 여의도동 의사당대로 1',
    '서울특별시 여의동 여의도동 의사당대로 11',
  ]);
});

test('normalizes attached building numbers and keeps numbered side roads distinct', () => {
  assert.deepEqual(parseNumberedRoad('청계천로30'), parseNumberedRoad('청계천로 30'));
  assert.equal(parseNumberedRoad('서울 중구 청계천로10나길30 - 2')?.query, '서울 중구 청계천로10나길 30-2');
  assert.equal(parseNumberedRoad('청계천로10나길'), null);
  assert.equal(parseNumberedRoad('세종대로지하101')?.road, '세종대로 지하 101');
});

test('numbered address searches accept only the exact road, building number and supplied region', () => {
  const target = parseNumberedRoad('서울 중구 청계천로30');
  assert.ok(target);
  const exact = '서울특별시 중구 청계천로 30';
  const base = { city: '중구', state: '서울특별시', district: '', locality: '', street: '청계천로', housenumber: '30' };
  assert.deepEqual(unpackCandidates({ features: [
    feature({ ...base, street: '청계천로10나길' }, [127.0337, 37.5693]),
    feature({ ...base, housenumber: '30-2' }, [126.98, 37.5685]),
    feature({ ...base, housenumber: '195 30' }, [126.9994, 37.5698]),
    feature({ ...base, city: '성동구' }, [127.033, 37.5693]),
    feature({ ...base, name: '업무시설' }, [126.9807, 37.5685]),
  ] }, target), [{ label: '청계천로 30', address: exact, coordinates: [37.5685, 126.9807] }]);
  const kakao = { x: '126.9807', y: '37.5685', building_name: '예금보험공사' };
  assert.deepEqual(unpackKakaoRoadAddresses({ documents: [
    { road_address: { ...kakao, address_name: '서울 성동구 청계천로 30' } },
    { road_address: { ...kakao, address_name: '서울 중구 청계천로10나길 30' } },
    { road_address: { ...kakao, address_name: '서울 중구 청계천로 31' } },
    { road_address: { ...kakao, address_name: exact } },
  ] }, target), [{ label: '예금보험공사', address: exact, coordinates: [37.5685, 126.9807] }]);
});

test('workplace names display the matched place and its road address when provided', () => {
  const place = {
    place_name: '예금보험공사', road_address_name: '서울 중구 청계천로 30',
    address_name: '서울 중구 다동 33', x: '126.9807', y: '37.5685',
  };
  assert.deepEqual(unpackKakaoPlaces({ documents: [place, place] }), [
    { label: '예금보험공사', address: '서울 중구 청계천로 30', coordinates: [37.5685, 126.9807] },
  ]);
});
