import test from 'node:test';
import assert from 'node:assert/strict';
import type { Firestore } from '@google-cloud/firestore';
import { canonicalSavedCatalogId, parseReadyAptCatalogIndex, readSavedCatalogHistory } from '../housing/aptMarketCatalogStore';

const catalog='catalog-111111111111111111111111';
const primary='A10024913';
const item={id:primary,catalogId:catalog,name:'검증 단지',address:'서울특별시 강남구',homes:450,
  coordinates:[37.5,127.01],marketOnly:true,grades:[]};
const ready={status:'READY',schema:'apt-market-catalog-v1',archiveSha256:'a'.repeat(64), identityCount:1,historyCount:2,
  directoryJson:JSON.stringify([item]),aliasesJson:JSON.stringify({[catalog]:primary})};

test('separates pre-cutover state from a verified canonical catalog and rejects conflicting IDs',()=>{
  assert.equal(parseReadyAptCatalogIndex({...ready,status:'BUILDING'}),null);
  const index=parseReadyAptCatalogIndex(ready);
  assert.equal(canonicalSavedCatalogId(index,catalog),primary);
  assert.equal(canonicalSavedCatalogId(index,'A10020000'),'A10020000');
  assert.equal(index?.directory.length,1);
  assert.throws(()=>parseReadyAptCatalogIndex({...ready,identityCount:2}));
  assert.throws(()=>parseReadyAptCatalogIndex({...ready,aliasesJson:JSON.stringify({[catalog]:'A10025410'})}));
});

test('canonical Firestore reads suppress stored cancellation and exact duplicate and preserve asks',async()=>{
  const row=['2026-09-22',59.96,485000,10], canceled=['2026-10-14',84.98,800000,5];
  const value={aptMarketCanonicalId:primary,salesJson:JSON.stringify([row,row,canceled]),cancelledKeys:[canceled.join('|')],
    asksJson:'[{"amount":100}]',historySource:'https://rt.molit.go.kr/pt/xls/xls.do',officialTo:'2026-11-30'};
  const store={collection:(name:string)=>{assert.equal(name,'apt_market_history_v1');
    return {doc:(id:string)=>{assert.equal(id,primary);return {get:async()=>({data:()=>value})};}};}} as unknown as Firestore;
  const result=await readSavedCatalogHistory(store,primary);
  assert.deepEqual(result.rows,[row]);assert.deepEqual(result.asks,[{amount:100}]);
  assert.equal(result.officialThrough,'2026-11-30');
});
