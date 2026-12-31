import { Component, type ReactNode } from 'react';

const reloadKey = 'apt:chunk-reload';

// Use one automatic refresh per tab, even if successive releases alternate
// behind a cache. If storage is blocked, only offer the manual action.
export function reloadAptChunkOnce(page: Pick<Window, 'sessionStorage' | 'navigator' | 'location'>) {
  try {
    if (page.navigator.onLine === false || page.sessionStorage.getItem(reloadKey)) return;
    page.sessionStorage.setItem(reloadKey, '1');
    page.location.reload();
  } catch { /* Keep the fallback screen usable. */ }
}

type Props = { children: ReactNode };
export class AptChunkBoundary extends Component<Props> {
  declare props: Props;
  state = { failed: false };
  static getDerivedStateFromError(error: unknown) {
    if (!(error instanceof Error) || !/dynamically imported module|importing a module script failed|unable to preload css|loading chunk|failed to load module script/i.test(error.message)) throw error;
    return { failed: true };
  }
  componentDidCatch() { reloadAptChunkOnce(window); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="rounded-xl bg-white p-4 text-sm text-slate-700">
      화면을 불러오지 못했습니다. <button type="button" className="font-semibold text-blue-800 underline"
        onClick={() => window.location.reload()}>새로고침</button>
      <a className="ml-3 text-blue-800 underline" href="/?view=search">내집 찾기</a>
    </div>;
  }
}
