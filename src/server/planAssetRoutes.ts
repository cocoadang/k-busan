import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import { planAssetRoot, resolvePlanAsset } from '../utils/planAssets.ts';

function externalPlanBase(): URL | undefined {
  const configured = process.env.APT_PLAN_CDN_ORIGIN;
  if (!configured || process.env.NODE_ENV !== 'production') return undefined;

  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw Error('APT_PLAN_CDN_ORIGIN must be a public HTTPS URL');
  }
  const manifest = JSON.parse(readFileSync(path.join(process.cwd(), 'dist/plan-manifest.json'), 'utf8'));
  if (!/^[a-f0-9]{64}$/.test(manifest.revision ?? '')) throw Error('Invalid plan manifest revision');
  url.pathname = url.pathname.replace(/\/$/, '') + `/${manifest.revision}/assets/plans/`;
  return url;
}

export function registerPlanAssetRoutes(app: Express) {
  const root = planAssetRoot();
  const cdnBase = externalPlanBase();
  app.use('/assets/plans', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const canonical = resolvePlanAsset(root, req.path);
    if (!canonical) return res.sendStatus(404);
    if (cdnBase && req.query.origin !== 'local') {
      res.setHeader('Cache-Control', 'no-cache');
      return res.redirect(302, new URL(canonical.slice(1), cdnBase).href);
    }
    if (req.path !== canonical) {
      res.setHeader('Cache-Control', 'no-cache');
      const local = req.query.origin === 'local' ? '?origin=local' : '';
      return res.redirect(302, '/assets/plans' + canonical + local);
    }
    next();
  }, express.static(root, { maxAge: '1d' }));
}
