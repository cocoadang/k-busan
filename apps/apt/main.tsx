import { loadAptKakaoMaps } from './screens/aptKakaoLoader';
import { startMapRequests } from './screens/aptMapRequests';
import { lazy, Suspense } from 'react';
import { AptChunkBoundary } from './screens/AptChunkBoundary';
import { SiteLayout } from '../../packages/web/SiteLayout';
import { mount } from '../../packages/web/mount';
import ApartmentBudgetSearch from './screens/ApartmentBudgetSearch';
import '../../src/index.css';

const FloorPlanCatalog = lazy(() => import('./screens/FloorPlanCatalog'));
const ApartmentTradeHistory = lazy(() => import('./screens/ApartmentTradeHistory'));
const ApartmentMarketMap = lazy(() => import('./screens/ApartmentMarketMap'));

const AptTierFlow = lazy(() => import('./screens/AptTierFlow'));
const AptLivingPriceMap = lazy(() => import('./screens/AptLivingPriceMap'));

const url = new URL(window.location.href);
const requestedView = url.searchParams.get('view');
const view = requestedView === 'map' && url.searchParams.get('layer') === 'living' ? 'tiers' : requestedView;
const legacyDashboard = /^#\/?(?:housing|plans|status|timeline|developments|news|strategy|redevelopment)(?:[/?]|$)/.test(url.hash);
const isAptView = view === 'search' || view === 'map' || view === 'tiers' || view === 'flow' || view === 'floor-plans' || view === 'trade-history';
if (view === 'redevelopment' || (!isAptView && legacyDashboard)) {
  // A fragment is only visible in the browser. Upgrade old links to an explicit view.
  url.searchParams.set('view', 'redevelopment');
  if (view === 'redevelopment') url.pathname = '/apps/redevelopment/index.html';
  window.location.replace(url);
} else {
  const complex = url.searchParams.get('complex');
  const page = view === 'map' ? 'map' : view === 'tiers' ? 'tiers' : view === 'flow' ? 'flow' : view === 'floor-plans' ? 'catalog' : view === 'trade-history' ? 'history' : 'search';

  if (page === 'map' || page === 'tiers') void loadAptKakaoMaps();
  if (page === 'map') startMapRequests(complex);
  mount(<SiteLayout page={page}>
    <AptChunkBoundary>
      <Suspense fallback={<p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        {page === 'map' || page === 'tiers' ? '지도를 불러오는 중입니다.' : '화면을 불러오는 중입니다.'}
      </p>}>
        {page === 'catalog' ? <FloorPlanCatalog /> :
         page === 'history' ? <ApartmentTradeHistory initialComplex={complex} /> :
         page === 'tiers' ? <AptLivingPriceMap /> :
         page === 'flow' ? <AptTierFlow /> :
         page === 'map' ? <ApartmentMarketMap initialComplex={complex} /> : <ApartmentBudgetSearch />}
      </Suspense>
    </AptChunkBoundary>
  </SiteLayout>);
}
