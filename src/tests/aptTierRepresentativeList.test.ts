import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AptTierRepresentativeList } from '../../apps/apt/screens/AptLivingPriceMap';

test('renders five ordered representative complexes with no internal scrolling',()=>{
  const rows=Array.from({length:5},(_,i)=>({
    id:'k'+i,coordinates:undefined,name:'예시단지'+(i+1),price:190000-i*10000,homes:1000+i,sales:1,
    tradeKind:(i===0?1:0) as 0|1,weight:.2,representativeArea:{minimum:59,maximum:60},
    areaSource:'sales' as const,representativeHomes:undefined,
  }));
  const html=renderToStaticMarkup(createElement(AptTierRepresentativeList,{rows}));
  assert.match(html,/대표 단지 5곳/);
  assert.equal((html.match(/<li\b/g) ?? []).length,5);
  assert.match(html,/예시단지5/);
  assert.match(html,/입주권/);
  assert.doesNotMatch(html,/overflow-auto|max-h-/);
});
