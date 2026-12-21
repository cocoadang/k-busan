import assert from 'node:assert/strict';
import test from 'node:test';
import type { Firestore } from '@google-cloud/firestore';
import { calculateRecentMarketPeaks,recentMarketPeakLabel,recentMarketPeakWindow } from '../housing/aptRecentMarketPeaks';
import { aptRecentMarketPinText } from '../../apps/apt/screens/aptRecentMarketPin';
import { aptCatalogMarketHistory } from '../housing/aptOfficialTierMarket';
import { createAptRecentMarketPeaksHandler } from '../housing/aptIndependentSearch';

const now=Date.parse('2026-12-08T15:00:00Z');
const id='A10023043';
const winner=['2026-09-22',133.95,1200000,22] as const;
const lesser=['2026-10-20',133.91,960000,34] as const;
const canceled=['2026-09-23',200,1400000,22] as const;
const twin=['2026-09-25',84.6043,200000,9] as const;
const survivingId='A10024719';
const unresolvedId='A10020004';
test('Korea 90-day window, same-row area, and cancellation across snapshots',()=>{
  const range=recentMarketPeakWindow(now);
  assert.equal(range.since,'2026-09-11');assert.equal(range.through,'2026-12-09');
  assert.equal(range.fallbackSince,'2025-12-10');assert.equal(range.months.length,13);
  assert.deepEqual(range.recentMonths,['202609','202610','202611','202612']);
  const {peaks:result,latestObservedContractDate}=calculateRecentMarketPeaks([
    {[id]:[[...winner],[...canceled],['2026-09-10',180,3000000,3],['2026-12-10',300,5000000,1]]},
    {[id]:[[...lesser]], A10020201:[['2026-09-11',59.99,70342,4]]},
  ],[{[id]:[canceled.join('|')]}],range);
  assert.equal(latestObservedContractDate,'2026-10-20');
  assert.deepEqual(result[id],{price:1200000,area:133.95,date:'2026-09-22',older:false});
  assert.deepEqual(recentMarketPeakLabel(result[id]),{price:'120억',area:'133.95㎡'});
  assert.deepEqual(recentMarketPeakLabel(result.A10020201),{price:'7.0342억',area:'59.99㎡'});
});
test('map summary handler reads each bounded source once across simultaneous and later callers', async()=>{
  let archiveReads=0,recentDistrictReads=0,olderDistrictReads=0;
  const fake={
    collection(name:string) {
      return {
        doc:(id:string)=>{assert.equal(name,'apt_market_snapshot_month_v1');return{id};},
        where:(field:string,op:string,months:string[])=>{
          assert.equal(name,'apt_sales_district_month_v1');
          assert.deepEqual([field,op],['month','in']);
          if(months[0]==='202512') {
            assert.equal(months.length,9);
            return {get:async()=>{olderDistrictReads++;return {docs:[{id:'11650_202602',data:()=>({
              month:'202602',fetchedAt:'2026-06-01T00:00:00Z',
              salesJson:JSON.stringify({A10020230:[['2026-02-27',59.8151,356300,7]]}),
            })}]};}};
          }
          assert.equal(months.length,4);
          return {get:async()=>{recentDistrictReads++;return {docs:[{id:'11650_202609',data:()=>({
            month:'202609',fetchedAt:'2026-12-08T00:00:00Z',
            salesJson:JSON.stringify({[id]:[winner],[survivingId]:[twin],[unresolvedId]:[twin]}),
            cancelledJson:JSON.stringify({[id]:[canceled.join('|')],[survivingId]:[twin.join('|')],[unresolvedId]:[twin.join('|')]}),
            unresolved:[unresolvedId],
          })}]};}};
        },
      };
    },
    getAll:async (...docs:{id:string}[])=>{
      archiveReads++;assert.equal(docs.length,13);assert.equal(docs[0].id,'202512');
      return docs.map(doc=>({...doc,get:(field:string)=>field==='salesJson'&&doc.id==='202609'
        ?JSON.stringify({[id]:[canceled]}) : undefined}));
    },
  } as unknown as Firestore;
  const handler=createAptRecentMarketPeaksHandler(()=>fake,()=>now);
  const results:unknown[]=[];
  const request=()=>handler({} as never,{
    setHeader:()=>{},json:(data:unknown)=>results.push(data),
    status:(status:number)=>{throw new Error('unexpected status '+status);},
  } as never,()=>{});
  await Promise.all([request(),request()]);
  await request();
  assert.equal(results.length,3);
  assert.equal(archiveReads,1);assert.equal(recentDistrictReads,1);assert.equal(olderDistrictReads,1);
  const response=results[0] as {peaks:Record<string,{area:number;price:number;older:boolean}>;since:string;latestApiSyncAt:string;fallbackSince:string;basis:string};
  assert.equal(response.since,'2026-09-11');assert.equal(response.fallbackSince,'2025-12-10');assert.equal(response.basis,'sqm-90d-fallback-365d-v3');assert.equal(response.latestApiSyncAt,'2026-12-08T00:00:00Z');
  assert.deepEqual(response.peaks.A10020230,{price:356300,area:59.8151,date:'2026-02-27',older:true});
  const forestId='catalog-ed08ad7506a7e1e8598ceb58';
  const [date,area,price]=aptCatalogMarketHistory(forestId)!.rows[0];
  assert.deepEqual(response.peaks[forestId],{price,area,date,older:false});
  assert.equal(response.peaks[forestId].area, 59.9925);
  assert.deepEqual(aptRecentMarketPinText('서울숲아이파크리버포레1차', {date,price,area,older:false}), {
    first:'30.2억', second:'59.99㎡', title:'서울숲아이파크리버포레1차 · 최근 90일 ㎡당 최고 실거래 30.2억 · 전용 59.99㎡',
  });
  assert.equal(response.peaks[id].area,133.95);assert.equal(response.peaks[id].price,1200000);
  assert.deepEqual(response.peaks[survivingId],{price:200000,area:84.6043,date:'2026-09-25',older:false});
  assert.equal(response.peaks[unresolvedId],undefined);
});
test('selects highest price per square metre across all types, and uses older records only without recent sales',()=>{
  const s=(date:string,area:number,price:number):[string,number,number,number]=>[date,area,price,5];
  const cancel=s('2026-05-12',120,1000000);
  const {peaks}=calculateRecentMarketPeaks([{
    A10020001:[s('2026-10-11',133.95,1200000),s('2026-11-01',84.98,575000),s('2026-11-01',59.96,1000000),s('2026-04-15',201,2000000)],
    A10020002:[s('2025-12-10',133.95,900000),s('2026-08-20',58.99,550000),cancel,s('2025-12-09',200.1,2000000)],
    A10020003:[s('2025-12-09',59,300000)],
    A10020004:[s('2026-09-10',85,500000), s('2026-09-11',101.97,300000)],
  }],[{A10020002:[cancel.join('|')]}],recentMarketPeakWindow(now));
  assert.deepEqual(peaks.A10020001,{price:1000000,area:59.96,date:'2026-11-01',older:false});
  assert.deepEqual(peaks.A10020002,{price:550000,area:58.99,date:'2026-08-20',older:true});
  assert.equal(peaks.A10020003,undefined);
  assert.deepEqual(peaks.A10020004,{price:300000,area:101.97,date:'2026-09-11',older:false});
});
