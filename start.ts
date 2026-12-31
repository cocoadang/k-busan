import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { readMarketPins } from './src/housing/aptMarketPins';
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { costHttpTelemetry } from './src/utils/costTelemetry';
import { createApiSecurity } from './src/security/apiSecurity.ts';
import { registerPlanAssetRoutes } from './src/server/planAssetRoutes.ts';
import { precompressedAssets } from './src/server/precompressedAssets.ts';
import { createAptLaunchPage } from './src/server/aptLaunchPage.ts';
import { aptMapConfigHandler } from './src/housing/aptMapConfig.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
const apiSecurity = createApiSecurity({ production: process.env.NODE_ENV === 'production', secret: () => process.env.POLL_JOB_SECRET || process.env.CRON_SECRET });
app.disable('x-powered-by');
app.use(costHttpTelemetry());
// JSON and HTML compress 5-10x; images are already compressed and skipped by the filter.
app.use(compression());
// This guard must precede EVERY API route, including live upstream diagnostics.
app.use((req, res, next) => req.path.toLowerCase().startsWith('/api/') ? apiSecurity(req, res, next) : next());

app.use(express.json({ limit: '100kb' }));

// Serve HTML, assets and public map configuration without initializing Firestore,
// the regional datasets or the redevelopment collection pipeline.
app.get('/api/apt/map-config', aptMapConfigHandler);
registerPlanAssetRoutes(app);
const market = process.env.NODE_ENV === 'production'
  ? readMarketPins(readFileSync(path.join(process.cwd(),'dist/.apt/market-pins.json'))) : undefined;
if (market) app.get('/api/apt/catalog-market-directory', (req,res,next) => {
  if (req.query.view !== 'pins') return next();
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=300');
  res.type('json').send(market.bytes);
});

let apartmentApp: Promise<express.Express> | undefined;
const apartments = () => apartmentApp ??= import('./src/server/apartmentRoutes.ts').then(module => {
  const routes = express();
  routes.disable('x-powered-by');
  module.registerApartmentRoutes(routes,market?.ids);
  return routes;
});
let generalApp: Promise<express.Express> | undefined;
const general = () => generalApp ??= import('./server.ts').then(module => module.app);
app.use((req, res, next) => {
  const key = req.path.toLowerCase();
  if (!key.startsWith('/api/')) return next();
  const handleGeneral = () => { void general().then(routes => routes(req,res,next)).catch(next); };
  if (key.startsWith('/api/apt/') || (key.startsWith('/api/housing/') && key !== '/api/housing/busan-prices') || key.startsWith('/api/jobs/apt-trades')) {
    void apartments().then(routes => routes(req,res,err => err ? next(err) : handleGeneral())).catch(next);
  } else handleGeneral();
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.toLowerCase().startsWith('/api/')) {
    console.error(`[API Uncaught Error] ${req.method} ${req.path}:`, err);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({
      success: false,
      statusCode: 500,
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred',
    });
  }
  next(err);
});

// -------------------------------------------------------------
// Vite Middleware & Static Serving Setup
// -------------------------------------------------------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    // Vite is a build/dev tool only; loading it lazily keeps it out of the production
    // image's runtime dependencies and off the cold-start path.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.get('/', (req, _res, next) => {
      if (req.query.view === 'redevelopment') req.url = '/apps/redevelopment/index.html';
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const launch = createAptLaunchPage(distPath);
    app.get('/', (req, res, next) => {
      if (req.query.view !== 'redevelopment') {
        const html = launch(req.query);
        if (!html) return next();
        res.setHeader('Cache-Control', 'private, no-cache');
        return res.type('html').send(html);
      }
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(path.join(distPath, 'apps/redevelopment/index.html'));
    });
    app.use('/assets', precompressedAssets(distPath));
    app.use(express.static(distPath, {
      // Vite fingerprints everything under /assets (name-hash.js), so those files never change
      // and can be cached by the browser and the Firebase CDN for a year. index.html must
      // always be revalidated so a new deploy is picked up immediately.
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`) && /-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }));
    // A tab from an earlier deployment may still request its old JS/CSS.
    // Never send the SPA document in place of a missing fingerprinted file.
    app.use('/assets', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).end();
    });
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    if (process.env.ENABLE_INTERNAL_SCHEDULER === 'true') void general();
    if (process.env.IMPORT_FLOOR_PLANS_ON_START === 'true') {
      void import('./src/housing/apartmentFloorPlanStore.ts').then(m => m.refreshApartmentFloorPlans()).then(result => console.info('[housing] startup floor plan import', result), error => console.warn('[housing] startup floor plan import failed', error instanceof Error ? error.message : 'unknown'));
    }
    console.log(`[Busan Redevelopment News Monitor] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
