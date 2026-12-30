import { centralMapDirectory } from '../housing/aptCentralCatalog';
import { aptUnifiedCatalogDirectory } from '../housing/aptUnifiedCatalog';
import { withAptMapCoverage } from '../housing/aptMapCoverage';
import type { Express } from 'express';
import { createAptWorkplaceHandler } from '../housing/aptWorkplaceLookup.ts';
import { createAptKakaoCommuteHandler } from '../housing/aptKakaoCommute.ts';
import { aptMapConfigHandler } from '../housing/aptMapConfig.ts';
import { prepareCentralArchive, centralArchiveStatus, createAptDirectoryHandler, collectAptSalesForOperation, refreshAptSalesIfDue, createAptSearchHandler, createAptLivingPriceHandler, createAptTradeHistoryHandler, createAptTransitNetworkHandler, createAptMarketHistoryHandler, createAptRecentMarketPeaksHandler } from '../housing/aptIndependentSearch.ts';
import { refreshApartmentFloorPlans, readApartmentFloorPlans } from '../housing/apartmentFloorPlanStore.ts';

export function registerApartmentRoutes(app: Express) {
  prepareCentralArchive();
  let aptCollection: ReturnType<typeof collectAptSalesForOperation> | undefined;

  app.get('/api/apt/search', createAptSearchHandler());
  app.get('/api/apt/living-prices', createAptLivingPriceHandler());
  app.get('/api/apt/directory', createAptDirectoryHandler());
  app.get('/api/apt/catalog-market-directory', async (req,res) => {
    if(req.query.view==='central-receipt'){
      res.setHeader('Cache-Control','no-store');
      try {res.json(await centralArchiveStatus());}catch{res.status(503).json({error:'APT_COVERAGE_UNAVAILABLE'});}
      return;
    }
    res.setHeader('Cache-Control','public, max-age=120, s-maxage=300');
    res.json({directory:[...aptUnifiedCatalogDirectory().map(withAptMapCoverage),...centralMapDirectory()]});
  });
  app.get('/api/apt/map-config', aptMapConfigHandler);
  app.post('/api/jobs/apt-trades', async (_req, res) => {
    try {
      aptCollection ??= collectAptSalesForOperation().finally(() => { aptCollection = undefined; });
      const result = await aptCollection;
      res.status(result.status === 'ok' ? 200 : 503).json(result);
    } catch {
      res.status(503).json({ status: 'failed', error: 'APT_COLLECTION_UNAVAILABLE' });
    }
  });
  app.get('/api/apt/map-recent-peaks', createAptRecentMarketPeaksHandler());
  app.get('/api/apt/market-history', createAptMarketHistoryHandler());
  app.get('/api/apt/transit-network', createAptTransitNetworkHandler());
  app.post('/api/apt/commute', createAptKakaoCommuteHandler());
  app.post('/api/apt/workplace-lookup', createAptWorkplaceHandler());
  app.get(['/api/housing/apartment-budget', '/api/housing/collected-apartments'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(410).json({ error: 'APT_LEGACY_SEARCH_RETIRED', search: '/api/apt/search' });
  });
  app.get('/api/housing/apartment-trade-history', createAptTradeHistoryHandler());

  app.get('/api/housing/floor-plans/raemian-sur', readApartmentFloorPlans);
}

export async function refreshHousingData() {
  const trades = process.env.APT_TRADE_SCHEDULER_ENABLED === 'true'
    ? Promise.resolve({ skipped: true, reason: 'APT_TRADE_SCHEDULER_ENABLED' })
    : refreshAptSalesIfDue().catch(error => {
      const reason = error instanceof Error && /^MOLIT_[A-Z0-9_]+$/.test(error.message) ? error.message : 'APT_REFRESH_FAILED';
      console.warn('[apt] official trade refresh failed', reason);
      throw Error(reason);
    });
  const floorPlans = process.env.IMPORT_FLOOR_PLANS_ON_POLL === 'true'
    ? refreshApartmentFloorPlans()
    : Promise.resolve({ skipped: true, reason: 'FLOOR_PLAN_IMPORT_DISABLED' });
  return Promise.allSettled([trades, floorPlans]);
}
