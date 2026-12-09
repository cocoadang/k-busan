import { recentMarketPeakLabel, type RecentMarketPeak } from '../../../src/housing/aptRecentMarketPeaks';

// Start over the Banpo riverfront and express bus terminal, without selecting a complex.
export const aptMarketStart: [number, number] = [37.50665, 127.0001];
export const aptMarketStartZoom = {kakao:4,leaflet:16} as const;

export function aptRecentMarketPinText(name:string,peak?:RecentMarketPeak) {
  if(!peak)return {first:name,second:'최근 거래 미확인',title:`${name} · 최근 365일 저장 실거래 미확인`};
  const label=recentMarketPeakLabel(peak);
  const basis=peak.older?'이전 실거래 (최근 90일 거래 없음)':'최근 90일 최고 실거래';
  return {first:label.price,second:label.area,...(peak.older?{olderDate:peak.date.slice(0,7).replace('-','.')}:{}),
    title:`${name} · ${basis} ${label.price} · 전용 ${label.area} · ${peak.date}`};
}

export function aptRecentMarketPin(name:string,peak?:RecentMarketPeak) {
  const {first,second,olderDate}=aptRecentMarketPinText(name,peak);
  const label=document.createElement('span');
  label.className='pointer-events-none flex min-w-11 max-w-[76px] flex-col items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-center leading-tight shadow-sm '+(peak?.older?'border-slate-400 bg-slate-50 text-slate-600':peak?'border-blue-700/40 bg-white/95 text-blue-950':'border-slate-300 bg-white/95 text-slate-700');
  const number=document.createElement('strong');
  number.className='max-w-full truncate text-[11px] font-bold tabular-nums'; number.textContent=first;
  const unit=document.createElement('span');
  unit.className=(peak?'text-[10px]':'text-[9px]')+' font-medium tabular-nums'; unit.textContent=second;
  label.append(number,unit);
  if(olderDate){
    const date=document.createElement('span');
    date.className='text-[9px] text-slate-600 tabular-nums'; date.textContent=olderDate;
    label.append(date);
  }
  return label;
}
