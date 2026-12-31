import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { once } from 'node:events';
import express from 'express';
import compression from 'compression';
import { precompressedAssets } from '../server/precompressedAssets';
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

test('fingerprinted assets serve negotiated variants, with ranges and other paths passed through', async t => {
  const root = mkdtempSync(join(tmpdir(), 'apt-static-'));
  t.after(() => rmSync(root, {force:true, recursive:true}));
  const dir = join(root, '.apt/encoded');
  mkdirSync(dir, {recursive:true});
  const original = '/* 지도 */'.repeat(300);
  const file = 'apt-12345678.js';
  writeFileSync(join(dir, file + '.br'), brotliCompressSync(original));
  writeFileSync(join(dir, file + '.gzip'), gzipSync(original));
  const app = express();
  app.use(compression());
  app.use('/assets', precompressedAssets(root));
  app.use((_req, res) => res.status(404).end());
  const server = app.listen(0,'127.0.0.1');
  t.after(() => { server.close(); });
  await once(server,'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port + '/assets/' + file;
  for (const encoding of ['br','gzip']) {
    const response = await fetch(url,{headers:{'Accept-Encoding':encoding}});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-encoding'), encoding);
    assert.match(response.headers.get('content-type')!, /javascript/);
    assert.match(response.headers.get('cache-control')!, /immutable/);
    assert.match(response.headers.get('vary')!, /Accept-Encoding/i);
    assert.equal(await response.text(),original);
  }
  assert.equal((await fetch(url,{headers:{'Accept-Encoding':'identity'}})).status,404);
  assert.equal((await fetch(url,{headers:{Range:'bytes=0-1'}})).status,404);
  assert.equal((await fetch(url+'.br')).status,404);
  assert.equal((await fetch(url+'?v=1',{method:'HEAD',headers:{'Accept-Encoding':'br'}})).status,200);
});

test('preloads the shared map entry by its Rollup name, skipping the lazy fallback', () => {
  const html = aptLaunchPage('<head></head>', {
    '_ApartmentMarketMap-x.js': {name:'ApartmentMarketMap',isDynamicEntry:true,file:'assets/map-x.js'},
    'apps/apt/screens/AptLeafletMap.tsx': {name:'AptLeafletMap',isDynamicEntry:true,file:'assets/backup.js'},
  })({view:'map'})!;
  assert.ok(html.includes('assets/map-x.js') && !html.includes('backup'));
});
