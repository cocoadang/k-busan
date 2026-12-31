import type { KakaoMaps } from './AptKakaoMap';

const getMaps = () => (window as Window & { kakao?: { maps?: KakaoMaps } }).kakao?.maps;

let loading: Promise<KakaoMaps | null> | undefined;
export function loadAptKakaoMaps() {
  loading ??= (async () => {
    const response = await fetch('/api/apt/map-config', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const { kakaoJavaScriptKey } = await response.json();
    if (typeof kakaoJavaScriptKey !== 'string' || !kakaoJavaScriptKey) return null;
    return new Promise<KakaoMaps | null>(resolve => {
      const script = document.createElement('script');
      const url = new URL('https://dapi.kakao.com/v2/maps/sdk.js');
      url.search = new URLSearchParams({ appkey: kakaoJavaScriptKey, autoload: 'false' }).toString();
      const finish = (maps: KakaoMaps | null) => {
        clearTimeout(timeout);
        if (!maps) script.remove();
        resolve(maps);
      };
      const timeout = window.setTimeout(() => finish(null), 15_000);
      script.src = url.toString();
      script.async = true;
      script.onerror = () => finish(null);
      script.onload = () => {
        const maps = getMaps();
        if (maps?.load) maps.load(() => finish(maps.Map ? maps : null));
        else finish(null);
      };
      document.head.append(script);
    });
  })().catch(() => null);
  return loading;
}
