import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { unpackCandidates } from '../housing/aptWorkplaceLookup';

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
