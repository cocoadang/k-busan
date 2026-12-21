import assert from 'node:assert/strict';
import test from 'node:test';
import { flowRanking, type TierFlow } from '../housing/aptTierFlow';
import { flowMapLocations, flowMapMarker, flowIndexBand, flowChangeMarker, flowChangeBand, formatFlowChange } from '../housing/aptTierFlowMapBands';
import { aptLivingPriceColor } from '../housing/aptLivingPriceMap';
import { aptMarketMapColor } from '../housing/aptMarketMapStyle';

const data:TierFlow={version:5,anchor:'기준',periods:[],
  areas:{
    기준:{district:'서울',total:1,sample:[],points:[null,[2500,2]],coordinates:[37.525,127.025]},
    비교:{district:'서울',total:1,sample:[],points:[[1500,1],[2000,3]],coordinates:[37.52,127.022]},
    좌표없음:{district:'서울',total:1,sample:[],points:[[6000,1],[999,1]]},
  },sources:{seoul:'',molit:''}};

test('relative marker bands use fixed boundaries with the same-period anchor',()=>{
  assert.equal(flowIndexBand(19.9).id,'below20');
  for (const min of [20,40,60,80,100]) assert.equal(flowIndexBand(min).id,String(min));
  assert.equal(flowIndexBand(100.5).id,'100');
  assert.equal(flowMapMarker(data,'비교',1).band.id,'80');
  assert.equal(flowMapMarker(data,'비교',1).label,'비교 · 80.0');
  assert.equal(flowMapMarker(data,'기준',1).index,100);
  assert.equal(flowMapMarker(data,'기준',1).color,aptLivingPriceColor(1,6).fill);
  assert.equal(flowMapMarker(data,'비교',1).color,aptMarketMapColor(0.8).fill);
  assert.notEqual(flowMapMarker(data,'비교',1).color,flowMapMarker(data,'비교',1).band.color);
  for (const invalid of [null,0,undefined,-1,NaN,Infinity]) assert.equal(flowIndexBand(invalid).id,'missing');
});

test('missing anchor greys all map markers, including those with sales',()=>{
  assert.equal(flowMapMarker(data,'기준',0).band.id,'missing');
  assert.equal(flowMapMarker(data,'비교',0).band.id,'missing');
  assert.equal(flowMapMarker(data,'비교',0).index,null);
  assert.equal(flowMapMarker(data,'비교',0).indexText,'자료 없음');
  assert.deepEqual(flowRanking(data,0).filter(row=>row.relative!==null),[]);
  assert.equal(flowRanking(data,1)[0].relative,100);
  assert.deepEqual(flowMapLocations(data).map(row=>row.name),['기준','비교']);
});

test('change map compares full windows as index points against each period’s anchor',()=>{
  const complete:TierFlow={
    ...data,
    periods:[6,6,4].map(months=>({months,label:'',start:'',end:''})),
    areas:{...data.areas,기준:{...data.areas.기준,points:[[3000,1],[2500,2],[2000,2]]}},
  };
  assert.equal(flowChangeMarker(complete,'비교',0,1).label,'비교 · +30.0p');
  assert.equal(flowChangeMarker(complete,'비교',0,1).band.id,'rise-10');
  assert.equal(flowChangeMarker(complete,'기준',0,1).band.id,'flat');
  assert.equal(flowChangeMarker({...data,periods:complete.periods},'비교',0,1).band.id,'missing');
  assert.equal(flowChangeMarker(complete,'비교',0,2).band.id,'missing');
  assert.equal(flowChangeMarker(complete,'비교',1,1).band.id,'missing');
  assert.equal(flowChangeMarker(complete,'비교',1,0).band.id,'missing');
  assert.equal(flowChangeBand(-10).id,'fall-10');
  assert.equal(flowChangeBand(-2.5).id,'fall');
  assert.equal(flowChangeBand(0.04).id,'flat');
  assert.equal(formatFlowChange(-4.6),'−4.6p');
});
