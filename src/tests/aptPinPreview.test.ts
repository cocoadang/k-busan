import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { AptPinPreview, aptPinAnchor, aptPinSaleFact } from '../../apps/apt/screens/AptPinPreview';

test('Apt preview is immediately named and shows only saved transaction evidence', () => {
  const anchor=aptPinAnchor({left:12,top:40,width:12,height:12},{left:0,top:0,width:360,height:600});
  assert.equal(anchor.below,true);
  assert.equal(anchor.x,18);
  assert.ok(anchor.dx>0);
  assert.equal(anchor.mascotLeft,false);
  assert.equal(aptPinAnchor({left:343,top:40,width:12,height:12},{left:0,top:0,width:360,height:600}).mascotLeft,true);
  const props={name:'테스트자이',anchor,onDetails:()=>{}};
  const hidden=renderToStaticMarkup(createElement(AptPinPreview,props));
  assert.match(hidden,/테스트자이.*자세히/);
  assert.doesNotMatch(hidden,/직선거리|통근|예상|추천/);
  assert.equal(aptPinSaleFact({date:'미확인',area:84,price:10000,older:false}),null);
  assert.equal(aptPinSaleFact({date:'2026-11-17',area:84,price:10000,older:true}),null);
  const html=renderToStaticMarkup(createElement(AptPinPreview,{...props,sale:{date:'2026-11-17',area:59.9,price:300000,older:false}}));
  assert.match(html,/2026-11-17 매매 · 전용 59.9㎡ · 300,000만원/);
});

test('Apt map entry wires both engines, viewport lock and reduced-motion treatment',()=>{
  const file=(name:string)=>readFileSync('apps/apt/screens/'+name,'utf8');
  const leaf=file('ApartmentMarketMap.tsx'), kakao=file('AptKakaoMap.tsx');
  assert.match(leaf,/ref=\{mapHost\}/);
  assert.match(leaf,/if \(!preserveViewport\) instance\.fitBounds/);
  assert.match(kakao,/if \(!preserveViewport\) \{ map\.setCenter\(position\); map\.setLevel\(3\); \}/);
  assert.match(kakao,/if \(!preserveViewport\) \{\s*map\.setBounds\(bounds, 24\);\s*if \(map\.getLevel\(\) < 3\) map\.setLevel\(3\);\s*\}/);
  assert.match(leaf,/instance\.on\('dragstart zoomstart',onMapMotion\)/);
  assert.match(kakao,/addListener\(map,'dragstart',onMapMotion\)/);
  assert.match(leaf,/hidePreview\(\);setDetailOpen\(true\)/);
  assert.match(file('aptPinPreview.css'),/prefers-reduced-motion:reduce.*animation:none/);
});
