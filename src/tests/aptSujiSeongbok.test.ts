import assert from 'node:assert/strict';
import test from 'node:test';
import {aptLivingPriceRows,type AptTierComplex,type AptTierVerifiedRow} from '../housing/aptLivingPriceMap';
import {aptCatalogMarketTierLink,aptCatalogMarketHistory,officialAptTierBoundary} from '../housing/aptOfficialTierMarket';
import {verifiedAptBatchReferenceBoundary} from '../housing/aptBatchMapBoundaries';
import locations from '../housing/aptTierExpansionRepresentativeLocations.json';
import expansion from '../housing/aptExpansionComparables.json';

test('Seongbok and Suji station areas do not share representatives or drop their verified links',()=>{
  const district='용인시 수지구';
  const directory:AptTierComplex[]=[
    {id:'A10025412',name:'성복역 롯데캐슬 골드타운',district,dong:'성복동',homes:2356,coordinates:[37.3127195,127.0834275]},
    {id:'A10026839',name:'e편한세상 수지아파트',district,dong:'풍덕천동',homes:1237,coordinates:[37.3157609,127.0853024]},
    {id:'A10025481',name:'동천센트럴자이아파트',district,dong:'동천동',homes:1057,coordinates:[37.3401,127.0972]},
    {id:'A44898708',name:'신정마을주공1단지아파트',district,dong:'풍덕천동',homes:1044,coordinates:[37.3213667,127.0915574]},
  ];
  const {rows}=aptLivingPriceRows({
    directory,
    prices:{A10025412:[['2026-11-14',84.9,196000,10]],A10026839:[['2026-10-11',84.8,180000,9]],
      A10025481:[['2026-11-10',59.9,200000,9]],A44898708:[['2026-11-10',59.9,133000,8]]},
    months:['202512',...Array.from({length:11},(_,i)=>'2026'+String(i+1).padStart(2,'0'))],
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    referenceHouseholds:expansion.homes,
    representativeLocations:{...expansion.coordinates,...locations.coordinates},
    verifiedSupplement:expansion.rows.filter(r=>r[0]===district) as unknown as AptTierVerifiedRow[],
  });
  const sb=rows.find(r=>r.name==='성복')!;
  const sj=rows.find(r=>r.name==='수지')!;
  assert.ok(sb.price && sj.price);
  const names=(r:typeof sb)=>r.rankedComparisons.map(x=>x.name);
  assert.ok(names(sb).includes('e편한세상 수지아파트'));
  assert.ok(names(sb).includes('성복역 롯데캐슬 골드타운'));
  assert.ok(!names(sb).some(n=>n.includes('동천센트럴자이')));
  assert.ok(names(sj).includes('수지파크푸르지오'));
  assert.ok(names(sj).includes('신정마을주공1단지아파트'));
  assert.ok(names(sb).every(n=>!names(sj).includes(n)));
  for (const [r,name,id,count] of [
    [sb,'정자뜰마을태영데시앙1차','catalog-a59a6b929c2a0874f2d4b1f1',41],
    [sj,'래미안수지이스트파크','catalog-79273606ecd64ef93120a810',70],
  ] as const) {
    const item=r.rankedComparisons.find(x=>x.name===name)!;
    assert.ok(item.coordinates);
    assert.equal(aptCatalogMarketTierLink(r.name,item),id);
    assert.equal(officialAptTierBoundary(r.name,item)?.outlineSource,'vworld');
    assert.equal(aptCatalogMarketHistory(id)?.rows.length,count);
  }
  const parkna=sb.rankedComparisons.find(x=>x.name==='성복역 롯데캐슬파크나인아파트');
  assert.ok(parkna);
  assert.equal(aptCatalogMarketTierLink(sb.name,parkna),'catalog-339a5bb7f01d775aa9635a28');
  assert.equal(verifiedAptBatchReferenceBoundary(sb.name,parkna.name,parkna.coordinates)?.outlineSource,'osm');
});
