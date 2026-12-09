import assert from 'node:assert/strict';
import test from 'node:test';
import type { Sale } from '../housing/aptBudgetSales';
import { aptMarketCatalogMonthKey,aptMarketImportSource,buildAptMarketArchivePlan,canonicalAptMarketArchive,projectAptMarketStoredRows } from '../housing/aptMarketImportPlan';

const alias='catalog-5d74e47161b6e725d8e9cf50', id='A10026227';
const s=(date:string,area:number,price:number,floor=5):Sale=>[date,area,price,floor];
const recent=s('2026-10-27',84.79,500000);
const cancelled=s('2026-09-17',84.79,490000);
const kept=s('2026-11-13',84.85,509000);
const live=s('2026-12-05',84.85,510000);
const src={id:alias,officialAptId:id,source:aptMarketImportSource,officialSince:'2025-12-01',officialThrough:'2026-11-30',rows:[recent,cancelled,recent]};
const day=(month:string)=>new Map([[month,{month,importSchema:'apt-market-catalog-v1',salesJson:JSON.stringify({A10020000:[s('2026-10-05',59.95,100000)]})}]]);

test('canonical identity merges saved and archive once, carries cancellations and does not displace neighboring DB data',()=>{
  const archive=canonicalAptMarketArchive([src],{});
  assert.equal(archive.aliasMap.get(alias),id);
  assert.equal(archive.ids.has(alias),false);
  const stored=new Map([[id,{salesJson:JSON.stringify([recent,kept]),cancelledKeys:[cancelled.join('|')],officialTo:'2026-12-07',historySource:'legacy',asksJson:'unchanged'}]]);
  const liveRows=projectAptMarketStoredRows([{salesJson:JSON.stringify({[id]:[live],A10020000:[kept]})}],new Set([id]));
  const plan=buildAptMarketArchivePlan(archive,stored,day('202610'),liveRows);
  const canonical=plan.histories.get(id)!;
  assert.equal(canonical.salesJson,JSON.stringify([recent,kept,live]));
  assert.deepEqual(canonical.cancelledKeys,[cancelled.join('|')]);
  assert.equal(canonical.officialTo,'2026-12-07');
  assert.equal(canonical.historySource,'legacy');
  assert.ok(!Object.hasOwn(canonical,'asksJson'));
  const month=JSON.parse(String(plan.months.get('202610')?.salesJson));
  assert.deepEqual(month[id],[recent]);
  assert.equal(month.A10020000.length,1);
  assert.equal(aptMarketCatalogMonthKey('202610'),'catalog-v1_202610');
  const repeat=buildAptMarketArchivePlan(archive,plan.histories,plan.months,liveRows);
  assert.deepEqual(repeat.histories,plan.histories);
  assert.deepEqual(repeat.months,plan.months);
  assert.equal(repeat.stats.added,0);
});

test('collision, invalid source/date, and preexisting wrong month schema stop the import',()=>{
  assert.throws(()=>canonicalAptMarketArchive([src],{[alias]:'A10026228'}),/ALIAS_CONFLICT/);
  assert.throws(()=>canonicalAptMarketArchive([src,{...src,id,officialAptId:undefined}],{}),/SOURCE_ID_COLLISION/);
  assert.throws(()=>canonicalAptMarketArchive([{...src,source:'https://x.invalid/'}],{}),/SOURCE_UNVERIFIED/);
  assert.throws(()=>canonicalAptMarketArchive([{...src,rows:[s('2025-11-30',59,100)]}],{}),/OUTSIDE_COVERAGE/);
  const archive=canonicalAptMarketArchive([src],{});
  assert.throws(()=>buildAptMarketArchivePlan(archive,new Map([[alias,{}]]),new Map()),/LIVE_ALIAS_COLLISION/);
  assert.throws(()=>buildAptMarketArchivePlan(archive,new Map(),new Map([['202610',{month:'202611',importSchema:'wrong'}]])),/MONTH_COLLISION/);
});
