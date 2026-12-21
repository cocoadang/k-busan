import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import path from 'node:path';
import { createApiSecurity, PUBLIC_DATA_CACHE_CONTROL } from '../security/apiSecurity.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { imageSize } from 'image-size';
import { resolvePlanAsset } from '../utils/planAssets.ts';
import { registerPlanAssetRoutes } from '../server/planAssetRoutes.ts';
import { getAllProjectPlanConfigs } from '../data/projects/planRegistry.ts';
import { mergeDocumentsNewestFirst } from '../storage/firestoreService.ts';
import { parseDashboardHash, formatDashboardHash } from '../../apps/redevelopment/screens/Phase3Dashboard.tsx';

async function withServer(app: express.Express, run: (base: string) => Promise<void>) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', r));
  try { await run(`http://127.0.0.1:${(server.address() as { port: number }).port}`); }
  finally { await new Promise<void>((r) => server.close(() => r())); }
}

test('one client hitting its public quota does not block other clients', async () => {
  const app = express();
  app.use(createApiSecurity({ production: true, secret: () => 's', clientLimit: 2, publicLimit: 100 }));
  app.all('*', (_req, res) => res.json({ ok: true }));
  await withServer(app, async (base) => {
    const as = (ip: string) => fetch(base + '/api/registry', { headers: { 'X-Forwarded-For': ip } });
    assert.equal((await as('1.1.1.1')).status, 200);
    assert.equal((await as('1.1.1.1')).status, 200);
    assert.equal((await as('1.1.1.1')).status, 429);
    assert.equal((await as('2.2.2.2')).status, 200);
  });
});

test('public data is briefly cacheable; health, status and admin calls are not', async () => {
  const app = express();
  app.use(createApiSecurity({ production: true, secret: () => 's' }));
  app.all('*', (_req, res) => res.json({ ok: true }));
  await withServer(app, async (base) => {
    assert.equal((await fetch(base + '/api/storage/overview')).headers.get('cache-control'), PUBLIC_DATA_CACHE_CONTROL);
    assert.equal((await fetch(base + '/api/health')).headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(base + '/api/status')).headers.get('cache-control'), 'no-store');
    const admin = await fetch(base + '/api/jobs/poll', { headers: { Authorization: 'Bearer s' } });
    assert.equal(admin.headers.get('cache-control'), 'no-store');
  });
});

test('historical plan URLs resolve to WebP and missing assets return 404', async () => {
  const root = path.join(process.cwd(), 'assets/plans');
  assert.equal(resolvePlanAsset(root, '/chokjin3/배치도.jpg'), '/chokjin3/site-plan.webp');
  assert.equal(resolvePlanAsset(root, '/chokjin3/../chokjin3/site-plan.webp'), null);
  assert.equal(resolvePlanAsset(root, '/%E0%A4%A'), null);

  const app = express();
  registerPlanAssetRoutes(app);
  await withServer(app, async base => {
    const url = base + encodeURI('/assets/plans/chokjin3/98d-2층.jfif.webp');
    const redirect = await fetch(url, { redirect: 'manual' });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('location'), '/assets/plans/chokjin3/98d-2.webp');
    const image = await fetch(url, { headers: { Accept: 'image/webp' } });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/webp');
    assert.equal(imageSize(Buffer.from(await image.arrayBuffer())).type, 'webp');
    assert.equal((await fetch(base + '/assets/plans/chokjin3/missing.jpg')).status, 404);
  });
});

test('all registered plans and floors have readable canonical assets', () => {
  const root = path.join(process.cwd(), 'assets/plans');
  const prefix = '/assets/plans';
  const files = new Set(readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => '/' + path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')));
  for (const file of files) {
    assert.match(file, /^\/[A-Za-z0-9]+\/[a-z0-9-]+\.webp$/);
  }
  for (const { sitePlan, unitTypes, externalPlanLinks } of getAllProjectPlanConfigs()) {
    if (externalPlanLinks) {
      for (const link of [...externalPlanLinks.sitePlan ?? [], ...externalPlanLinks.unitPlans ?? []]) {
        assert.equal(new URL(link.url).protocol, 'https:');
      }
    }
    const urls = [sitePlan?.assetPath, ...(unitTypes ?? []).flatMap(({ sourceAsset }) => [
      sourceAsset.assetPath, sourceAsset.primaryAssetPath, sourceAsset.secondaryAssetPath,
      sourceAsset.tertiaryAssetPath, ...(sourceAsset.floors ?? []).map(asset => asset.assetPath),
    ])];
    for (const url of new Set(urls.filter(Boolean))) {
      assert.ok(url?.startsWith(prefix));
      const file = url.slice(prefix.length);
      assert.ok(files.has(file), url);
      const image = imageSize(readFileSync(path.join(root, file)));
      assert.ok(image.type === 'webp' && image.width > 0 && image.height > 0, url);
    }
  }
});

test('per-project news is merged with the global list without duplicates, newest first', () => {
  const doc = (id: string, publishedAt: string) => ({ id, publishedAt } as any);
  const merged = mergeDocumentsNewestFirst([doc('a', '2026-11-10'), doc('b', '2026-11-12')], [doc('a', '2026-11-10'), doc('c', '2025-01-01')]);
  assert.deepEqual(merged.map((d) => d.id), ['b', 'a', 'c']);
});

test('dashboard tab and project round-trip through the URL hash', () => {
  assert.deepEqual(parseDashboardHash(formatDashboardHash('news', 'udong-3')), { tab: 'news', projectId: 'udong-3' });
  assert.deepEqual(parseDashboardHash(''), { tab: 'plans', projectId: 'chokjin-3' });
  assert.deepEqual(parseDashboardHash('#/unknown/evil'), { tab: 'plans', projectId: 'chokjin-3' });
  assert.deepEqual(parseDashboardHash('#/timeline/gwacheon-10'), { tab: 'timeline', projectId: 'gwacheon-10' });
});
