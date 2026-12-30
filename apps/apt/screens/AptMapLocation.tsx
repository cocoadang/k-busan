import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Locate, LocateFixed, Ruler } from 'lucide-react';

export type LocationPoint = [latitude: number, longitude: number];
type LocationResult = { point?: LocationPoint; message: string };

// A single, user-initiated reading. Never put this point in the share URL or storage.
export function requestMapLocation(
  browser: { geolocation?: Pick<Geolocation, 'getCurrentPosition'> },
  signal: AbortSignal,
  done: (result: LocationResult) => void,
) {
  if (signal.aborted) return;
  const fail = (code?: number) => {
    if (signal.aborted) return;
    done({ message: code === 1 ? '기기와 브라우저 설정에서 위치 접근을 허용해 주세요.'
      : code === 3 ? '위치 확인 시간이 초과됐습니다. 다시 시도해 주세요.'
      : '위치를 찾지 못했습니다. 기기의 위치 설정을 확인해 주세요.' });
  };
  try {
    const provider = browser.geolocation;
    if (!provider) {
      done({ message: '이 브라우저에서는 위치를 확인할 수 없습니다.' });
      return;
    }
    provider.getCurrentPosition(({ coords: { latitude, longitude, accuracy } }) => {
      if (signal.aborted) return;
      if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
          !Number.isFinite(longitude) || Math.abs(longitude) > 180) return fail();
      const distance = accuracy >= 1000 ? `${(accuracy / 1000).toFixed(1)}km` : `${Math.ceil(accuracy)}m`;
      done({
        point: [latitude, longitude],
        message: Number.isFinite(accuracy) && accuracy > 0 ? `내 위치 · 오차 약 ${distance}` : '내 위치를 표시했습니다.',
      });
    }, error => fail(error.code), { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
  } catch (error) {
    fail(error instanceof DOMException && error.name === 'SecurityError' ? 1 : undefined);
  }
}

export function useMapLocation(onLocated: () => void) {
  const [point, setPoint] = useState<LocationPoint>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // A subsequent apartment selection takes precedence over a late GPS response.
  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setNotice('');
  }, []);
  function locate() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setNotice('');
    requestMapLocation(navigator, controller.signal, result => {
      request.current = null;
      setPending(false);
      setNotice(result.message);
      setPoint(result.point);
      if (result.point) onLocated();
    });
  }
  return { point, pending, notice, locate, cancel };
}

export function MapTools({ location, besideDetails, measuring, onMeasure }: {
  location: ReturnType<typeof useMapLocation>;
  besideDetails: boolean;
  measuring: boolean;
  onMeasure: () => void;
}) {
  const { pending, point, notice, locate } = location;
  const Icon = pending ? LoaderCircle : point ? LocateFixed : Locate;
  const button = 'pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full border shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
  return <div className={`pointer-events-none absolute right-3 top-3 z-[15] flex max-w-[calc(100%-1.5rem)] flex-col items-end gap-2 ${besideDetails ? 'lg:right-[calc(min(24rem,36vw)+1.5rem)]' : ''}`}>
    <button type="button" onClick={locate} disabled={pending} aria-busy={pending}
      aria-label="내 위치 표시" title={point ? '내 위치 다시 찾기' : '내 위치 표시'}
      className={`${button} border-slate-200 bg-white hover:bg-slate-50 disabled:cursor-wait ${point || pending ? 'text-blue-600' : 'text-slate-800'}`}>
      <Icon aria-hidden="true" size={23} className={pending ? 'motion-safe:animate-spin' : undefined} />
    </button>
    <button type="button" onClick={onMeasure} aria-pressed={measuring}
      aria-label="거리 측정" title={measuring ? '거리 측정 닫기' : '거리 측정'}
      className={`${button} ${measuring ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'}`}>
      <Ruler aria-hidden="true" size={22} />
    </button>
    <span role="status" className="max-w-64 rounded-xl bg-slate-900/95 px-3 py-2 text-sm font-medium text-white shadow-md empty:sr-only">
      {pending ? '내 위치를 찾는 중입니다.' : notice}
    </span>
  </div>;
}

export function createLocationDot() {
  const dot = document.createElement('span');
  dot.setAttribute('role', 'img');
  dot.setAttribute('aria-label', '내 위치');
  dot.className = 'pointer-events-none block size-[18px] rounded-full border-[3px] border-white bg-blue-600 shadow-[0_0_0_10px_#2563eb33,0_1px_5px_#0f172a66]';
  return dot;
}
