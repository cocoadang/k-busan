import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectPlannedRoute, type PlannedRouteCandidate, type ReviewedRouteSource} from '../../ops/apt_planned_route_intake';
const at=(minute:string)=>'2026-12-17T08:'+minute+':00+09:00';
const point=(id:string,lat:number)=>({id,lat,lon:127});
const [a,b,c,d]=[point('gate',37.41),point('rail-a',37.42),point('rail-b',37.5),point('office',37.51)];
const sources:ReviewedRouteSource[]=[{id:'walk',url:'https://example.org/graph',licenceUrl:'https://example.org/licence',reusable:true,uses:['walk'],observedAt:at('00')},{id:'rail',url:'https://example.org/schedule',licenceUrl:'https://example.org/licence',reusable:true,uses:['schedule'],observedAt:at('00')}];
const route:PlannedRouteCandidate={evidenceKind:'dated-timetable-plan',origin:a,destination:d,departure:at('05'),arrival:at('36'),legs:[
  {kind:'walk',from:a,to:b,departed:at('05'),arrived:at('11'),sourceId:'walk'},
  {kind:'wait',from:b,to:b,departed:at('11'),arrived:at('15'),sourceId:'rail',waitBasis:'scheduled-departure'},
  {kind:'rail',from:b,to:c,departed:at('15'),arrived:at('30'),sourceId:'rail'},
  {kind:'walk',from:c,to:d,departed:at('30'),arrived:at('36'),sourceId:'walk'},
]};
test('offline intake admits a complete reviewed planned route but cannot make it rank eligible',()=>{
  const result=inspectPlannedRoute(route,sources);
  assert.equal(result.rankEligible,false);
  assert.equal(result.minutes,31);
  assert.deepEqual(result.sourceIds,['walk','rail']);
});
test('offline intake rejects missing source grants, partial legs, mismatched coordinates, waits or times',()=>{
  assert.throws(()=>inspectPlannedRoute(route,sources.slice(0,1)),/reusable/);
  assert.throws(()=>inspectPlannedRoute({...route,legs:route.legs.slice(0,3)},sources),/Incomplete/);
  for(const [index,change] of [[1,{waitBasis:undefined}],[3,{departed:at('31')}],[3,{to:{...d,lat:37.52}}],[3,{arrived:'2026-02-30T08:36:00+09:00'}]] as const) {
    const legs=route.legs.map((leg,i)=>i===index?{...leg,...change}:leg);
    assert.throws(()=>inspectPlannedRoute({...route,legs},sources));
  }
});
