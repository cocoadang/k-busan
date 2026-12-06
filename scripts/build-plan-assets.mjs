import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const source = path.resolve('assets/plans');
const files = Object.fromEntries(readdirSync(source, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(source, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort()
  .map(name => {
    if (!/^[A-Za-z0-9]+\/[a-z0-9-]+\.webp$/.test(name)) throw Error(`Invalid plan asset: ${name}`);
    return [name, createHash('sha256').update(readFileSync(path.join(source, name))).digest('hex')];
  }));
const revision = createHash('sha256').update(JSON.stringify(files)).digest('hex');
const manifest = JSON.stringify({ revision, files }, null, 2) + '\n';

const destination = process.argv[2];
if (!destination) throw Error('A plan build destination is required');

if (process.argv.includes('--cdn')) {
  const snapshot = path.join(destination, revision);
  mkdirSync(snapshot, { recursive: true });
  cpSync(source, path.join(snapshot, 'assets/plans'), { recursive: true });
  writeFileSync(path.join(snapshot, 'manifest.json'), manifest);
} else {
  mkdirSync(path.join(destination, 'assets'), { recursive: true });
  cpSync(source, path.join(destination, 'assets/plans'), { recursive: true });
  writeFileSync(path.join(destination, 'plan-manifest.json'), manifest);
}
console.log(`Prepared ${Object.keys(files).length} plans (${revision})`);
