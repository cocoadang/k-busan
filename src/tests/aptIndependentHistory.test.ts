import assert from 'node:assert/strict';
import test from 'node:test';
import { projectAptHistoryMonth, projectSales, reconcileTierSales } from '../housing/aptIndependentSearch';

test('Apt history uses saved summaries when official rows could not be matched', () => {
  const id = 'A42703002';
  const seed: [string, number, number, number][] = [['2026-10-05', 59.9, 140000, 8], ['2026-11-01', 59.9, 150000, 9]];
  const report = { lawd: '41290', month: '202610', salesJson: '{}', fetchedAt: '2026-11-29T09:00:00Z', unresolved: [] as string[] };
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed), { rows: [seed[0]], complete: false });
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed, report), { rows: [seed[0]], complete: false });
  assert.deepEqual(projectAptHistoryMonth(id, '4-0', '202610', seed, { ...report, unresolved: [id] }), { rows: [seed[0]], complete: false });
});

test('verified MOLIT complex ID resolves a different ownership name and parcel', () => {
  const id = 'A13982704';
  const catalog = [{ id, lawd: '11350', dong: '상계동', name: '상계주공7단지', parcel: '692-0' }];
  const row = { aptSeq: '11350-41', aptNm: '상계주공7(고층)', umdNm: '상계동', jibun: '691',
    dealYear: '2026', dealMonth: '10', dealDay: '30', excluUseAr: '49.94', dealAmount: '71,500', floor: '9' };
  assert.deepEqual(projectSales([row], catalog, '202610').sales[id], [['2026-10-30', 49.94, 71500, 9]]);
  assert.equal(projectSales([{ ...row, umdNm: '중계동' }], catalog, '202610').sales[id], undefined);
});

test('an explicit cancellation removes saved history but an active re-report remains', () => {
  const id = 'A13202312';
  const local = [{ id, lawd: '11320', dong: '방학동', name: '방학신동아1단지', parcel: '271-5' }];
  const row = { aptSeq: '11320-42', aptNm: '신동아아파트1', umdNm: '방학동', jibun: '271-1',
    dealYear: '2026', dealMonth: '09', dealDay: '17', excluUseAr: '84.87', dealAmount: '60,000', floor: '2' };
  const cancelled = { ...row, cdealType: 'O' };
  const saved: [string, number, number, number][] = [['2026-09-17', 84.87, 60000, 2]];
  for (const [rows, expected] of [[[cancelled], []], [[cancelled, row], saved]] as const) {
    const result = projectSales([...rows], local, '202609');
    const report = { lawd: '11320', month: '202609', salesJson: JSON.stringify(result.sales),
      cancelledJson: JSON.stringify(result.cancelled), fetchedAt: '', unresolved: [id] };
    assert.deepEqual(projectAptHistoryMonth(id, '271-5', '202609', saved, report).rows, expected);
  }
});

test('a new Gyeonggi complex without a lot number can match its exact named road address', () => {
  const id = 'A10024952';
  const catalog = [{ id, lawd: '41281', dong: '지축동', name: '지축역 한림풀에버',
    parcel: '', address: '경기도 고양시 덕양구 오부자로 15' }];
  const row = { aptNm: '지축역한림풀에버', umdNm: '지축동', roadNm: '오부자로',
    roadNmBonbun: '00015', roadNmBubun: '00000', dealYear: '2026', dealMonth: '10',
    dealDay: '30', excluUseAr: '59.94', dealAmount: '90,000', floor: '9' };
  assert.deepEqual(projectSales([row], catalog, '202610').sales[id], [['2026-10-30', 59.94, 90000, 9]]);
  assert.equal(projectSales([{ ...row, roadNmBubun: '00001' }], catalog, '202610').sales[id], undefined);
  assert.equal(projectSales([{ ...row, aptNm: '다른 아파트' }], catalog, '202610').sales[id], undefined);
  assert.equal(projectSales([row], [{ ...catalog[0], details: { rentalShare: 100 } }], '202610').sales[id], undefined);
});

test('keeps direct trades in history but removes them and cancellations from tier benchmarks',()=>{
  const id = 'fixture-tier';
  const catalog = [{id,lawd:'99999',dong:'시험동',name:'시험아파트',parcel:'10-0'}];
  const input = {aptNm:'시험아파트',umdNm:'시험동',jibun:'10',dealYear:'2026',dealMonth:'11',
    excluUseAr:'59.95',dealAmount:'100,000',floor:'8'};
  const result=projectSales([
    {...input,dealDay:'1',dealingGbn:'직거래'},
    {...input,dealDay:'2',dealingGbn:'중개거래'},
    {...input,dealDay:'3',dealingGbn:'중개거래',cdealType:'O'},
  ],catalog,'202611');
  assert.equal(result.sales[id].length,2);
  const stale: [string,number,number,number]=['2026-11-03',59.95,100000,8];
  assert.deepEqual(reconcileTierSales(id,'시험구','시험동','202611',[...result.sales[id],stale],
    result.direct[id],result.cancelled[id]),[['2026-11-02',59.95,100000,8]]);
});
