import test from 'node:test';
import assert from 'node:assert/strict';
import { aptRentalMapLabel, aptRentalRecruitments, aptVerifiedPublicRental } from '../housing/aptRentalMap';
import { aptRecentMarketPinText } from '../../apps/apt/screens/aptRecentMarketPin';

test('Bun-dong has a verified public rental operator and official recruitment sources', () => {
  assert.equal(aptRentalMapLabel({id:'A14276311'}),'공공임대');
  const info=aptVerifiedPublicRental.A14276311;
  assert.equal(info?.operator,'LH');
  assert.equal(info?.buildings,9);
  assert.deepEqual(info?.notices.map(x=>new URL(x.href).host),['apply.lh.or.kr','www.myhome.go.kr']);
  assert.match(info?.notices[0].label ?? '',/접수 마감/);
  assert.equal(new URL(aptRentalRecruitments).host,'www.myhome.go.kr');
});

test('full rental is not automatically public, and mixed ownership is not hidden', () => {
  assert.equal(aptRentalMapLabel({id:'A00000000',details:{rentalShare:100}}),'임대단지');
  assert.equal(aptRentalMapLabel({id:'A00000001',details:{rentalShare:60}}),undefined);
  assert.equal(aptRentalMapLabel({id:'A00000002'}),undefined);
});

test('rental pins never describe a missing or stale sale',()=>{
  const old={price:530000,area:84.9,date:'2026-01-01',older:true};
  assert.deepEqual(aptRecentMarketPinText('번동주공3단지',old,'공공임대'),{
    first:'번동주공3단지',second:'공공임대',title:'번동주공3단지 · 공공임대',
  });
  const mixed=aptRentalMapLabel({id:'A00000001',details:{rentalShare:60}});
  assert.deepEqual(aptRecentMarketPinText('혼합단지',undefined,mixed),{
    first:'혼합단지',second:'',title:'혼합단지',
  });
});
