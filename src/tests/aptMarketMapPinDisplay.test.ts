import test from 'node:test';
import assert from 'node:assert/strict';
import { aptMarketStart, aptMarketStartZoom, aptRecentMarketPinText } from '../../apps/apt/screens/aptRecentMarketPin';

test('map starts at a neighborhood zoom in Banpo on both map providers',()=>{
  assert(aptMarketStart[0]>37.50 && aptMarketStart[0]<37.515);
  assert(aptMarketStart[1]>126.991 && aptMarketStart[1]<127.012);
  assert(aptMarketStartZoom.kakao<=4 && aptMarketStartZoom.leaflet>=15);
});
test('every close pin can show a truthful label without fabricating missing transaction prices',()=>{
  assert.deepEqual(aptRecentMarketPinText('반포르엘'),{
    first:'반포르엘',second:'최근 거래 미확인',title:'반포르엘 · 최근 365일 저장 실거래 미확인',
  });
  assert.deepEqual(aptRecentMarketPinText('래미안원베일리',{price:485000,area:59.96,date:'2026-09-12',older:false}),{
    first:'48.5억',second:'59.96㎡',title:'래미안원베일리 · 최근 90일 최고 실거래 48.5억 · 전용 59.96㎡ · 2026-09-12',
  });
  assert.deepEqual(aptRecentMarketPinText('반포르엘',{price:453000,area:84.98,date:'2026-05-09',older:true}),{
    first:'45.3억',second:'84.98㎡',olderDate:'2026.05',
    title:'반포르엘 · 이전 실거래 (최근 90일 거래 없음) 45.3억 · 전용 84.98㎡ · 2026-05-09',
  });
});
