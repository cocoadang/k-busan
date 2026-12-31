import test from 'node:test';
import assert from 'node:assert/strict';
import {centralDirectory,centralMapDirectory,centralStock} from '../housing/aptCentralCatalog';
import {regionalAccessRows} from '../housing/aptRegionalAccess';
import {scoreAptLocation,scoreAptStationDistance} from '../housing/aptLocationScores';
import zoneData from '../housing/central/access/zones.json';
import campuses from '../housing/central/access/campuses.odbl.json';
import sources from '../housing/central/access/sources.json';
import review from '../housing/central/access/proximityReview.json';
import schoolData from '../housing/central/access/schools.json';

const zones:Record<string,string[]> = zoneData;
const schools = schoolData as unknown as Record<string,[string,number[],string|null]>;
const directory = centralMapDirectory();
const rows = new Map(directory.map(x=>[x.id,x]));

test('2026 zone IDs, open school identities and like-for-like distances cover all four cities',()=>{
  assert.equal(rows.size,2488);
  assert.equal(Object.keys(zones).length,541);
  assert.equal(Object.keys(schools).length,536);
  assert.equal(sources.split.length,21);
  let multiple=0, changed=0, outside=0;
  for(const {id,grades} of directory) {
    const [zoneIds,options] = regionalAccessRows[id];
    const expected=new Set(zoneIds.flatMap(z=>zones[z]));
    assert.deepEqual(new Set(options.map(o=>o[0])),expected,id);
    assert.equal(options.length,expected.size);
    assert.equal(new Set(options.map(o=>o[2])).size,1,id);
    assert.equal(zoneIds.length>1,sources.split.includes(id));
    if(options.length>1)multiple++;
    if(options[0][0]!==centralStock[id].access[3])changed++;
    if(!expected.has(centralStock[id].access[3]))outside++;
    const g=grades[5];
    const notice=centralStock[id].schoolByBuilding;
    const defaultSchools=notice
      ? (notice.schoolYear===new Date(Date.now()+32400000).getUTCFullYear()
        ? notice.byBuilding.map(block=>block.schoolName) : undefined)
      : options.map(([sid])=>schools[sid][0]);
    assert.deepEqual(g.schoolAssignment?.schools,defaultSchools,id);
    assert.equal(g.schoolDistanceMetres,Math.min(...options.map(o=>o[1])));
    for(const [sid,m,method,a,b,q] of options) {
      assert.ok(m>0 && Number.isFinite(m));
      if(!method.endsWith('point'))assert.ok(Object.hasOwn(campuses,sid),id);
      if(method==='walk')assert.ok(a && b && (q===0||q===1) && Number.isInteger(m));
    }
    const score = [100,150,200,275,350,425,500,625,750,1000].filter(t=>g.schoolDistanceMetres!<=t).length;
    assert.equal(g.score,Math.min(8,score),id);
    assert.equal(g.crossings,undefined);
  }
  assert.deepEqual([multiple,changed,outside],[248,548,541]);
  assert.deepEqual(rows.get('A30175502')!.grades[5].schoolAssignment?.schools,['대전문성초등학교','대전문화초등학교']);
  assert.equal(rows.get('A10026042')!.grades[5].schoolAssignment!.schools.length,9);
  assert.equal(rows.get('A10028175')!.grades[5].schoolDistanceMetres,198.176);
});

test('residential references never grant adjacency and the published measured methods remain consistent',()=>{
  const counts={walk:0,center:0,boundary:0,schoolWalk:0,sites:0};
  const search=centralDirectory();
  for(const [index,row] of directory.entries()){
    const [,,trip,site]=regionalAccessRows[row.id];
    const g=row.grades[1];
    assert.deepEqual(row.grades,search[index].grades);
    assert.equal('mapReference' in row ? row.mapReference.reference : undefined,site?'https://www.openstreetmap.org/'+site:undefined);
    if(site)counts.sites++;
    counts[trip[2]]++;
    if(row.grades[5].distanceBasis==='walk')counts.schoolWalk++;
    if(trip[2]!=='center')assert.ok(site);
    if(trip[2]==='walk')assert.ok(trip[3] && (trip[4]===0||trip[4]===1) && /역/.test(g.label!));
    assert.equal(g.distanceBasis,trip[2]);
    assert.equal(g.score,scoreAptStationDistance(trip[1]));
    assert.equal(g.score,scoreAptLocation(row.grades,row.homes,10)[1].score);
  }
  assert.deepEqual(counts,{walk:30,center:1502,boundary:956,schoolWalk:42,sites:1010});
  assert.equal(Object.keys(review).length,97);
  for (const k of Object.keys(review)){
    const g=rows.get(k.split('_')[0])!.grades[5];
    assert.ok(!g.schoolProximity && g.distanceBasis!=='boundary-touch' && g.score!<=8);
  }
});

