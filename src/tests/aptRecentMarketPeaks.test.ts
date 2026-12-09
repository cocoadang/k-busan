import assert from 'node:assert/strict';
import test from 'node:test';
import type { Firestore } from '@google-cloud/firestore';
import { calculateRecentMarketPeaks,recentMarketPeakLabel,recentMarketPeakWindow } from '../housing/aptRecentMarketPeaks';
import { createAptRecentMarketPeaksHandler } from '../housing/aptIndependentSearch';

const now=Date.parse('2026-12-08T15:00:00Z');
const id='A10023043';
const winner=['2026-09-22',133.95,1200000,22] as const;
const lesser=['2026-10-20',133.91,960000,34] as const;
const canceled=['2026-09-23',200,1400000,22] as const;
test('Korea 90-day window, same-row area, and cancellation across snapshots',()=>{
  const range=recentMarketPeakWindow(now);
  assert.deepEqual(range,{since:'2026-09-11',through:'2026-12-09',months:['202609','202610','202611','202612']});
  const {peaks:result,latestObservedContractDate}=calculateRecentMarketPeaks([
    {[id]:[[...winner],[...canceled],['2026-09-10',180,3000000,3],['2026-12-10',300,5000000,1]]},
    {[id]:[[...lesser]], A10020201:[['2026-09-11',59.99,70342,4]]},
  ],[{[id]:[canceled.join('|')]}],range);
  assert.equal(latestObservedContractDate,'2026-10-20');
  assert.deepEqual(result[id],{price:1200000,area:133.95,date:'2026-09-22'});
  assert.deepEqual(recentMarketPeakLabel(result[id]),{price:'120억',area:'133.95㎡'});
  assert.deepEqual(recentMarketPeakLabel(result.A10020201),{price:'7.0342억',area:'59.99㎡'});
});
test('map summary handler reads each bounded source once across simultaneous and later callers', async()=>{
  let archiveReads=0,districtReads=0;
  const fake={
    collection(name:string) {
      return {
        doc:(id:string)=>{assert.equal(name,'apt_market_snapshot_month_v1');return{id};},
        where:(field:string,op:string,months:string[])=>{
          assert.equal(name,'apt_sales_district_month_v1');
          assert.deepEqual([field,op,months.length],['month','in',4]);
          return {get:async()=>{districtReads++;return {docs:[{id:'11650_202609',data:()=>({
            month:'202609',fetchedAt:'2026-12-08T00:00:00Z',
            salesJson:JSON.stringify({[id]:[winner]}),
            cancelledJson:JSON.stringify({[id]:[canceled.join('|')]}),
          })}]};}};
        },
      };
    },
    getAll:async (...docs:{id:string}[])=>{
      archiveReads++;assert.equal(docs.length,4);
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
  assert.equal(archiveReads,1);assert.equal(districtReads,1);
  const response=results[0] as {peaks:Record<string,{area:number;price:number}>;since:string;latestApiSyncAt:string};
  assert.equal(response.since,'2026-09-11');assert.equal(response.latestApiSyncAt,'2026-12-08T00:00:00Z');
  assert.equal(response.peaks[id].area,133.95);assert.equal(response.peaks[id].price,1200000);
});
test('59㎡ family wins first, 84㎡ family is second, and other types use actual price per square metre',()=>{
  const s=(area:number,price:number):[string,number,number,number]=>['2026-11-01',area,price,5];
  const {peaks}=calculateRecentMarketPeaks([{
    A10020001:[s(133.95,1200000),s(84.98,575000),s(59.96,485000),s(59.9,480000)],
    A10020002:[s(133.95,1200000),s(84.98,575000),s(84.96,576000),s(58.99,450000)],
    A10020003:[s(133.95,900000),s(101.97,780000),s(85,500000)],
  }],[],recentMarketPeakWindow(now));
  assert.deepEqual(Object.values(peaks).map(x=>[x.price,x.area]),[[485000,59.96],[576000,84.96],[780000,101.97]]);
});
