import type { PublishedPlan } from '../../../src/types/planConfig';

export function PublishedPlanSummary({ plan, view }: { plan: PublishedPlan; view: 'site' | 'units' }) {
  return <section aria-label={view === 'site' ? '서울시 공개 배치 계획' : '서울시 공개 타입별 세대수'} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 className="text-sm font-bold text-slate-900">{view === 'site' ? '배치 계획' : '타입별 계획 세대수'}</h3>
      <a href={plan.sourceUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-700 underline underline-offset-2">서울시 {plan.date} · 배치도 원본</a>
    </div>
    {view === 'site' ? <>
      <dl className="grid grid-cols-3 gap-1.5 text-center">
        {[['전체', plan.total, '세대'], ['공공임대', plan.rental, '세대'], ['주거동', plan.buildingCount, '동']].map(([label,value,unit]) =>
          <div key={label} className="rounded-lg bg-slate-50 p-2"><dt className="text-xs text-slate-600">{label}</dt><dd className="font-bold tabular-nums">{value.toLocaleString('ko-KR')}{unit}</dd></div>)}
      </dl>
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700"><strong className="mr-1">주택용지 {plan.blocks.length}곳</strong>{plan.blocks.map(block =>
        <span key={block} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">{block}</span>)}</p>
      <p className="text-xs text-slate-600">동 번호와 세부 타입을 연결하는 배정표는 공개 자료에서 확인하지 못했습니다.</p>
    </> : <>
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
        {plan.sizes.map(([area, units, color]) =>
          <li key={area} className="flex min-w-0 items-center justify-between gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold"><span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-sm ring-1 ring-black/15" style={{ backgroundColor: color }}/>{area}㎡</span>
            <strong className="whitespace-nowrap">{units.toLocaleString('ko-KR')}</strong>
          </li>)}
      </ul>
      <p className="text-xs text-slate-600">총 {plan.total.toLocaleString('ko-KR')}세대 · 아래 2019년 인가본과는 별도입니다.</p>
    </>}
  </section>;
}
