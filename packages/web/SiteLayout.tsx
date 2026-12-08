import type { ReactNode } from 'react';
import { Building2, Layers3, MapPinned, Search } from 'lucide-react';

type Page = 'search' | 'map' | 'tiers' | 'redevelopment' | 'catalog' | 'history';

export function SiteLayout({ page, children }: { page: Page; children: ReactNode }) {
  const menu = [
    { href: '/', label: '아파트 검색', icon: Search, active: page === 'search' },
    { href: '/?view=map', label: '지도·시세', icon: MapPinned, active: page === 'map' },
    { href: '/?view=tiers', label: '급지', icon: Layers3, active: page === 'tiers' },
    { href: '/?view=redevelopment', label: '정비사업 분석', icon: Building2, active: page === 'redevelopment' },
  ];
  const activePage = menu.find(item => item.active);
  return (
    <div className="flex min-h-screen w-full min-w-0 max-w-full flex-col overflow-x-hidden bg-slate-100 pb-[var(--main-nav-space)] font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900 [--main-nav-space:calc(60px_+_env(safe-area-inset-bottom,0px))]">
      <nav aria-label="서비스 메뉴" className="fixed inset-x-0 bottom-0 z-40 h-[var(--main-nav-space)] border-t border-slate-200 bg-white">
        <div className="mx-auto grid h-[59px] max-w-lg grid-cols-4 gap-1 px-2 py-1 sm:px-4">
          {menu.map(({ href, label, icon: Icon, active }) => (
            <a key={href} href={href} aria-current={active ? 'page' : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-center text-xs font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-blue-600 ${active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'}`}>
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </div>
      </nav>

      <main className={`mx-auto w-full min-w-0 flex-1 ${page === 'tiers' ? 'max-w-7xl p-2 sm:p-4 lg:h-[calc(100dvh-var(--main-nav-space))] lg:max-w-none lg:flex-none lg:p-0' : 'max-w-7xl space-y-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8'}`} aria-labelledby={activePage ? 'apt-page-title' : undefined}>
        {activePage && <h1 id="apt-page-title" className="sr-only">{activePage.label}</h1>}
        {children}
      </main>
    </div>
  );
}
