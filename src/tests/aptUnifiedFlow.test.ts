import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { historicalMapIndices, surveyBand, surveyFocusIndex, surveyPeriodKey, unifiedFlowPeriods, unpackFlowSurvey } from '../housing/aptUnifiedFlow';

const sources=unpackFlowSurvey(JSON.parse(readFileSync('public/apt-legacy-price-index-v3.json','utf8')));
const modern=JSON.parse(readFileSync('public/apt-tier-flow-v5.json','utf8')).periods;
const national=sources.find(s=>s.key==='bis-all-dwellings')!;

test('one chronological timeline retains all official transaction windows and starts at 1986 Q1',()=>{
  const all=unifiedFlowPeriods(modern,sources);
  assert.deepEqual(all[0],{key:'1986-03',modernIndex:null});
  assert.deepEqual(all.filter(p=>p.modernIndex!==null).map(p=>p.key),modern.map((p:{label:string})=>p.label));
  assert.equal(new Set(all.map(p=>p.key)).size,all.length);
  const transition=all.findIndex(p=>p.modernIndex===0);
  assert.deepEqual(all.slice(transition-1,transition+1),[{key:'2005-12',modernIndex:null},{key:'2006-01',modernIndex:0}]);
  assert.equal(all.at(-1)?.key,modern.at(-1).label);
});

test('survey quarter uses its ending month and is never forward-filled',()=>{
  assert.equal(surveyPeriodKey(national,'1986-01'),'1986-03');
  assert.equal(national.series[0].values[surveyFocusIndex(national,'1986-03')],100);
  assert.equal(surveyFocusIndex(national,'1986-04'),-1);
  assert.equal(national.series[0].values[surveyFocusIndex(national,'2026-06')],344.3247);
  assert.equal(surveyFocusIndex(national,'2026-11'),-1);
  assert.equal(surveyBand(null).id,'missing');
  assert.notEqual(surveyBand(100).color,surveyBand(344.3247).color);
});

test('historic map uses only observed scales and never invents region indices',()=>{
  const earliest=historicalMapIndices(sources,'1986-03');
  assert.equal(earliest.nationwide?.value,100);
  assert.deepEqual(earliest.regions,[]);
  const onlySeoul=historicalMapIndices(sources,'2000-03');
  assert.deepEqual(onlySeoul.regions.map(r=>[r.name,r.value,r.survey.key]),[['서울',100,'seoul-apt-survey']]);
  const shared=historicalMapIndices(sources,'2005-12');
  assert.deepEqual(shared.regions.map(r=>[r.name,r.survey.key]),[['서울','reb-apartment'],['경기','reb-apartment'],['인천','reb-apartment']]);
  const firstMetro=historicalMapIndices(sources,'2003-11');
  assert.equal(firstMetro.nationwide,null);
  assert.deepEqual(firstMetro.regions.map(r=>r.value),[100,100,100]);
});
