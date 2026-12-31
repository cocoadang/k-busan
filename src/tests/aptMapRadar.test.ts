import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { aptReviewedConstruction } from '../housing/aptReviewedConstruction';
import { aptMapRadar } from '../housing/aptMapRadar';
import { aptCatalogLocationGrades } from '../housing/aptCatalogFacts';
import { aptCatalogTerrainGrade } from '../housing/aptCatalogTerrain';
import { readAptLocationScore } from '../housing/aptLocationScores';

test('use explicit API facts when a reviewed market-only complex has no facts shard', () => {
  const complex = { id: 'catalog-ffffffffffffffffffffffff', name: '아크로삼성', homes: 419, approvalDate: '2025-02-14',
    marketOnly:true, grades: aptCatalogLocationGrades(419, '2025-02-14', 2026, '아크로삼성') };
  assert.deepEqual(aptMapRadar(complex, 2026).map(readAptLocationScore), [7, null, 1, 10, null, null]);
  const planned = {...complex, approvalDate:null, grades:aptCatalogLocationGrades(419, null, 2026,'아크로삼성')};
  assert.equal(readAptLocationScore(aptMapRadar(planned,2026)[3]), null);
});

test('market directory brand scores survive loading a different display name', () => {
  const complex = { id: 'catalog-ffffffffffffffffffffffff', name: '산운마을10단지 대광로제비앙',
    homes: 500, approvalDate: '2010-01-01', marketOnly: true,
    grades: aptCatalogLocationGrades(500, '2010-01-01', 2026, '산운마을10단지 대광로제비앙') };
  const facts: import('../housing/aptCatalogFacts').AptCatalogFacts =
    ['산운마을10단지', '경기도 성남시', '경기도', '성남시', '운중동', 500, '2010-01-01'];
  assert.equal(aptMapRadar(complex, 2026, { facts })[0].score, 3);
});

test('the separate Suyu Byeoksan building uses its verified builder on the static map', () => {
  const id = 'catalog-e27e9a39080b8bef84db75d6';
  const facts = JSON.parse(readFileSync('public/apt-catalog-facts/20261208/e.json', 'utf8'))[id.slice(8)];
  const complex = { id, name: facts[0], homes: facts[5], approvalDate: facts[6], marketOnly: true, grades: [] };
  assert.equal(aptMapRadar(complex, 2026, { facts })[0].score, 1);
});

test('supplemental score remains distance-only and age or school absence is not assigned 0', () => {
  const complex = { id:'catalog-000000000000000000000000', name:'테스트', homes:0, marketOnly:true, grades:[] };
  const school = ['서울테스트초', 120, 'https://www.openstreetmap.org/way/123'] as const;
  const grades = aptMapRadar(complex,2026, {school:[...school], access:{station:['테스트 1번 출구',300,'456','boundary',null]}});
  assert.deepEqual(grades.map(readAptLocationScore),[0,8,null,null,null,8]);
  assert.equal(grades[5].distanceBasis,'boundary');
});

test('new terrain records are valid, do not replace earlier survey records, and include both catalog and operating IDs', () => {
  const from = (file:string) => JSON.parse(readFileSync('public/apt-catalog-terrain/'+file+'.json','utf8'));
  const original=from('seoul-survey-v1'), additions=from('seoul-survey-dec09-supplement');
  assert.equal(Object.keys(additions).length,14);
  for (const [id,row] of Object.entries(additions)) {
    assert.match(id,/^(?:catalog-[a-f0-9]{24}|A\d{8})$/);
    assert.ok(!Object.hasOwn(original,id) && aptCatalogTerrainGrade(row));
  }
});

test('the four exact under-construction catalog entries receive a sourced map-only grade before expiry', () => {
  const asOf=new Date('2026-12-20T00:00:00+09:00');
  for (const [token,name,homes,label,expiry] of [
    ['2cd284bfdb2e5ddac15ab4d4','의왕시청역 SK VIEW IPARK',1912,'2030년 1월 입주 예정','2030-01-01'],
    ['598ce860ac986c697efa8996','서울원아이파크',2264,'2028년 7월 입주 예정','2028-07-01'],
    ['1dc98fa28ce385c20c430641','평촌자이퍼스니티',2737,'2027년 12월 입주 예정','2027-12-01'],
    ['ac34d79510a8d843bcd11809','장위 푸르지오 라디우스 파크',1637,'2027년 3월 입주 예정','2027-03-01'],
  ] as const) {
    const complex={id:'catalog-'+token,name,homes,approvalDate:null,marketOnly:true,grades:[]};
    assert.equal(aptReviewedConstruction(complex,asOf)?.label,label);
    const grade=aptMapRadar(complex,2026,{asOf})[3];
    assert.equal(grade.score,10);
    assert.equal(grade.label,'입주 전 신축 · '+label);
    assert.match(String(grade.source),/^https:/);
    assert.equal(aptReviewedConstruction({...complex,homes:homes-1},asOf),undefined);
    assert.equal(aptReviewedConstruction({...complex,name:name+' 다른 단지'},asOf),undefined);
    assert.equal(aptReviewedConstruction({...complex,approvalDate:'2026-12-01'},asOf),undefined);
    assert.equal(aptReviewedConstruction(complex,new Date(expiry+'T00:00:00+09:00')),undefined);
    const actualFacts=[name,'테스트','서울','테스트','테스트',homes,'2024-01-01'] as const;
    assert.equal(aptMapRadar(complex,2026,{asOf,facts:[...actualFacts]})[3].label,'2024-01-01');
  }
});

test('Jangwi uses the published month and expires exactly at March midnight KST',()=>{
  const complex={id:'catalog-ac34d79510a8d843bcd11809',name:'푸르지오 라디우스 파크',homes:1637,approvalDate:null,marketOnly:true,grades:[]};
  for(const time of ['2026-12-31T15:00:00Z','2027-02-28T14:59:59.999Z']){
    const grade=aptMapRadar(complex,2027,{asOf:new Date(time)})[3];
    assert.equal(grade.score,10);
    assert.equal(grade.label,'입주 전 신축 · 2027년 3월 입주 예정');
  }
  const after=aptMapRadar(complex,2027,{asOf:new Date('2027-02-28T15:00:00Z')})[3];
  assert.equal(readAptLocationScore(after),null);
});
