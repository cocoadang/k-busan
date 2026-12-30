import type { RentalMapLabel } from '../../../src/housing/aptRentalMap';
import { recentMarketPeakLabel, type RecentMarketPeak } from '../../../src/housing/aptRecentMarketPeaks';

// Start over the Banpo riverfront and express bus terminal, without selecting a complex.
export const aptMarketStart: [number, number] = [37.50665, 127.0001];
export const aptMarketStartZoom = {kakao:4,leaflet:16} as const;

export function aptRecentMarketPinText(name:string,peak?:RecentMarketPeak,rental?:RentalMapLabel) {
  if(rental)return {first:name,second:rental,title:`${name} · ${rental}`};
  if(!peak)return {first:name,second:'',title:name};
  const label=recentMarketPeakLabel(peak);
  const basis=peak.older?'이전 실거래 (최근 90일 거래 없음)':'최근 90일 ㎡당 최고 실거래';
  return {first:label.price,second:label.area,
    title:`${name} · ${basis} ${label.price} · 전용 ${label.area}`};
}

export function aptRecentMarketPin(name:string,peak?:RecentMarketPeak,rental?:RentalMapLabel) {
  const {first,second}=aptRecentMarketPinText(name,peak,rental);
  const label=document.createElement('span');
  label.className='pointer-events-none flex min-w-11 max-w-[76px] flex-col items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-center leading-tight shadow-sm '+(rental?'border-teal-400 bg-teal-50 text-teal-900':peak?.older?'border-slate-400 bg-slate-50 text-slate-600':peak?'border-blue-700/40 bg-white/95 text-blue-950':'border-slate-300 bg-white/95 text-slate-700');
  if(!second){
    label.classList.add('h-8','justify-center');
    const text=document.createElement('strong');
    text.className='line-clamp-2 max-w-full whitespace-normal break-all text-[10px] font-bold';
    text.textContent=first;
    label.append(text);
    return label;
  }
  const number=document.createElement('strong');
  number.className='max-w-full truncate text-[11px] font-bold tabular-nums'; number.textContent=first;
  const unit=document.createElement('span');
  unit.className=(peak?'text-[10px]':'text-[9px]')+' font-medium tabular-nums'; unit.textContent=second;
  label.append(number,unit);
  return label;
}
