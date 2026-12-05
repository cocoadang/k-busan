import express, { type Express } from 'express';
import { planAssetRoot, resolvePlanAsset } from '../utils/planAssets.ts';

export function registerPlanAssetRoutes(app: Express) {
  const root = planAssetRoot();
  app.use('/assets/plans', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const canonical = resolvePlanAsset(root, req.path);
    if (!canonical) return res.sendStatus(404);
    if (req.path !== canonical) {
      res.setHeader('Cache-Control', 'no-cache');
      return res.redirect(302, '/assets/plans' + canonical);
    }
    next();
  }, express.static(root, { maxAge: '1d' }));
}
