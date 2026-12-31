import assert from 'node:assert/strict';
import test from 'node:test';
import {centralDirectory, centralMapDirectory, centralStock} from '../housing/aptCentralCatalog';

test('registered site ratios and independently computed ratios keep distinct provenance',()=>{
  const search = new Map(centralDirectory().map(row => [row.id,row]));
  const map = new Map(centralMapDirectory().map(row => [row.id,row]));
  const direct = search.get('A60475903')!;
  assert.deepEqual(centralStock[direct.id].ratios,[277.59,73.03]);
  assert.equal(direct.homes,937);
  assert.equal(direct.details.floorAreaRatio,Math.round(126265.7/45486*10000)/100);
  assert.equal(direct.details.coverageRatio,Math.round(33220.0435/45486*10000)/100);
  assert.deepEqual(map.get(direct.id)!.details,direct.details);
  const ref = search.get('A61375702')!;
  assert.equal(ref.homes,1180);
  assert.deepEqual(centralStock[ref.id].ratios,[null,null]);
  assert.deepEqual(ref.central.ratios?.[0].values,[108429.8,8022.59].map(area=>Math.round(area/35683*10000)/100));
  assert.deepEqual(map.get(ref.id)!.central.ratios,ref.central.ratios);
});

test('2026 Indong notice covers each residential building once and keeps one-way choice separate',()=>{
  const id='A30076903';
  const record=centralDirectory().find(row=>row.id===id)!;
  const notice=record.central.schoolByBuilding!;
  assert.deepEqual(centralMapDirectory().find(row=>row.id===id)!.central.schoolByBuilding,notice);
  assert.equal(notice.schoolYear,2026);
  assert.equal(record.central.blocks,10);
  assert.deepEqual(notice.byBuilding.map(r=>[r.schoolId,r.buildingNumbers]),[
    ['B000003349',[101,102,103,104]], ['B000003346',[105,106,107,108,109,110]],
  ]);
  assert.equal(notice.oneWayChoice?.schoolId,'B000003355');
  assert.equal(notice.oneWayChoice?.defaultAssignment,false);
});

test('official exclusive areas match all residential units without counting shops or reallocating shared parking',()=>{
  for (const [id,homes,blocks,total,parking,management] of [
    ['A60711001',380,6,23550.75,296,397], ['A10021079',192,3,11971.61,100,193],
  ] as const) {
    const row=centralDirectory().find(x=>x.id===id)!;
    const map=centralMapDirectory().find(x=>x.id===id)!;
    assert.deepEqual(row.central,map.central);
    assert.equal(row.homes,homes);
    assert.equal(row.central.blocks,blocks);
    assert.equal(row.central.areas!.reduce((n,[,v])=>n+v,0),homes);
    assert.equal(row.central.areas!.reduce((a,[m,v])=>a+Math.round(Number(m)*100)*v,0),Math.round(total*100));
    assert.equal(row.details.parkingPerHome,parking/management);
    assert.equal(row.details.rentalShare,0);
  }
});
