import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {AptPinPreview,aptPinAnchor,aptPinSchoolDialogue} from '../../apps/apt/screens/AptPinPreview';
import {aptMascotBoundary,aptPinWalk} from '../../apps/apt/screens/aptPinWalk';

const rectangle=(left:number,top:number,right:number,bottom:number)=>[
  {x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom},
];

test('Apt mascot starts with compact dialogue and no transaction information',()=>{
  const anchor=aptPinAnchor({left:13,top:40,width:12,height:12},{left:0,top:0,width:360,height:600});
  const html=renderToStaticMarkup(createElement(AptPinPreview,{anchor,name:'래미안원베일리',homes:2990}));
  assert.match(html,/여기가 래미안원베일리야!/);
  assert.match(html,/aria-pressed="false" title="말풍선 자동 전환 일시정지"/);
  assert.doesNotMatch(html,/다음 말풍선|›/);
  assert.match(html,/<img aria-hidden="true" alt="" class="apt-pin-mascot" width="42" height="40" src="\/assets\/dsoom-lime-mascot-v1\.webp" draggable="false"/);
  assert.doesNotMatch(html,/자세히/);
  assert.doesNotMatch(html,/실거래|만원|㎡|통근|초품아/);
});

test('single verified dialogue shows no pause control or placeholder',()=>{
  const anchor={x:80,y:100,width:360,height:600};
  const html=renderToStaticMarkup(createElement(AptPinPreview,{anchor,name:'예시단지',stationary:true}));
  assert.match(html,/여기가 예시단지야!/);
  assert.doesNotMatch(html,/<button|다음 말풍선|›/);
});

test('walk contains two bounded stops and rejects small, absent or non-authoritative boundaries',()=>{
  const broad=aptPinWalk({x:100,y:100},[[rectangle(30,30,200,200)]],360,640);
  assert.equal(broad.length,2);
  assert.ok(Math.hypot(broad[0].x-100,broad[0].y-100)>=30);
  assert.deepEqual(aptPinWalk({x:100,y:100},[[rectangle(90,90,110,110)]],360,640),[]);
  assert.deepEqual(aptPinWalk({x:5,y:5},[[rectangle(30,30,200,200)]],360,640),[]);
  const patch=rectangle(99,99,145,145), hole=rectangle(105,99.5,106,145);
  assert.deepEqual(aptPinWalk({x:100,y:100},[[patch,hole]],360,640),[]);
  assert.equal(aptMascotBoundary('sales_plan'),false);
});

test('only evidence of verified adjacent walk without crossings permits 초품아 dialogue',()=>{
  const checked={grade:5,distanceBasis:'walk' as const,adjacentSchool:true as const,crossings:0,
    source:'https://example.org/source',label:'학교 · 교문까지 보행로 확인'};
  assert.equal(aptPinSchoolDialogue(checked),true);
  const legacy={...checked,distanceBasis:undefined,label:'관문초등학교 · 단지 인접 · 차도 횡단 없음',
    summary:'관문초 방향 보행 연결로. 입주민 통학 후기에서 통로를 통한 무횡단 등교를 확인했다. 해당 통로의 실측 거리는 미확인.'};
  assert.equal(aptPinSchoolDialogue(legacy),true);
  assert.equal(aptPinSchoolDialogue({...legacy,summary:'학교 경계까지 거리만 확인.'}),false);
  assert.equal(aptPinSchoolDialogue({grade:3,distanceBasis:'boundary',label:'서울잠원초등학교 · 경계 직선거리 283m',pending:'횡단 미확인'}),false);
  assert.equal(aptPinSchoolDialogue({...checked,distanceBasis:'boundary'}),false);
  assert.equal(aptPinSchoolDialogue({...checked,label:'학교 · 경계까지 보행 추정'}),false);
  assert.equal(aptPinSchoolDialogue({...checked,crossings:1}),false);
  assert.equal(aptPinSchoolDialogue({...checked,source:undefined}),false);
});

test('both map engines project only checked outlines and retain viewport in preview',()=>{
  const file=(name:string)=>readFileSync('apps/apt/screens/'+name,'utf8');
  const leaf=file('ApartmentMarketMap.tsx'),kakao=file('AptKakaoMap.tsx');
  assert.match(leaf,/if \(!preserveViewport\) \{\s*instance\.fitBounds/);
  assert.match(kakao,/if \(!preserveViewport\) \{\s*map\.setBounds/);
  assert.match(leaf,/latLngToContainerPoint/);
  assert.match(kakao,/projection\.containerPointFromCoords/);
  assert.match(leaf,/instance\.on\('move zoom',reanchor\)/);
  assert.match(kakao,/addListener\(map,'bounds_changed',reanchor\)/);
  assert.match(leaf,/const closeDetails = \(\) => setDetailOpen\(false\)/);
  assert.doesNotMatch(leaf,/onDetails|hidePreview/);
  assert.match(file('aptPinPreview.css'),/\.apt-pin-mascot\{[^}]*width:42px;height:40px;max-width:none/);
  assert.match(file('aptPinPreview.css'),/data-apt-sheet-expanded="true".*visibility:hidden/);
  assert.match(file('aptPinPreview.css'),/data-offscreen="true".*pointer-events:none/);
  assert.match(file('aptPinPreview.css'),/prefers-reduced-motion:reduce.*transition:none/);
});
