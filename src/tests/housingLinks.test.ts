import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ProjectTimelineView} from '../../apps/redevelopment/screens/ProjectTimelineView';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getHousingLink,getHousingMapLink,getHousingApartmentLink} from '../utils/housingLinks';
test('Chokjin project links to its own lineage rather than another apartment',()=>{
 const url=new URL(getHousingLink('chokjin-3')!.href);
 assert.equal(url.searchParams.get('view'),'REDEVELOPMENT');
 assert.equal(url.searchParams.get('lineage'),'chokjin3_redevelopment');
 assert.equal(url.searchParams.get('complex'),null);
});
test('Samik project links to the existing Samick apartment asset; unrelated projects stay unlinked',()=>{
 const url=new URL(getHousingLink('samik-beach')!.href);
 assert.equal(url.searchParams.get('complex'),'busan_samick_beach');
 for (const id of ['gwacheon-5','gwacheon-89','gwacheon-10','udong-3','unknown']) assert.equal(getHousingLink(id),null);
});
test('map price links preserve the selected 59/84 group in both direct and project links',()=>{
 for(const area of ['59','84'] as const){
  assert.equal(new URL(getHousingApartmentLink('busan_samick_beach',area)!).searchParams.get('areaCategory'),area);
  assert.equal(new URL(getHousingApartmentLink('busan_centum_park_2',area)!).searchParams.get('areaCategory'),area);
  assert.equal(new URL(getHousingLink('samik-beach',area)!.href).searchParams.get('areaCategory'),area);
 }
});

import { HOUSING_DESTINATIONS } from '../data/housingDestinations';
import { parseDashboardHash, formatDashboardHash } from '../../apps/redevelopment/screens/Phase3Dashboard';

test('map menu has a shareable route without changing the existing default or project route', () => {
 assert.deepEqual(parseDashboardHash('#/housing/chokjin-3'), {tab:'housing',projectId:'chokjin-3'});
 assert.deepEqual(parseDashboardHash('#/housing/samik-beach?place=busan_centum_park_1'), {tab:'housing',projectId:'samik-beach'});
 assert.equal(formatDashboardHash('housing','samik-beach'),'#/housing/samik-beach');
 assert.equal(parseDashboardHash('').tab,'plans');
 for(const id of ['chokjin-3','samik-beach','gwacheon-89']){
   const migrated=parseDashboardHash('#/status/'+id);
   assert.deepEqual(migrated,{tab:'timeline',projectId:id});
   assert.equal(formatDashboardHash(migrated.tab,migrated.projectId),'#/timeline/'+id);
 }
 assert.deepEqual(parseDashboardHash('#/status/%C0'),{tab:'timeline',projectId:'chokjin-3'});
});

test('all 31 apartment destinations point to registered price selections; each region opens the map', () => {
 assert.equal(HOUSING_DESTINATIONS.length,31);
 assert.equal(new Set(HOUSING_DESTINATIONS.map(c=>c.id)).size,31);
 const regions=new Set(HOUSING_DESTINATIONS.map(c=>c.region)); assert.equal(regions.size,13);
 for(const c of HOUSING_DESTINATIONS){
  const url=new URL(getHousingApartmentLink(c.id)!);
  assert.equal(url.origin,'https://k-housing-5he2zcaska-du.a.run.app');
  assert.equal(url.searchParams.get('view'),'ANALYSIS');
  assert.equal(url.searchParams.get('complex'),c.id);
 }
 for(const region of regions){const u=new URL(getHousingMapLink(region));assert.equal(u.searchParams.get('view'),'MAP');assert.equal(u.searchParams.get('region'),region);}
 assert.equal(new URL(getHousingMapLink()).searchParams.get('region'),null);
 assert.equal(getHousingApartmentLink('udong-3'),null);
 assert.equal(getHousingApartmentLink('chokjin-3'),null);
 assert.equal(getHousingApartmentLink('unknown'),null);
});

test('the timeline labels project type and preserves only applicable analysis links', () => {
 const render = (id: string) => renderToStaticMarkup(createElement(ProjectTimelineView,{
   selectedProjectId:id, onSelectProject:()=>{}, events:[],
 }));
 assert.match(render('chokjin-3'), />재개발<.*사업성 분석 보기/);
 assert.match(render('samik-beach'), />재건축<.*실거래가 분석 보기/);
 assert.doesNotMatch(render('udong-3'), /사업성 분석 보기|실거래가 분석 보기/);
});
