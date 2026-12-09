import assert from 'node:assert/strict';
import test from 'node:test';
import { flowRanking, type TierFlow } from '../housing/aptTierFlow';
import { flowMapLocations, flowMapMarker, flowPriceBand } from '../housing/aptTierFlowMapBands';

const data:TierFlow={version:2,anchor:'기준',periods:[],
  areas:{
    기준:{district:'서울',total:1,sample:[],points:[null,[2500,2]],coordinates:[37.525,127.025]},
    비교:{district:'서울',total:1,sample:[],points:[[1500,1],[2000,3]],coordinates:[37.52,127.022]},
    좌표없음:{district:'서울',total:1,sample:[],points:[[6000,1],[999,1]]},
  },sources:{seoul:'',molit:''}};

test('absolute marker bands use inclusive fixed starts and do not recalibrate to other areas or time',()=>{
  assert.equal(flowPriceBand(999).id,'below1000');
  for (const min of [1000,2000,3000,4000,5000]) assert.equal(flowPriceBand(min).id,String(min));
  assert.equal(flowPriceBand(3050).id,'3000');
  assert.equal(flowMapMarker(data,'비교',0).band.id,'1000');
  assert.equal(flowMapMarker(data,'비교',1).band.id,'2000');
  assert.equal(flowMapMarker(data,'비교',1).label,'비교 · 2,000만원/㎡');
  for (const invalid of [null,0,undefined,-1,NaN,Infinity]) assert.equal(flowPriceBand(invalid).id,'missing');
});

test('missing historical prices are grey, and do not prevent absolute rankings when the anchor is missing',()=>{
  assert.equal(flowMapMarker(data,'기준',0).band.id,'missing');
  assert.equal(flowMapMarker(data,'기준',0).price,null);
  assert.deepEqual(flowRanking(data,0).map(({name,rank,relative})=>[name,rank,relative]),[
    ['좌표없음',1,null],['비교',2,null],
  ]);
  assert.equal(flowRanking(data,1)[0].relative,100);
  assert.deepEqual(flowMapLocations(data).map(row=>row.name),['기준','비교']);
});
