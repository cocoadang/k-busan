import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../housing/aptGbisCommuteDisplay.20261220.json';
import { aptGbisDisplayCommute, type AptGbisDisplayBundle } from '../housing/aptGbisDisplayEstimate';
import { aptWorkplaceHubs } from '../housing/aptWorkplaceHubs';
import { findAptMatches, type SearchQuery } from '../housing/aptSearchMatches';
import type { AptTransitNetwork } from '../housing/aptTransitRouting';
import type { Sale } from '../housing/aptBudgetSales';

const bundle = data as unknown as AptGbisDisplayBundle;
const home = {id:'A10022299', name:'판교해링턴', coordinates:bundle.rows.A10022299.coordinates,
  grades:Array.from({length:6},()=>({grade:3}))};
const hub = aptWorkplaceHubs.find(h=>h.hub==='판교')!;
const atHub = {...home,id:'near-station',coordinates:hub.coordinates};
const network: AptTransitNetwork = {updatedOn:bundle.railEdition,lines:['test'],stations:[hub.coordinates],edges:[],
  gbisDisplayEstimates:bundle};
const query: SearchQuery = {minimum:0, maximum:100000, workplaces:[{number:1,place:hub}]};
const listings: Sale[] = [['2026-11-03',59,80000,9]];
const feed = {directory:[home,atHub],prices:{A10022299:listings,'near-station':listings}};

test('published data contains exactly the validated cohort and distinct complete known hub pairs', () => {
  assert.equal(Object.keys(bundle.rows).length,111);
  assert.equal(Object.values(bundle.rows).reduce((a,b)=>a+Object.keys(b.hubs).length,0),444);
  assert.equal(new Set(Object.keys(bundle.rows)).size,111);
  for (const row of Object.values(bundle.rows)) {
    assert.deepEqual(Object.keys(row.hubs).sort(),aptWorkplaceHubs.map(h=>h.hub).sort());
  }
  assert.equal(Object.hasOwn(bundle.rows,'A10022826'),false);
  assert.equal(Object.hasOwn(bundle.rows,'A45676501'),false);
});

test('stale or shifted identities and custom office coordinates do not get a fixed hub estimate', () => {
  assert.equal(aptGbisDisplayCommute(network,home,hub)?.minutes,33.86);
  assert.equal(aptGbisDisplayCommute({...network,updatedOn:'2026-12-01'},home,hub),null);
  assert.equal(aptGbisDisplayCommute(network,{...home,id:'unknown'},hub),null);
  assert.equal(aptGbisDisplayCommute(network,{...home,coordinates:[37.45,127.08]},hub),null);
  assert.equal(aptGbisDisplayCommute(network,home,{...hub,hub:undefined}),null);
  assert.equal(aptGbisDisplayCommute(network,home,{...hub,coordinates:[37.45,127.08]}),null);
});

test('display-only estimates leave scores, eligibility, ordering and existing rail/walk untouched', () => {
  const baseline = findAptMatches(query,feed,{...network,gbisDisplayEstimates:undefined});
  const actual = findAptMatches(query,feed,network);
  const {gbisDisplayCommutes: estimate,...blank} = actual.find(r=>r.complex.id===home.id)!;
  assert.equal(estimate[0]?.source,'gbis-display-only');
  assert.equal(blank.commutes[0],null);
  assert.deepEqual(actual.map(({gbisDisplayCommutes: ignored,...r})=>r),
    baseline.map(({gbisDisplayCommutes: ignored,...r})=>r));
  assert.equal(actual.find(r=>r.complex.id===atHub.id)?.gbisDisplayCommutes[0],null);
  const nowHasWalk = {...home, coordinates:hub.coordinates};
  const overlapping = {...network,gbisDisplayEstimates:{...bundle,rows:{...bundle.rows,
    [home.id]:{...bundle.rows[home.id],coordinates:hub.coordinates}}}};
  const updated = findAptMatches(query,{...feed,directory:[nowHasWalk]},overlapping)[0];
  assert.equal(updated.commutes[0]?.mode,'walk');
  assert.equal(updated.gbisDisplayCommutes[0],null);
});
