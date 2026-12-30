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
    first:'반포르엘',second:'',title:'반포르엘',
  });
  assert.deepEqual(aptRecentMarketPinText('래미안원베일리',{price:485000,area:59.96,date:'2026-09-12',older:false}),{
    first:'48.5억',second:'59.96㎡',title:'래미안원베일리 · 최근 90일 ㎡당 최고 실거래 48.5억 · 전용 59.96㎡',
  });
  assert.deepEqual(aptRecentMarketPinText('반포르엘',{price:453000,area:84.98,date:'2026-05-09',older:true}),{
    first:'45.3억',second:'84.98㎡',
    title:'반포르엘 · 이전 실거래 (최근 90일 거래 없음) 45.3억 · 전용 84.98㎡',
  });
});

test('a missing sale leaves the pin name intact without hiding rental status',()=>{
  const name='세종하늘채펜트라움1블럭';
  assert.deepEqual(aptRecentMarketPinText(name),{first:name,second:'',title:name});
  assert.deepEqual(aptRecentMarketPinText('법동한마음',undefined,'임대단지'),{
    first:'법동한마음',second:'임대단지',title:'법동한마음 · 임대단지',
  });
});
