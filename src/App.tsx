import { lazy, Suspense } from 'react';
import { Building2, MapPinned, Search } from 'lucide-react';
import ApartmentBudgetSearch from './components/ApartmentBudgetSearch';

const FloorPlanCatalog = lazy(() => import('./components/FloorPlanCatalog'));
const ApartmentTradeHistory = lazy(() => import('./components/ApartmentTradeHistory'));
const Phase3Dashboard = lazy(() => import('./components/Phase3Dashboard').then(module => ({ default: module.Phase3Dashboard })));
const ApartmentMarketMap = lazy(() => import('./components/ApartmentMarketMap'));

export default function App() {
  const { search, hash } = window.location;
  const legacyDashboard = /^#\/?(?:housing|plans|status|timeline|developments|news|strategy|redevelopment)(?:[/?]|$)/.test(hash);
  const params = new URLSearchParams(search);
  const view = params.get('view');
  const plans = view === 'floor-plans';
  const history = view === 'trade-history';
  const map = view === 'map';
  const redevelopment = !plans && !history && !map && (view === 'redevelopment' || (view !== 'search' && legacyDashboard));
  const searchActive = !redevelopment && !plans && !history && !map;
  const menu = [
    { href: '/', label: '아파트 검색', icon: Search, active: searchActive },
    { href: '/?view=map', label: '지도·시세', icon: MapPinned, active: map },
    { href: '?view=redevelopment', label: '정비사업 분석', icon: Building2, active: redevelopment },
  ];
  const activePage = menu.find(item => item.active);
  const PageIcon = activePage?.icon;
  return (
    <div className="flex min-h-screen w-full min-w-0 max-w-full flex-col overflow-x-hidden bg-slate-100 pb-[var(--main-nav-space)] font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900 [--main-nav-space:calc(60px_+_env(safe-area-inset-bottom,0px))]">
      <nav aria-label="서비스 메뉴" className="fixed inset-x-0 bottom-0 z-40 h-[var(--main-nav-space)] border-t border-slate-200 bg-white">
        <div className="mx-auto grid h-[59px] max-w-lg grid-cols-3 gap-1 px-2 py-1 sm:px-4">
          {menu.map(({ href, label, icon: Icon, active }) => (
            <a key={href} href={href} aria-current={active ? 'page' : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-center text-xs font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-blue-600 ${active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'}`}>
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8" aria-labelledby={activePage ? 'apt-page-title' : undefined}>
        {activePage && PageIcon && (
          <header className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">
              <PageIcon className="size-5" aria-hidden="true" />
            </span>
            <h1 id="apt-page-title" className="text-xl font-bold tracking-tight sm:text-2xl">{activePage.label}</h1>
          </header>
        )}
        <Suspense fallback={<p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {map ? '지도를 불러오는 중입니다.' : '화면을 불러오는 중입니다.'}
        </p>}>
          {plans ? <FloorPlanCatalog /> : history ? <ApartmentTradeHistory initialComplex={params.get('complex')} /> : map ? (
            <ApartmentMarketMap initialComplex={params.get('complex')} />
          ) : redevelopment ? <Phase3Dashboard /> : <ApartmentBudgetSearch />}
        </Suspense>
      </main>
    </div>
  );
}
