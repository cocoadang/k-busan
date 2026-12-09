import { recentMarketPeakLabel, type RecentMarketPeak } from '../../../src/housing/aptRecentMarketPeaks';

// Start over the Banpo riverfront and express bus terminal, without selecting a complex.
export const aptMarketStart: [number, number] = [37.50665, 127.0001];
export const aptMarketStartZoom = {kakao:4,leaflet:16} as const;

export function aptRecentMarketPinText(name:string,peak?:RecentMarketPeak) {
  const label=peak?recentMarketPeakLabel(peak):undefined;
  return label ? {first:label.price,second:label.area,
    title:`${name} · 최근 90일 기준 실거래 ${label.price} · 전용 ${label.area} · ${peak?.date}`}
    : {first:name,second:'최근 거래 미확인',title:`${name} · 최근 90일 저장 실거래 미확인`};
}

export function aptRecentMarketPin(name:string,peak?:RecentMarketPeak) {
  const {first,second}=aptRecentMarketPinText(name,peak);
  const label=document.createElement('span');
  label.className='pointer-events-none flex min-w-11 max-w-[76px] flex-col items-center whitespace-nowrap rounded-md border bg-white/95 px-1.5 py-0.5 text-center leading-tight shadow-sm '+(peak?'border-blue-700/40 text-blue-950':'border-slate-300 text-slate-700');
  const number=document.createElement('strong');
  number.className='max-w-full truncate text-[11px] font-bold tabular-nums'; number.textContent=first;
  const unit=document.createElement('span');
  unit.className=(peak?'text-[10px]':'text-[9px]')+' font-medium tabular-nums'; unit.textContent=second;
  label.append(number,unit);
  return label;
}
