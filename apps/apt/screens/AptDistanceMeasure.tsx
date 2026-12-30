import { useEffect, useMemo, useReducer, type Dispatch } from 'react';
import { RotateCcw, Undo2, X } from 'lucide-react';
import { changeMeasurement, formatDistance, measurePath, type MeasureAction } from './aptDistance';
import type { LocationPoint } from './AptMapLocation';

export type DistanceLayer = ReturnType<typeof measurePath> & {
  addPoint?: (point: LocationPoint) => void;
};
export type ScreenPoint = { x: number; y: number };

export function useDistanceMeasure() {
  const [state, dispatch] = useReducer(changeMeasurement, null);
  const layer = useMemo<DistanceLayer | undefined>(() => state ? {
    ...measurePath(state.points),
    addPoint: state.finished ? undefined : point => dispatch({ point }),
  } : undefined, [state]);
  const active = Boolean(layer);
  useEffect(() => {
    if (!active) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch('close');
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [active]);
  return { layer, dispatch };
}

export function DistanceDrawing({ layer, pixels }: { layer: DistanceLayer; pixels: ScreenPoint[] }) {
  if (!pixels.length || pixels.length !== layer.points.length) return null;
  const line = pixels.map(p => p.x + ',' + p.y).join(' ');
  return <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] size-full overflow-hidden"
    strokeLinejoin="round" strokeLinecap="round">
    <polyline points={line} fill="none" stroke="white" strokeWidth="7" />
    <polyline points={line} fill="none" stroke="#e11d48" strokeWidth="3.5" />
    {layer.legs.map((meters, i) => {
      const a = pixels[i], b = pixels[i + 1];
      const label = formatDistance(meters);
      const width = label.length * 8 + 16;
      // Short legs still appear in the total. Keep their endpoints visible.
      if (Math.hypot(a.x - b.x, a.y - b.y) < width + 20) return null;
      return <g key={i} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}>
        <rect x={-width / 2} y={-11} width={width} height={22} rx={7} fill="#be123c" stroke="white" />
        <text textAnchor="middle" dy="0.35em" fill="white" fontSize="12" fontWeight="700">{label}</text>
      </g>;
    })}
    {pixels.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={6} strokeWidth={3}
      fill={i === pixels.length - 1 ? '#e11d48' : 'white'} stroke={i === pixels.length - 1 ? 'white' : '#e11d48'} />)}
  </svg>;
}

const iconButton = 'grid size-10 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 focus-visible:outline-blue-600';

export function DistancePanel({ layer, dispatch, userPoint }: {
  layer: DistanceLayer;
  dispatch: Dispatch<MeasureAction>;
  userPoint?: LocationPoint;
}) {
  const { points, legs, total, addPoint } = layer;
  return <section aria-label="거리 측정 도구" className="absolute inset-x-2 bottom-7 z-[15] mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center rounded-2xl border border-slate-200 bg-white py-2 pl-4 pr-2 shadow-lg">
    <div role="status" aria-atomic="true" className="mr-2 min-w-0 text-sm font-semibold text-slate-800">
      {legs.length ? <>
        <div className="text-xs font-medium text-slate-500">{legs.length > 1 ? '마지막 구간 ' + formatDistance(legs.at(-1)!) : '직선 거리'}</div>
        <div className="font-bold tabular-nums text-rose-700">총 {formatDistance(total)}</div>
      </> : points.length ? '다음 지점을 눌러 주세요' : '지도에서 시작점을 눌러 주세요'}
    </div>
    {!points.length && userPoint && <button type="button" className="min-h-10 shrink-0 px-2 text-sm font-semibold text-blue-700"
      onClick={() => dispatch({ point: userPoint })}>내 위치에서 시작</button>}
    {points.length > 0 && addPoint && <button type="button" aria-label="마지막 지점 취소" title="마지막 지점 취소"
      className={iconButton} onClick={() => dispatch('undo')}><Undo2 size={19} aria-hidden="true" /></button>}
    {legs.length > 0 && <>
      <button type="button" aria-label="측정 초기화" title="측정 초기화" className={iconButton}
        onClick={() => dispatch('reset')}><RotateCcw size={18} aria-hidden="true" /></button>
      <button type="button" onClick={() => dispatch(addPoint ? 'finish' : 'resume')}
        className="min-h-10 shrink-0 rounded-xl bg-blue-50 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-100">
        {addPoint ? '완료' : '이어서 측정'}
      </button>
    </>}
    <button type="button" className={iconButton} aria-label="거리 측정 닫기" title="거리 측정 닫기"
      onClick={() => dispatch('close')}><X size={20} aria-hidden="true" /></button>
  </section>;
}
