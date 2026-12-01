import { floorPlanGaps, RaemianSurFloorPlans } from './components/RaemianSurFloorPlans';
import largeApartments from './housing/largeApartmentCatalog.json';
import floorPlans from './housing/largeApartmentFloorPlans.json';

function FloorPlanCatalog() {
  const sources: Record<string, {url: string; source: string} | null> = floorPlans;
  return <section aria-labelledby="floor-plan-title">
    <h1 id="floor-plan-title" className="text-2xl font-bold">대단지 평면도</h1>
    <p className="mt-2 text-sm text-slate-600">서울·광명·과천·분당 3,000세대 이상 조사 목록. 원본에서 전용면적과 타입을 확인할 수 있습니다.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {largeApartments.apartments.map(apt => {
        const plan = floorPlanGaps[apt.name]?.source ?? sources[apt.name];
        return <article key={apt.name} className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-bold">{apt.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{[apt.city, apt.district, apt.neighborhood].filter(Boolean).join(' ')} · {apt.households.toLocaleString('ko-KR')}세대</p>
          <RaemianSurFloorPlans name={apt.name} />
          {plan && <a className="mt-2 inline-block text-xs text-blue-800 underline" href={plan.url} target="_blank" rel="noreferrer">출처 · {plan.source}</a>}
        </article>;
      })}
    </div>
  </section>;
}

import { lazy, Suspense } from 'react';
import { Building2, MapPinned, Search } from 'lucide-react';
import ApartmentTradeHistory from './components/ApartmentTradeHistory';
import ApartmentBudgetSearch from './components/ApartmentBudgetSearch';
import { Phase3Dashboard } from './components/Phase3Dashboard.tsx';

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
        {plans ? <FloorPlanCatalog /> : history ? <ApartmentTradeHistory initialComplex={params.get('complex')} /> : map ? (
          <Suspense fallback={<p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">지도를 불러오는 중입니다.</p>}>
            <ApartmentMarketMap initialComplex={params.get('complex')} />
          </Suspense>
        ) : redevelopment ? <Phase3Dashboard /> : <ApartmentBudgetSearch />}
      </main>
    </div>
  );
}
