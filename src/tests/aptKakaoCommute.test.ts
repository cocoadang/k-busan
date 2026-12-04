import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromKakaoTransitRoute } from '../housing/aptKakaoCommute';

test('Kakao transit distinguishes access walking, ride time and walking between services', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'BUS_AND_SUBWAY', totalDistance: 5000, totalTime: 2040, transfers: 1 },
    steps: [
      { properties: { type: 'WALKING', time: 240 } },
      { properties: { type: 'SUBWAY', time: 900 } },
      { properties: { type: 'WALKING', time: 180 } },
      { properties: { type: 'BUS', time: 480 } },
      { properties: { type: 'WALKING', time: 120 } },
    ],
  });
  assert.deepEqual(trip, { source: 'kakao', mode: 'mixed', minutes: 34, km: 5, transfers: 1, railTransfers: 0,
    duration: { walking: 6, rail: 23, transfer: 3, waiting: 0 } });
});

test('Kakao transit preserves totals and a reported zero transfer count when timings are unavailable', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'SUBWAY', totalDistance: 8000, totalTime: 1800, transfers: 0 },
    steps: [{ properties: { type: 'SUBWAY' } }],
  });
  assert.deepEqual(trip, { source: 'kakao', mode: 'rail', minutes: 30, km: 8, transfers: 0, railTransfers: 0 });
});


test('Kakao mixed routes count only subway-to-subway interchanges', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'BUS_AND_SUBWAY', totalDistance: 11000, totalTime: 2460, transfers: 4 },
    steps: ['BUS', 'WALKING', 'SUBWAY', 'WALKING', 'SUBWAY', 'SUBWAY', 'BUS']
      .map(type => ({ properties: { type, time: 120 } })),
  });
  assert.equal(trip?.railTransfers, 2);
});
