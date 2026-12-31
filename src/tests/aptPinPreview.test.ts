import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {AptPinPreview,aptPinAnchor,aptPinDialogue,aptPinSchoolDialogue} from '../../apps/apt/screens/AptPinPreview';
import {aptMascotAdvance,aptMascotBoundary,aptMascotDisplay,aptMascotZoomVisible,aptMascotPathContained,aptMascotPhasePosition,aptMascotPosition,aptMascotSegmentLengths,aptPinWalk} from '../../apps/apt/screens/aptPinWalk';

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
  assert.equal(broad.length,3);
  assert.ok(Math.hypot(broad[1].x-100,broad[1].y-100)>=30);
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
  const leaf=file('AptLeafletMap.tsx'),market=file('ApartmentMarketMap.tsx'),kakao=file('AptKakaoMap.tsx');
  assert.match(leaf,/if \(!preserveViewport\) \{\s*instance\.fitBounds/);
  assert.match(kakao,/if \(!preserveViewport\) \{\s*map\.setBounds/);
  assert.match(leaf,/latLngToContainerPoint/);
  assert.match(kakao,/projection\.containerPointFromCoords/);
  assert.match(leaf,/instance\.on\('movestart zoomstart',onMotionStart\)/);
  assert.match(leaf,/instance\.on\('moveend',reanchor\)/);
  assert.match(kakao,/addListener\(map,'zoom_start',onMotionStart\)/);
  assert.match(kakao,/addListener\(map,'dragstart',onMotionStart\)/);
  assert.doesNotMatch(kakao,/addListener\(map,'bounds_changed',onMotionStart\)/);
  assert.match(market,/touches\.length<2\)return/);
  assert.match(market,/capture:true,passive:true/);
  assert.match(market,/addEventListener\('touchcancel',end,options\)/);
  assert.match(kakao,/addListener\(map,'idle',reanchor\)/);
  assert.match(market,/const closeDetails = \(\) => setDetailOpen\(false\)/);
  assert.doesNotMatch(leaf+market,/onDetails|hidePreview/);
  assert.match(file('aptPinPreview.css'),/\.apt-pin-mascot\{[^}]*width:42px;height:40px;max-width:none/);
  assert.match(file('aptPinPreview.css'),/data-apt-sheet-expanded="true".*visibility:hidden/);
  assert.match(file('aptPinPreview.css'),/data-offscreen="true".*pointer-events:none/);
  assert.match(file('aptPinPreview.css'),/prefers-reduced-motion:reduce.*animation:none/);
});

test('mascot names each destination and distinguishes straight, mapped and estimated distances',()=>{
  const source='https://www.openstreetmap.org/copyright';
  assert.deepEqual(aptPinDialogue({
    name:'예시단지',
    station:{grade:4,label:'신반포 2번 출구 · 경계 직선거리 155m · 보행경로 미확인',source,distanceBasis:'boundary'},
    school:{grade:4,label:'왕배초등학교 · 경계 직선거리 23m',source,distanceBasis:'boundary',schoolDistanceMetres:23.2,pending:'통학로 차도 횡단 확인 필요'},
    terrain:{grade:4,label:'주변 표본 추정 고도차 6.5m',source},
  }),['여기가 예시단지야!','신반포역 2번 출구까지 직선거리 155m야!','왕배초등학교까지 직선거리 23.2m야!','단지 주변 고도차는 6.5m야!']);
  assert.deepEqual(aptPinDialogue({
    name:'예시단지',
    station:{grade:4,label:'서울역 2번 출구 · 출입구 기준 · 최단 보행망 1,182m',source,distanceBasis:'walk'},
    school:{grade:4,label:'단지 경계 인근 도보 · 서울대은초 · 공개 보행망 588m · 거리 기준 추정',source,pending:'횡단 미확인'},
  }),['여기가 예시단지야!','서울역 2번 출구까지 보행망 기준 1,182m야!','서울대은초까지 보행망 기준 588m야!']);
});

