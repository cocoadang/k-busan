import assert from 'node:assert/strict';
import test from 'node:test';
import { aptCatalogMarketDirectory } from '../housing/aptOfficialTierMarket';
import { aptRankedJointSchool, type JointSchoolPoints } from '../housing/aptRankedJointSchool';
import raw from '../housing/aptRankedJointSchool.20261221.json';

const asOf=new Date('2026-12-21T22:00:00+09:00');
const points=raw as Readonly<Record<string,JointSchoolPoints>>;
const catalogue=aptCatalogMarketDirectory(asOf);
const empty={grade:null,score:null};
test('Apt ranking chooses the minimum among all official joint-zone points with a common baseline',()=>{
  assert.equal(Object.keys(points).length,8);
  for(const [id, record] of Object.entries(points)){
    const found=catalogue.find(row=>row.id===id)!;
    const least=[...record.options].sort((a,b)=>a.metres-b.metres)[0];
    assert.equal(found.grades[5].schoolDistanceMetres,least.metres,id);
    assert.equal(found.grades[5].distanceBasis,'center',id);
    assert.ok((found.grades[5].score??11)<=8,id);
    assert.match(found.grades[5].label??'',new RegExp('^'+least.name),id);
    assert.equal(aptRankedJointSchool(empty,{...found,address:found.address+' 변경'},undefined,undefined,record,asOf),empty,id);
    assert.equal(aptRankedJointSchool(empty,{...found,outline:[]},undefined,undefined,record,asOf),empty,id);
    assert.equal(aptRankedJointSchool(empty,found,undefined,undefined,record,new Date('2027-03-01T00:00:00+09:00')),empty,id);
    const known={grade:1,score:0,source:'https://example.com/existing'};
    assert.equal(aptRankedJointSchool(known,found,undefined,undefined,record,asOf),known,id);
  }
});
test('whole-boundary 2027 case uses the closest school; partial cadastral outline does not qualify',()=>{
  const full=catalogue.find(r=>r.id==='catalog-c0c6b388a518471fe27a71d3')!;
  assert.equal(full.grades[5].distanceBasis,'boundary');
  assert.equal(full.grades[5].schoolDistanceMetres,301.815);
  assert.equal(full.grades[5].score,6);
  assert.equal(full.catalogJointSchool2027?.options.length,2);
  const partial=catalogue.find(r=>r.id==='catalog-5b693594d444e85b51194bf1')!;
  assert.equal(partial.grades[5].score,null);
});
