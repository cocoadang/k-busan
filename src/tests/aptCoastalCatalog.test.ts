import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralDirectory, centralMapDirectory, centralStock, centralDistricts, matchCentralTrade, regionalCity} from '../housing/aptCentralCatalog';
import {centralLivingPrices} from '../housing/aptCentralTiers';
import {aptLivingPriceRanks} from '../housing/aptTierScale';
import type {Sale} from '../housing/aptBudgetSales';

test('Busan and Pohang identities, georeferences, grades, unit counts and rail/bus labels agree across both directories',()=>{
  const rows=centralDirectory(), mapped=centralMapDirectory();
  assert.equal(centralDistricts.length,24);
  assert.equal(new Set(centralDistricts).size,24);
  assert.equal(new Set(rows.map(x=>x.coordinates.join())).size,rows.length);
  assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
  assert.deepEqual(mapped.map(x=>x.id),rows.map(x=>x.id));
  const districts=new Set<string>();
  for(const [i,row] of rows.entries()){
    const x=centralStock[row.id];
    districts.add(x.lawd);
    const bus=x.lawd.startsWith('47');
    if(!bus&&!x.lawd.startsWith('26'))continue;
    assert.equal(row.region,bus?'경상북도 포항시':'부산광역시');
    assert.equal(row.central.tenure==='임대',row.details.rentalShare===100);
    assert.ok(x.homes>0&&x.approvalDate&&x.address&&x.name);
    if(x.areas)assert.equal(x.areas.reduce((a,b)=>a+b[1],0),x.homes,row.id);
    assert.deepEqual(row.grades,mapped[i].grades);
    assert.equal(row.grades.length,6);
    for(const grade of row.grades)assert.ok(grade.source&&Number.isInteger(grade.score)&&grade.score!>=0&&grade.score!<=10,row.id);
    assert.equal(row.grades[1].label?.startsWith('버스 · '),bus);
    assert.equal(row.grades[1].stationDistanceMetres,x.access[2]);
    assert.equal(row.grades[5].schoolDistanceMetres,x.access[5]);
    assert.equal(row.grades[5].schoolDistanceReference,'nearby-school');
    assert.equal(row.grades[5].schoolAssignment,undefined);
    assert.ok(!('outline' in mapped[i]));
  }
  assert.deepEqual([...districts].sort(),[...centralDistricts].sort());
});
test('identical prices in four cities tie with Seoul and never outrank a higher price',()=>{
  const chosen=['세종','대전','부산','포항'].map(city=>Object.keys(centralStock).find(id=>{
    const x=centralStock[id];
    return regionalCity(x.lawd)===city && x.homes>=400 && x.tenure==='분양';
  })!);
  const sales:Record<string,Sale[]>={};
  for(const [id,x] of Object.entries(centralStock))if(x.tenure==='임대')sales[id]=[['2026-07-02',59,990000,12]];
  for(const id of chosen)sales[id]=[['2026-07-01',59,53700,12]];
  const baseline=[{name:'압구정',price:375900},{name:'반포',price:436000},{name:'서울 A',price:53700},
    ...Array.from({length:32},(_,i)=>({name:'서울 '+i,price:Math.round(375900/1.05**(i+1))}))];
  const result=centralLivingPrices([{sales}],{baseline,minimumHouseholds:400,minimumArea:59,limit:5,
    ranks:aptLivingPriceRanks,median:rows=>rows[0].coordinates});
  assert.equal(result.centralRows.length,4);
  assert.equal(result.ranked.get('압구정')?.rank,1);
  assert.equal(result.ranked.get('반포')?.rank,1);
  for(const id of chosen){
    const tier=result.centralTiers[id];
    assert.equal(tier.rank,result.ranked.get('서울 A')!.rank);
    assert.equal(tier.priceBandRank,result.ranked.get('서울 A')!.priceBandRank);
    assert.ok(tier.rank>3);
    assert.equal(result.centralRows.find(r=>r.name===tier.name)?.score,tier.rank);
  }
  for(const key of Object.keys(result.centralTiers))assert.notEqual(centralStock[key].tenure,'임대');
});
test('never attach an ambiguous, mismatched district or rental-only coastal sale',()=>{
  for(const [id,x] of Object.entries(centralStock)){
    if(!/^(26|47)/.test(x.lawd)||!x.lots.length)continue;
    const r={aptNm:x.name,umdNm:x.dong,jibun:x.lots[0],sggCd:x.lawd};
    assert.equal(matchCentralTrade('30170',r),undefined);
    if(x.tenure==='임대')assert.notEqual(matchCentralTrade(x.lawd,r),id);
  }
});