test('mascot never presents unrelated distance, uncertain assignment or slope from relief',()=>{
  const source='https://example.org/source';
  assert.deepEqual(aptPinDialogue({
    name:'예시단지',
    station:{grade:4,label:'신반포역 · 보행망 155m'},
    school:{grade:4,label:'서울신답초 · 서울시 도보망 680m · 단지 기준 경로 미확인',source},
    terrain:{grade:5,label:'평탄 · 공개 지형 자료'},
  }),['여기가 예시단지야!']);
  assert.deepEqual(aptPinDialogue({
    name:'예시단지',schoolName:'서울구암초등학교',
    school:{grade:4,label:'서울신답초 · 직선거리 155m',source},
  }),['여기가 예시단지야!','학구도에는 서울구암초등학교로 나와!']);
  const school={grade:5,distanceBasis:'boundary-touch' as const,label:'서울위례초등학교 · 단지 경계와 맞닿음',source};
  assert.deepEqual(aptPinDialogue({name:'예시단지',school}),['여기가 예시단지야!','서울위례초등학교와 단지 경계가 맞닿아 있어!']);
  assert.deepEqual(aptPinDialogue({name:'예시단지',school:{...school,distanceBasis:'boundary',label:'서울위례초등학교 · 경계 직선거리 0m'}}),
    ['여기가 예시단지야!','지도상 서울위례초등학교까지 직선거리 0m야!']);
  assert.deepEqual(aptPinDialogue({name:'예시단지',school:{grade:4,distanceBasis:'boundary',
    label:'인덕원초 배정구역 기준 · 지도 경계 최단 직선거리 229m',schoolDistanceMetres:229.369,source}}),
  ['여기가 예시단지야!','인덕원초(해당 배정구역 기준)까지 직선거리 229.37m야!']);
  assert.deepEqual(aptPinDialogue({name:'예시단지',
    terrain:{grade:4,label:'완만 · 공개 지형 자료',source},
    terrainSample:{grade:4,label:'주변 고도차 7.9m',source},
  }),['여기가 예시단지야!','단지 주변 고도차는 7.9m야!']);
  assert.deepEqual(aptPinDialogue({name:'예시단지',terrain:{grade:4,label:'완만 · 공개 지형 자료',source}}),
    ['여기가 예시단지야!','공개 지형 자료에선 완만한 편이야!']);
});

test('the visible motion loops through the same safe segments without cutting across holes',()=>{
  const outer=[{x:20,y:40},{x:320,y:40},{x:320,y:125},{x:175,y:125},{x:175,y:280},{x:20,y:280}];
  const hole=rectangle(90,95,130,155);
  const path=aptPinWalk({x:100,y:100},[[outer,hole]],375,600,{x:65,y:180});
  assert.equal(path.length,3);
  assert.deepEqual(path[0],{x:65,y:180});
  assert.notDeepEqual(aptMascotPosition(path,1000),path[0]);
  for(let elapsed=0;elapsed<24_000;elapsed+=16){
    const {x,y}=aptMascotPosition(path,elapsed);
    assert.ok(x>20 && y>40 && x<320 && y<280 && (x<175 || y<125));
    assert.ok(x<90 || x>130 || y<95 || y>155);
  }
  const distance=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-path[i].x,p.y-path[i].y),0);
  const afterLoop=aptMascotPosition(path,2*distance/.025);
  assert.ok(Math.hypot(afterLoop.x-path[0].x,afterLoop.y-path[0].y)<1e-6);
});

test('pan and zoom reproject the same outbound and return walk phase, rather than returning to its start',()=>{
  const path=[{x:30,y:70},{x:70,y:70},{x:70,y:110}];
  const lengths=aptMascotSegmentLengths(path);
  const transforms=[
    (p:{x:number;y:number})=>({x:p.x-83,y:p.y+42}),
    (p:{x:number;y:number})=>({x:2*p.x+42,y:3*p.y-17}),
  ];
  for(const phase of [.2,.8,1.15,1.7]){
    const before=aptMascotPhasePosition(path,phase,lengths);
    for(const project of transforms){
      const after=aptMascotPhasePosition(path.map(project),phase,lengths), expected=project(before);
      assert.ok(Math.hypot(after.x-expected.x,after.y-expected.y)<1e-8);
      assert.notDeepEqual(after,project(path[0]));
    }
  }
  assert.equal(aptMascotAdvance(.5,800,80),.75);
  assert.equal(aptMascotAdvance(.5,800,160),.625);
  assert.equal(aptMascotPathContained(path,[[rectangle(20,60,90,120)]]),true);
  assert.equal(aptMascotPathContained(path,[[rectangle(20,60,90,120),rectangle(56,65,63,80)]]),false);
});

