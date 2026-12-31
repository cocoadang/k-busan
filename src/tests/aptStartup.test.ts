import test from 'node:test';
import assert from 'node:assert/strict';
import { aptLaunchPage } from '../server/aptLaunchPage';
import { readMarketPins } from '../housing/aptMarketPins';

const launch = aptLaunchPage('<head><script src="/assets/apt-123.js"></script></head>', {
  'apps/apt/screens/ApartmentMarketMap.tsx': {file:'assets/map-123.js', imports:['entry','map'],css:['assets/map-123.css']},
  'apps/apt/screens/AptLivingPriceMap.tsx': {file:'assets/tiers-123.js', imports:['entry']},
  entry: {file:'assets/apt-123.js'},
  map: {file:'assets/map-123.js', imports:['entry','map']},
});

test('preload hints stay on the requested view, reference hashed assets once and omit untrusted IDs',()=>{
  for (const view of [undefined,'flow','search','redevelopment']) assert.equal(launch({view}),undefined);
  for (const query of [{view:'tiers'},{view:'map',layer:'living'}]) {
    const page = launch(query)!;
    assert.ok(page.includes('tiers-123.js') && !page.includes('view=pins') && !page.includes('map-123.js'));
  }
  const page = launch({view:'map',complex:'A10023043'})!;
  for (const file of ['map-123.js','map-123.css','apt-123.js']) assert.equal(page.split(file).length,2);
  assert.equal(page.split('view=pins').length,3);
  assert.equal(page.split('view=detail&amp;id=A10023043').length,2);
  assert.ok(!page.includes('tiers-123'));
  for(const complex of [['A10023043'],'A10023043"><script>','../secret',null]) {
    assert.ok(!launch({view:'map',complex})!.includes('view=detail'));
  }
});

test('market snapshot rejects duplicate IDs, missing coordinates and live fields',()=>{
  const row = {id:'A10000001',name:'test',coordinates:[35,129]};
  const snapshot = (...directory:unknown[]) => readMarketPins(Buffer.from(JSON.stringify({directory})));
  assert.ok(snapshot(row).ids.has(row.id));
  for(const make of [()=>snapshot(row,row),()=>snapshot({...row,grades:[]}),()=>snapshot({...row,coordinates:null})])
    assert.throws(make,/APT_PIN_SNAPSHOT_INVALID/);
});
