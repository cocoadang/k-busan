import assert from 'node:assert/strict';
import test from 'node:test';
import { createAptSearchLoader } from '../../apps/apt/screens/aptSearchLoader';

const salesUrl = '/api/apt/search';
const tiersUrl = '/api/apt/living-prices?view=recommendation';
const sales = {revision:'v1', directory:[], prices:{}, mapSearch:{recordedSaleIds:['a']}};
const tiers = {revision:'v1', tiers:{a:1,b:2}, centralTiers:{a:3}};
const ok = (url:string) => Response.json(url===salesUrl ? sales : tiers);

test('first nonblank edit starts both full feeds once, submit shares each promise without renewing its TTL', async t=>{
  const calls:string[]=[];
  t.mock.method(globalThis,'fetch',async (url:string)=>{ calls.push(url); return ok(url); });
  let now=100;
  const loader=createAptSearchLoader(()=>now);
  loader.prepare(' ');
  assert.deepEqual(calls,[]);
  loader.prepare('5');
  loader.prepare('5.6');
  loader.prepare('서울');
  assert.deepEqual(calls,[salesUrl,tiersUrl]);
  const submitted=loader.sales.read();
  assert.equal(loader.sales.read(),submitted);
  const ranking=loader.tiers.read();
  assert.equal(loader.tiers.read(),ranking);
  assert.deepEqual(await submitted,sales);
  assert.deepEqual(await ranking,{...tiers,tiers:{a:3,b:2}});
  now+=59_999;
  assert.equal(loader.sales.read(),submitted);
  now++;
  assert.equal(loader.sales.fresh(),false);
  assert.equal(loader.tiers.fresh(),false);
  await Promise.all([loader.sales.read(),loader.tiers.read()]);
  assert.deepEqual(calls,[salesUrl,tiersUrl,salesUrl,tiersUrl]);
});

test('save-data and very slow connections defer downloads until explicit submit', async t=>{
  const calls:string[]=[];
  t.mock.method(globalThis,'fetch',async (url:string)=>{ calls.push(url); return ok(url); });
  const loader=createAptSearchLoader();
  loader.prepare('5',{saveData:true});
  loader.prepare('6',{effectiveType:'2g'});
  loader.prepare('7',{effectiveType:'slow-2g'});
  assert.deepEqual(calls,[]);
  await Promise.all([loader.sales.read(),loader.tiers.read()]);
  assert.deepEqual(calls,[salesUrl,tiersUrl]);
});

test('failed downloads wait for submit to retry and a mismatched tier revision can be invalidated separately',async t=>{
  const calls:string[]=[];
  t.mock.method(globalThis,'fetch',async (url:string)=>{
    calls.push(url);
    if(calls.length===1) return new Response(null,{status:503});
    if(calls.length===2) return Response.json({revision:'v1',tiers:[]});
    return ok(url);
  });
  const loader=createAptSearchLoader();
  loader.prepare('첫 검색');
  await Promise.all([assert.rejects(loader.sales.read(),/APT_SEARCH_UNAVAILABLE/),assert.rejects(loader.tiers.read(),/APT_TIER_INVALID/)]);
  assert.ok(!loader.sales.fresh() && !loader.tiers.fresh());
  loader.prepare('추가 입력');
  assert.deepEqual(calls,[salesUrl,tiersUrl]);
  await Promise.all([loader.sales.read(),loader.tiers.read()]);
  loader.tiers.clear();
  await Promise.all([loader.sales.read(),loader.tiers.read()]);
  assert.deepEqual(calls,[salesUrl,tiersUrl,salesUrl,tiersUrl,tiersUrl]);
});
