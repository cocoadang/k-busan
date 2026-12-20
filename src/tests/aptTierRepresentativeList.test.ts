import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AptTierAssignedMembers, AptTierRepresentativeList } from '../../apps/apt/screens/AptLivingPriceMap';

test('renders five ordered representative complexes with no internal scrolling',()=>{
  const rows=Array.from({length:5},(_,i)=>({
    id:'k'+i,coordinates:undefined,name:'예시단지'+(i+1),price:190000-i*10000,homes:1000+i,sales:1,
    tradeKind:(i===0?1:0) as 0|1,weight:.2,representativeArea:{minimum:59,maximum:60},
    areaSource:'sales' as const,representativeHomes:undefined,
  }));
  const html=renderToStaticMarkup(createElement(AptTierRepresentativeList,{rows,price:250100}));
  assert.match(html,/대표 단지 5곳/);
  assert.equal((html.match(/<li\b/g) ?? []).length,5);
  assert.match(html,/예시단지5/);
  assert.match(html,/data-tier-price="summary"[^>]*><span[^>]*>\(59㎡ 환산 <\/span>25\.01억<span/);
  assert.equal((html.match(/data-tier-price="complex"/g) ?? []).length,5);
  assert.match(html,/text-right[^>]*data-tier-price="summary"/);
  assert.match(html,/1,000세대<\/span>/);
  assert.equal((html.match(/59㎡ 환산/g) ?? []).length,1);
  assert.doesNotMatch(html,/입주권|매매|59~60㎡|20%/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(AptTierRepresentativeList,{rows,price:null})), /\(59㎡ 환산/);
  assert.doesNotMatch(html,/overflow-auto|max-h-/);
});

test('first supply prices have their own label and do not become a tier observation',()=>{
  const html=renderToStaticMarkup(createElement(AptTierRepresentativeList,{rows:[],price:null,unpriced:[{
    name:'더샵 분당티에르원', homes:873, price:null, sales:0, source:'https://example.com',
    projectReference:'https://example.com', moveIn:'2027년 10월', parcel:'정자동 88', rightsCheckedThrough:'2026-12-07',
    marketId:'catalog-reference', supply:{notice:'https://example.com',bands:[[66,191000,197400]]}
  }]}));
  assert.match(html,/최초 분양가/);
  assert.match(html,/거래 미확인/);
  assert.match(html,/19\.1억 ~ 19\.74억/);
  assert.doesNotMatch(html,/data-tier-price/);
});

test('keeps internal complex links but does not render external project links or fallback names as external links',()=>{
  const rows=[{
    marketId:'catalog-exact',name:'실거래 단지',price:135000,sales:1,homes:800,coordinates:undefined,
    tradeKind:2 as const,weight:1,representativeArea:{minimum:59,maximum:60},areaSource:'sales' as const,
    representativeHomes:undefined,projectReference:'https://example.com/project',
  }];
  const unpriced=[{
    name:'거래 미확인 단지',homes:450,price:null,sales:0 as const,source:'https://example.com',
    projectReference:'https://example.com/unpriced',moveIn:'2028년',parcel:'예시동',rightsCheckedThrough:'2026-12-10',
  }];
  const html=renderToStaticMarkup(createElement(AptTierRepresentativeList,{rows,unpriced,price:135000}));
  assert.match(html,/href="\/\?view=map&amp;complex=catalog-exact"/);
  assert.match(html,/거래 미확인 단지/);
  assert.doesNotMatch(html,/사업정보|example\.com/);
});


test('renders assigned member names and verified map links alongside the representative section',()=>{
  const area='도곡';
  const members=Array.from({length:5},(_,i)=>({id:`assigned-${i}`,name:`배정단지 ${i+1}`,homes:500+i}));
  const html=renderToStaticMarkup(createElement(AptTierAssignedMembers,{area,members}));
  assert.match(html,/도곡 생활권 배정 단지 5곳/);
  assert.equal((html.match(/<li\b/g) ?? []).length,5);
  assert.match(html,/href="\/\?view=map&amp;complex=assigned-0"/);
  assert.match(html,/<details[^>]*>.*나머지 2곳.*assigned-4/);
  assert.doesNotMatch(html,/급지 대표 단지|data-tier-price/);
  assert.equal(renderToStaticMarkup(createElement(AptTierAssignedMembers,{area,members:[]})),'');
});