test('only changing the selected complex remounts its animation phase',()=>{
  const file=(name:string)=>readFileSync('apps/apt/screens/'+name,'utf8');
  const market=file('ApartmentMarketMap.tsx'),preview=file('AptPinPreview.tsx');
  assert.match(market,/current\?\.id===id \? current : \{[^\n]+key:\+\+previewKey\.current\}/);
  assert.match(market,/<Fragment key=\{preview.key\}><AptPinPreview/);
  assert.match(market,/current\.geoPath\.map\(projection\.project\)/);
  assert.match(preview,/const phase=useRef\(0\)/);
  assert.doesNotMatch(preview,/phase\.current\s*=\s*0|elapsed\.current|aptMascotPosition\(/);
  assert.ok(preview.includes('const walking=onPath&&!hidden&&(!stationary||!!screenBoundary)&&!preference.matches&&!bubbleFocused'));
});

test('the unsettled preview is hidden and the settled sprite fits the displayed boundary',()=>{
  const html=renderToStaticMarkup(createElement(AptPinPreview,{anchor:{x:20,y:20,width:250,height:400},name:'래미안원베일리',hidden:true}));
  assert.match(html,/style="visibility:hidden" aria-hidden="true"/);
});


test('pinch hides the complete preview when zoomed out and leaves the close-up size unchanged',()=>{
  assert.deepEqual([3,5,3].map(level=>aptMascotZoomVisible('kakao',level)),[true,false,true]);
  assert.deepEqual([17,14,17].map(level=>aptMascotZoomVisible('leaflet',level)),[true,false,true]);
  const small=[[rectangle(102,109,150,161)]];
  const view=[360,600] as const;
  assert.equal(aptMascotDisplay({x:110,y:141},undefined,small,...view).hidden,true);
  const html=renderToStaticMarkup(createElement(AptPinPreview,{anchor:{x:20,y:20,width:250,height:400},name:'래미안원베일리',hidden:true}));
  assert.match(html,/style="visibility:hidden" aria-hidden="true"/);
  assert.match(html,/class="apt-pin-mascot" width="42" height="40"/);
  const file=(name:string)=>readFileSync('apps/apt/screens/'+name,'utf8');
  assert.doesNotMatch(file('AptPinPreview.tsx')+file('aptPinPreview.css'),/apt-pin-portrait|apt-mascot-scale/);
  assert.match(file('AptKakaoMap.tsx'),/aptMascotZoomVisible\('kakao',map\.getLevel\(\)\)/);
  assert.match(file('AptLeafletMap.tsx'),/aptMascotZoomVisible\('leaflet',instance\.getZoom\(\)\)/);
});

test('short safe walk replaces a near-edge route and the normal phase survives reprojection',()=>{
  const anchor={x:110,y:141};
  const route=[{x:144,y:136},{x:176,y:136},{x:190,y:145}];
  const view=[360,600] as const;
  const full=[[rectangle(65,40,265,225)]];
  assert.equal(aptMascotDisplay(anchor,route,full,...view).path,route);
  const nearEdge=[[rectangle(96,85,202,213)]];
  const checked=aptMascotDisplay(anchor,route,nearEdge,...view).path;
  assert.ok(checked);
  assert.notEqual(checked,route);
  assert.ok(aptMascotPathContained(checked,nearEdge));
  const phase=.69;
  assert.notDeepEqual(aptMascotPhasePosition(checked,phase),checked[0]);
  assert.deepEqual(aptMascotPhasePosition(aptMascotDisplay(anchor,route,full,...view).path!,phase),aptMascotPhasePosition(route,phase));
  assert.equal(aptMascotDisplay(anchor,route,[[rectangle(500,700,650,850)]],...view).hidden,true);
});

test('the actual Wonbailey outline admits a short contained full-size walk in desktop/mobile views',()=>{
  // Public /api/apt/directory A10023043 outline, with a local affine CSS-pixel projection.
  const ring=[[37.5079198,126.995556],[37.5052935,126.9974366],[37.5043625,126.9980714],
    [37.5043006,126.9982034],[37.5049957,127.0005639],[37.5052256,127.0006958],
    [37.5091103,126.9988827],[37.5092971,126.9987676],[37.5079198,126.995556]];
  for(const [width,height] of [[393,650],[1280,760]]){
    const pixelsPerMetre=.8;
    const project=([lat,lon]:number[])=>({x:width/2+(lon-126.99795)*88400*pixelsPerMetre,y:height/2-(lat-37.5068)*111000*pixelsPerMetre});
    const outline=[[ring.map(project)]];
    const point=project([37.508006,126.996732]);
    const original=aptPinWalk(point,outline,width,height,project([37.5068,126.99795]));
    const display=aptMascotDisplay(point,original,outline,width,height);
    assert.ok(display.path,'near-edge pin must not force a stationary mascot');
    for(let phase=0;phase<2;phase+=.025){
      const {x,y}=aptMascotPhasePosition(display.path,phase);
      for(const offset of [{x:0,y:0},{x:-25,y:-47},{x:25,y:-47},{x:-25,y:7},{x:25,y:7}]){
        assert.ok(aptMascotPathContained([{x:x+offset.x,y:y+offset.y},{x:x+offset.x+.01,y:y+offset.y}],outline));
      }
    }
  }
});

test('a fallback walking path respects holes and does not use an offscreen or narrow edge',()=>{
  const shell=rectangle(0,0,210,205),hole=rectangle(92,60,109,160);
  const polygons=[[shell,hole]];
  const placement=aptMascotDisplay({x:121,y:112},[{x:121,y:112},{x:145,y:110}],polygons,300,600);
  assert.ok(placement.path);
  assert.ok(aptMascotPathContained(placement.path,polygons));
  for(const {x,y} of placement.path) assert.ok(x>134 || x<67 || y-47>160 || y+7<60);
});

test('BRT dialogue names the stop and keeps measured distances',()=>{
  assert.deepEqual(aptPinDialogue({name:'예시',station:{grade:3,source:'https://bis.sejong.go.kr',label:'BRT · 정부세종청사 · 직선거리 306m'}}),
    ['여기가 예시야!','BRT 정부세종청사까지 직선거리 306m야!']);
});
