import { recentMarketPeakLabel, type RecentMarketPeak } from '../../../src/housing/aptRecentMarketPeaks';

export function aptRecentMarketPin(peak:RecentMarketPeak) {
  const {price,area}=recentMarketPeakLabel(peak);
  const label=document.createElement('span');
  label.className='pointer-events-none flex min-w-11 flex-col items-center whitespace-nowrap rounded-md border border-blue-700/40 bg-white/95 px-1.5 py-0.5 text-center leading-tight text-blue-950 shadow-sm';
  const number=document.createElement('strong');
  number.className='text-[11px] font-bold tabular-nums'; number.textContent=price;
  const unit=document.createElement('span');
  unit.className='text-[10px] font-medium tabular-nums'; unit.textContent=area;
  label.append(number,unit);
  return label;
}
