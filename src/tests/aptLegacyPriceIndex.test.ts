import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const survey=JSON.parse(readFileSync('public/apt-legacy-price-index-v1.json','utf8'));
const month=(d:string)=>Number(d.slice(0,4))*12+Number(d.slice(5));

test('public historical survey data keep origin, property types, time frequency, and base separate',()=>{
  assert.equal(survey.version,1);
  const [apartments,allHomes]=survey.surveys;
  assert.equal(apartments.key,'reb-apartment');
  assert.equal(allHomes.key,'bis-all-dwellings');
  for (const a of survey.surveys) {
    assert.equal(a.dates[0],a.baseline);
    assert.ok(a.originalSourceSha256.match(/^[0-9a-f]{64}$/));
    assert.ok(a.series.every((s:{values:number[]})=>s.values.length===a.dates.length && s.values[0]===100 && s.values.every(value=>value>0 && Number.isFinite(value))));
    for(let i=1;i<a.dates.length;i++) assert.equal(month(a.dates[i])-month(a.dates[i-1]),a.frequency==='month'?1:3);
  }
  assert.equal(apartments.dates[0],'2003-11');
  assert.equal(apartments.dates.at(-1),'2005-12');
  assert.deepEqual(apartments.series.map((s:{name:string})=>s.name),['서울','경기','인천']);
  assert.deepEqual(apartments.series.map((s:{values:number[]})=>s.values.at(-1)),[106.6786,103.0766,97.181]);
  assert.equal(allHomes.dates[0],'1986-01');
  assert.equal(allHomes.dates.at(-1),'2005-10');
  assert.equal(allHomes.series[0].values.at(-1),193.9551);
});
