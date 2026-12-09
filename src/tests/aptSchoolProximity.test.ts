import assert from 'node:assert/strict';
import test from 'node:test';
import eight from '../housing/aptSchoolNearEightEvidence.20261209.json';
import { applyAptSchoolProximity, reviewedAptNearEightGrade, schoolProximityGrade } from '../housing/aptSchoolProximity';
import { scoreAptLocation, type AptLocationGrade } from '../housing/aptLocationScores';
const grades:AptLocationGrade[]=Array.from({length:6},()=>({grade:null}));

test('only confirmed shared boundaries and strictly positive gaps under 10m change the score',()=>{
  const source='way/123';
  const good=schoolProximityGrade(['배정초등학교',0,source,'touch']);
  const close=schoolProximityGrade(['배정초등학교',9.998,source,'near']);
  assert.equal(good?.score,10);
  assert.equal(good?.crossings,undefined);
  assert.equal(close?.score,9);
  assert.match(close?.label ?? '',/10m 미만/);
  assert.equal(scoreAptLocation([...grades.slice(0,5),close!],0,null)[5].score,9);
  for (const value of [0,-1,10,10.01,NaN]) assert.equal(schoolProximityGrade(['배정초등학교',value,source,'near']),undefined);
  assert.equal(schoolProximityGrade(['배정초등학교',.001,source,'touch']),undefined);
  assert.equal(schoolProximityGrade(['배정초등학교',0,'node/123','touch']),undefined);
  assert.strictEqual(applyAptSchoolProximity(grades,'unverified'),grades);
});

test('Gwangmyeong boundary and both Pyeongchon gaps only change on their reviewed evidence',()=>{
  for (const [id,score] of [['A42375506',10],['catalog-51de9347cd89b7f7a9abac5f',10],['catalog-1fce91a4b4fb97bb306a93a9',10]] as const) {
    assert.equal(scoreAptLocation(applyAptSchoolProximity(grades,id),0,null)[5].score,score);
  }
});

test('an adjacent school earns 10 even without an established unique assignment',()=>{
  const g=applyAptSchoolProximity(grades,'A10021122')[5];
  assert.equal(g.score,10);
  assert.equal(g.distanceBasis,'boundary-touch');
  assert.match(g.summary ?? '',/배정 학교나 통학로 확인과는 별개/);
});

test('a positive gap up to and including exactly five metres earns ten points without claiming contact',()=>{
  const close=schoolProximityGrade(['서울고명초등학교',5,'way/381967100','near-five']);
  assert.equal(close?.score,10);
  assert.equal(close?.distanceBasis,'boundary');
  assert.equal(scoreAptLocation([...grades.slice(0,5),close!],0,null)[5].score,10);
  assert.equal(schoolProximityGrade(['초',5.00001,'way/123','near-five']),undefined);
  assert.equal(schoolProximityGrade(['초',5,'way/123','near']),undefined);
  assert.equal(schoolProximityGrade(['초',0,'way/123','near-five']),undefined);
  assert.equal(applyAptSchoolProximity(grades,'A13407104')[5].score,10);
});

test('only a road confirmed at the exact measured school gap reduces five metres or less to nine', () => {
  const road = { campus: 'way/123', metres: 5, road: '테스트길',
    streetView: 'https://www.google.com/maps/', aerial: 'https://server.arcgisonline.com/' };
  const confirmed = schoolProximityGrade(['초',5,'way/123','near-five'], road)!;
  assert.equal(confirmed.score,9);
  assert.equal(confirmed.schoolProximity,'near-five-road');
  assert.equal(confirmed.crossings,undefined);
  assert.match(confirmed.label ?? '', /차도 확인/);
  assert.equal(scoreAptLocation([...grades.slice(0,5),confirmed],0,null)[5].score,9);
  assert.equal(schoolProximityGrade(['초',5,'way/124','near-five'],road)?.score,10);
  assert.equal(schoolProximityGrade(['초',4,'way/123','near-five'],road)?.score,10);
  assert.equal(schoolProximityGrade(['초',0,'way/123','touch'],road)?.score,10);
});

test('user-approved imagery, footway and Naver coverage cases get 10 with distinct evidence', ()=>{
  const entries=Object.entries(eight) as Array<[string,{metres:number;assigned:boolean;aerial:string;footway?:string;naver?:string;mappedRoad?:boolean}]>;
  const onMap=entries.filter(([,e])=>e.footway);
  const naver=entries.filter(([,e])=>e.naver);
  assert.equal(entries.length,40);
  assert.equal(naver.length,12);
  assert.equal(naver.filter(([,e])=>e.assigned).length,10);
  assert.equal(naver.filter(([,e])=>e.mappedRoad).length,2);
  assert.equal(onMap.length,13);
  assert.equal(onMap.filter(([,e])=>e.assigned).length,12);
  assert.equal(entries.filter(([,e])=>!e.footway && !e.naver && e.assigned).length,12);
  for (const [id,e] of entries) {
    assert.ok(e.metres>5 && e.metres<=8);
    const g=scoreAptLocation(applyAptSchoolProximity(grades,id),0,null)[5];
    assert.equal(g.score,10,id);
    assert.equal(g.schoolProximity,'near-eight-reviewed');
    assert.equal(g.distanceBasis,'boundary');
    assert.equal(g.crossings,undefined);
    assert.match(g.label ?? '',e.naver ? /네이버 거리뷰 표시 없음.*우선 반영/ : e.footway ? /초품아.*차도 미확인.*우선 반영/ : /초품아.*항공사진 기준/);
    assert.equal(g.source,e.naver ?? e.footway ?? e.aerial);
    if (e.footway || e.naver) assert.doesNotMatch(g.summary ?? '',/차도가 보이지 않습니다/);
    if (e.naver) assert.match(g.summary ?? '',/차도가 없다는 뜻은 아니며/);
    if (e.mappedRoad) assert.match(g.summary ?? '',/지도상 차도 표기는 있으나/);
    if (!e.assigned) assert.match(g.summary ?? '',/배정 여부는 미확인/);
  }
  for (const id of ['A10023279','A42385302','unverified']) {
    assert.equal(reviewedAptNearEightGrade(id),undefined);
    assert.notEqual(applyAptSchoolProximity(grades,id)[5].score,10);
  }
});

test('the three roads confirmed by the owner keep 9 even without NAVER coverage',()=>{
  for (const id of ["catalog-267e97f396e368dac6b92d00","A15879502","A12104007"]) {
    assert.equal(reviewedAptNearEightGrade(id),undefined);
    assert.equal(scoreAptLocation(applyAptSchoolProximity(grades,id),0,null)[5].score,9,id);
  }
});
