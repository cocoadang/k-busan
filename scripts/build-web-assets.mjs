import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

// Keep the backup map engine available without loading it on the Kakao path.
const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const lazy = name => Object.keys(manifest).find(key =>
  manifest[key].isDynamicEntry && manifest[key].name === name);
const entry = lazy('ApartmentMarketMap');
const fallback = lazy('AptLeafletMap');
if (!entry || !fallback) throw Error('Missing map or backup chunk');
const initial = new Set();
function collect(key) {
  if (initial.has(key)) return;
  initial.add(key);
  for (const child of manifest[key].imports ?? []) collect(child);
}
collect(entry);
if (!manifest[entry].dynamicImports?.includes(fallback) ||
    [...initial].some(key => /leaflet/i.test(manifest[key].file))) {
  throw Error('Expected Leaflet only in the fallback chunk');
}

// Compress fingerprinted scripts and styles once, without exposing any extra
// files under the public /assets path or altering dynamic JSON responses.
const dest = 'dist/.apt/encoded';
mkdirSync(dest, {recursive:true});
for (const name of readdirSync('dist/assets')) {
  if (!/-[a-zA-Z0-9_-]{8,}\.(js|css)$/.test(name)) continue;
  const raw = readFileSync(join('dist/assets', name));
  if (raw.length < 1024) continue;
  writeFileSync(join(dest, name + '.br'), brotliCompressSync(raw));
  writeFileSync(join(dest, name + '.gzip'), gzipSync(raw, {level:9}));
}
