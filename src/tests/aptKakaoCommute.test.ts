import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aptCommuteScore } from '../housing/aptWorkplaceRanking';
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
  assert.deepEqual(trip, { source: 'kakao', mode: 'mixed', minutes: 34, km: 5, transfers: 1, railTransfers: 0, boardings: { rail: 1, bus: 1 },
    duration: { walking: 6, rail: 23, transfer: 3, waiting: 0 } });
});

test('Kakao transit preserves totals and a reported zero transfer count when timings are unavailable', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'SUBWAY', totalDistance: 8000, totalTime: 1800, transfers: 0 },
    steps: [{ properties: { type: 'SUBWAY' } }],
  });
  assert.deepEqual(trip, { source: 'kakao', mode: 'rail', minutes: 30, km: 8, transfers: 0, railTransfers: 0, boardings: { rail: 1, bus: 0 } });
});


test('Kakao mixed routes track vehicle changes and subway-to-subway changes separately', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'BUS_AND_SUBWAY', totalDistance: 11000, totalTime: 2460, transfers: 4 },
    steps: ['BUS', 'WALKING', 'SUBWAY', 'WALKING', 'SUBWAY', 'SUBWAY', 'BUS']
      .map(type => ({ properties: { type, time: 120 } })),
  });
  assert.equal(trip?.railTransfers, 2);
  assert.equal(trip?.transfers, 4);
  assert.deepEqual(trip?.boardings, { rail: 3, bus: 2 });
  assert.equal(aptCommuteScore(trip).busPenalty, 40);
});


test('a continuous 4호선 ride is direct even when the provider splits its steps or reports a transfer', () => {
  const trip = fromKakaoTransitRoute({
    properties: { type: 'SUBWAY', totalDistance: 6600, totalTime: 1200, transfers: 1 },
    steps: [200, 300].map(time => ({ properties: { type: 'SUBWAY', time, vehicles: [{ name: '4호선' }] } })),
  });
  assert.equal(trip?.transfers, 0);
  assert.deepEqual(trip?.boardings, { rail: 1, bus: 0 });
  assert.equal(trip?.railTransfers, 0);
  assert.equal(trip?.duration?.walking, 0);
});
