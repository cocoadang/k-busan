import type { RecentMarketPeak } from '../../../src/housing/aptRecentMarketPeaks';

export type AptPinAnchor = { x:number; y:number; dx:number; below:boolean; mascotLeft:boolean };
type Rect = Pick<DOMRect,'left'|'top'|'width'|'height'>;
export function aptPinAnchor(pin: Rect, host: Rect): AptPinAnchor {
  const x=Math.max(0,Math.min(host.width,pin.left+pin.width/2-host.left));
  const y=Math.max(0,Math.min(host.height,pin.top+pin.height/2-host.top));
  const half=Math.min(118, Math.max(0,host.width/2-8));
  const center=Math.min(host.width-half-8,Math.max(half+8,x));
  return {x,y,dx:center-x,below:y<115,mascotLeft:x>host.width-48};
}

export function aptPinSaleFact(sale?: RecentMarketPeak) {
  if (!sale || sale.older || !/^20\d{2}-\d{2}-\d{2}$/.test(sale.date) ||
      !Number.isFinite(sale.area) || sale.area<=0 || !Number.isFinite(sale.price) || sale.price<=0) return null;
  return `${sale.date} 매매 · 전용 ${sale.area}㎡ · ${sale.price.toLocaleString('ko-KR')}만원`;
}

export function AptPinPreview({name,anchor,sale,onDetails}:{name:string;anchor:AptPinAnchor;sale?:RecentMarketPeak;onDetails:()=>void}) {
  const fact=aptPinSaleFact(sale);
  return <div className="apt-pin-preview" style={{left:anchor.x,top:anchor.y}} data-below={anchor.below} data-mascot-left={anchor.mascotLeft} aria-label="두숨이 단지 안내">
    <svg aria-hidden="true" className="apt-pin-mascot" width="36" height="34" viewBox="0 0 36 34">
      <path d="M2 25V13l8-7 8 7v12z" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="1.5"/>
      <path d="M14 26V11l9-8 9 8v15z" fill="#d1fae5" stroke="#065f46" strokeWidth="1.5"/>
      <path d="M10 26v5m10-5v5" stroke="#1e3a8a" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="20" cy="16" r="1" fill="#0f172a"/><circle cx="26" cy="16" r="1" fill="#0f172a"/>
      <path d="M31 18a4 4 0 0 1 4 4c0 3-4 6-4 6s-4-3-4-6a4 4 0 0 1 4-4z" fill="#fb7185" stroke="#9f1239"/>
      <circle cx="31" cy="22" r="1" fill="#fff"/>
    </svg>
    <div className="apt-pin-bubble" style={{left:anchor.dx}}>
      <p className="break-keep text-sm font-semibold" aria-live="polite">{name}</p>
      {fact && <p className="mt-0.5 text-[11px] text-slate-600">{fact}</p>}
      <button type="button" className="mt-1 min-h-9 rounded-md bg-blue-800 px-3 text-xs font-bold text-white" onClick={onDetails}>자세히</button>
    </div>
  </div>;
}
