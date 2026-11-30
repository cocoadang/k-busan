import { useEffect, useState } from 'react';
import gapData from '../housing/largeApartmentFloorPlanGaps.json';

export const floorPlanGaps: Readonly<Record<string, { reason: string; source: { source: string; url: string } } | undefined>> = gapData;

type Plan = { label: string; area: string; image: string };

export function hasInlineFloorPlans(name: string, area?: string) {
  return name === '래미안슈르' || name === '과천래미안슈르' ||
    ((!area || area === '59') && ['이문아이파크자이', '트리우스 광명'].includes(name));
}

export function RaemianSurFloorPlans({ area, name = '래미안슈르', preferredArea }: {
  area?: string; name?: string; preferredArea?: string; defaultExpanded?: boolean; source?: { url: string; source: string };
}) {
  const catalogName = name === '래미안슈르' ? '과천래미안슈르' : name;
  const [attempt, setAttempt] = useState(0);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState(0);
  const [failedImage, setFailedImage] = useState<string>();
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const options = plans.filter(plan => !area || plan.area === area);
  const plan = options[selected] ?? options[0];
  const gap = floorPlanGaps[catalogName];

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    void fetch('/api/housing/floor-plans/raemian-sur?' + new URLSearchParams({ name: catalogName }), { signal })
      .then(async response => {
        if (!response.ok) throw new Error('FLOOR_PLAN_UNAVAILABLE');
        const stored = await response.json() as Plan[];
        if (controller.signal.aborted) return;
        const available = stored.filter(plan => !area || plan.area === area);
        setSelected(Math.max(0, available.findIndex(plan => plan.area === preferredArea)));
        setPlans(stored);
        setStatus('ready');
      })
      .catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    return () => controller.abort();
  }, [area, catalogName, preferredArea, attempt]);

  return <section aria-label="평면도" className="mt-3 w-full rounded-lg bg-slate-50 p-3">
    <h3 className="font-semibold text-slate-900">평면도</h3>
    {status === 'loading' && <p role="status" className="mt-2 text-sm">평면도 불러오는 중</p>}
    {status === 'error' && <p role="status" className="mt-2 text-sm">평면도를 불러오지 못했습니다. <button type="button" onClick={() => setAttempt(attempt + 1)} className="font-semibold text-blue-800 underline">다시 시도</button></p>}
    {status === 'ready' && !plan && <div className="mt-2 space-y-1 text-sm" role="status">
      <p>{area && plans.length ? '해당 전용면적에 저장된 도면이 없습니다.' : '저장된 도면이 없습니다.'}</p>
      {!plans.length && gap && <p className="text-slate-600">{gap.reason}</p>}
    </div>}
    {plan && <figure className="mt-3 space-y-2">
      {options.length > 1 ? <div role="group" aria-label="평면도 타입" className="flex flex-wrap gap-1.5">
        {options.map((option, index) => <button type="button" key={option.image} aria-pressed={index === selected}
          className={`rounded border px-2 py-1 text-xs ${index === selected ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-300 bg-white'}`}
          onClick={() => { setFailedImage(undefined); setSelected(index); }}>{option.label}</button>)}
      </div> : <figcaption className="text-sm">{plan.label}</figcaption>}
      {failedImage === plan.image
        ? <p className="text-sm text-slate-600" role="status">등록된 도면 이미지를 불러오지 못했습니다. 다른 타입을 선택하거나 페이지를 다시 열어 주세요.</p>
        : <img className="mx-auto w-full max-w-xl rounded bg-white object-contain" alt={`${name} ${plan.label} 평면도`} loading="lazy" src={plan.image} referrerPolicy="no-referrer" onError={() => setFailedImage(plan.image)} />}
    </figure>}
  </section>;
}
