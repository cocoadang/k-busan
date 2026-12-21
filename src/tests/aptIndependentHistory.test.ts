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

test('includes verified Chang-dong brokerage receipts in the right month and respects cancellations',()=>{
  const verified = ['2026-09-01',66.56,90500,10] as const;
  const september = reconcileTierSales('A13204105','도봉구','창동','202609',[],[],[]);
  assert.ok(september.some(row=>row.join('|')===verified.join('|')));
  assert.ok(september.every(row=>row[0].startsWith('2026-09')));
  const reconciled = reconcileTierSales('A13204105','도봉구','창동','202609',september,[],[verified.join('|')]);
  assert.ok(!reconciled.some(row=>row.join('|')===verified.join('|')));
});

test('exact MOLIT ownership aliases resolve only on their verified legal lot and supplied road',()=>{
  const common={dealYear:'2026',dealMonth:'10',dealDay:'10',excluUseAr:'84.8000',dealAmount:'58,500',floor:'10'};
  const fixtures=[
    {
      complex:{id:'A42270608',name:'소새울역중흥S클래스',lawd:'41194',dong:'소사본동',parcel:'411-1',address:'경기도 부천시 소사구 소사동로72번길 32'},
      row:{aptNm:'소새울역중흥에스클래스',sggCd:'41194',umdNm:'소사본동',jibun:'411-1',roadNm:'소사동로72번길',roadNmBonbun:'00032',roadNmBubun:'00000'},
    },
    {
      complex:{id:'A42375506',name:'광명하안주공6단지',lawd:'41210',dong:'하안동',parcel:'296-0',address:'경기도 광명시 금당로 11'},
      row:{aptNm:'주공6',sggCd:'41210',umdNm:'하안동',jibun:'296',roadNm:'금당로',roadNmBonbun:'00011',roadNmBubun:'00000'},
    },
  ];
  for(const {complex:c,row} of fixtures) {
    const input={...common,...row};
    const light={...input,roadNm:'',roadNmBonbun:'',roadNmBubun:''};
    const expected:[string,number,number,number]=['2026-10-10',84.8,58500,10];
    assert.deepEqual(projectSales([input,light],[c],'202610').sales[c.id],[expected,expected]);
    for(const mutation of [
      {jibun:'999'}, {jibun:''}, {umdNm:'다른동'}, {aptNm:'다른아파트'}, {sggCd:'99999'}, {roadNmBonbun:'99999'},
    ]) assert.equal(projectSales([{...input,...mutation}],[c],'202610').sales[c.id],undefined);
    assert.equal(projectSales([input],[{...c,parcel:'999'}],'202610').sales[c.id],undefined);
    const cancelled=projectSales([{...input,cdealDay:'20261126'}],[c],'202610');
    assert.equal(cancelled.sales[c.id],undefined);
    assert.deepEqual(cancelled.cancelled[c.id],[expected.join('|')]);
    const report={lawd:c.lawd,month:'202610',salesJson:'{}',cancelledJson:JSON.stringify(cancelled.cancelled),fetchedAt:'',unresolved:[]};
    assert.deepEqual(projectAptHistoryMonth(c.id,c.parcel,'202610',[expected],report).rows,[]);
  }
});