test('original supply does not become a current rental count or add nonresidential units',()=>{
  const x=rows.get('A10020002')!;
  assert.equal(x.homes,1233);
  assert.equal(x.details.rentalShare,undefined);
  assert.equal(x.central.tenure,'분양');
  assert.equal(centralStock[x.id].evidence?.rentalConflict?.initial,64);
  assert.equal(rows.get('A79178902')!.central.areas?.[0][1],485);
  assert.equal(rows.get('A61283005')!.central.areas?.reduce((n,[,m])=>n+m,0),306);
  assert.equal(rows.get('A10021261')!.details.floorAreaRatio,undefined);
  assert.deepEqual(rows.get('A10021261')!.central.ratios?.[0].values,[190.89,41.07]);
});

test('public unit schedules match residential totals and keep shared facilities separate',()=>{
  for(const [id,n,total] of [['A10023283',999,38975.32],['A61772810',160,12042.54],['A61987101',1084,47445.20]] as const){
    const row=rows.get(id)!;
    assert.equal(row.homes,n);
    assert.equal(row.central.areas?.reduce((s,[,v])=>s+v,0),n);
    assert.ok(Math.abs(row.central.areas!.reduce((s,[a,v])=>s+Number(a)*v,0)-total)<0.005);
    assert.equal(row.details.rentalShare,id==='A61772810'?0:100);
  }
  assert.equal(rows.get('A61477902')!.details.coverageRatio,19.83);
  assert.equal(rows.get('A61477902')!.details.floorAreaRatio,undefined);
});

test('reviewed blocks keep coassigned schools once and leave conflicting placements pending',()=>{
  for(const [id,expected,metres] of [
    ['A10022890',['창신초등학교','거제초등학교','금성초등학교','공덕초등학교'],462.498],
    ['A33982107',['한솔초등학교','미르초등학교'],92.726],
    ['A61202008',['운산초등학교','백운초등학교'],505.375],
    ['A60476604',['다선초등학교','다송초등학교'],397.091],
    ['A61996110',['신정초등학교','정원초등학교'],27.862],
  ] as const) {
    const g=rows.get(id)!.grades[5];
    assert.deepEqual(g.schoolAssignment?.schools,expected);
    assert.equal(g.schoolAssignment?.kind,'current_zone');
    assert.equal(g.schoolDistanceMetres,metres);
    assert.equal(g.schoolDistanceReference,'nearest-in-zone-options');
  }
  assert.deepEqual(rows.get('A61996107')!.grades[5].schoolAssignment?.schools,['정관초등학교']);
  assert.deepEqual(rows.get('A30212011')!.grades[5].schoolAssignment?.schools,['대전삼천초등학교']);
  assert.deepEqual(rows.get('A10026291')!.grades[5].schoolAssignment?.schools,['해림초등학교']);
  assert.equal(rows.get('A10026851')!.grades[5].schoolAssignment?.schools.length,8);
});

test('linked area schedules preserve the K-apt ID, residential denominator and parking inventory',()=>{
  for(const [id,homes] of [['A10022002',4043],['A10026557',753]] as const){
    const row=rows.get(id)!;
    assert.equal(row.homes,homes);
    assert.equal(row.central.areas!.reduce((n,[,v])=>n+v,0),homes);
  }
  assert.deepEqual(rows.get('A10022002')!.central.areas!.slice(-2),[['145.78',1],['147.11',6]]);
  assert.deepEqual(rows.get('A10026557')!.central.areas!.slice(0,2),[['40',33],['49.4',32]]);
  for (const [id,far,coverage,parking] of [
    ['A10022312',297.87,45.13,107],['A10028191',183.44,14.9,551],['A10024253',184.22,18.4,669],
    ['A10023538',163.5,19.9,300],['A10023910',149.8,16,340],
  ] as const){
    const row=rows.get(id)!;
    assert.equal(row.details.floorAreaRatio,far);
    assert.equal(row.details.coverageRatio,coverage);
    assert.equal(row.details.parkingPerHome,parking/row.homes);
  }
});
