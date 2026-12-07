import { floorPlanGaps, RaemianSurFloorPlans } from './RaemianSurFloorPlans';
import largeApartments from '../../../src/housing/largeApartmentCatalog.json';
import floorPlans from '../../../src/housing/largeApartmentFloorPlans.json';

export default function FloorPlanCatalog() {
  const sources: Record<string, {url: string; source: string} | null> = floorPlans;
  return <section aria-labelledby="floor-plan-title">
    <h1 id="floor-plan-title" className="text-2xl font-bold">대단지 평면도</h1>
    <p className="mt-2 text-sm text-slate-600">서울·광명·과천·분당 3,000세대 이상 조사 목록. 원본에서 전용면적과 타입을 확인할 수 있습니다.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {largeApartments.apartments.map(apt => {
        const plan = floorPlanGaps[apt.name]?.source ?? sources[apt.name];
        return <article key={apt.name} className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-bold">{apt.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{[apt.city, apt.district, apt.neighborhood].filter(Boolean).join(' ')} · {apt.households.toLocaleString('ko-KR')}세대</p>
          <RaemianSurFloorPlans name={apt.name} />
          {plan && <a className="mt-2 inline-block text-xs text-blue-800 underline" href={plan.url} target="_blank" rel="noreferrer">출처 · {plan.source}</a>}
        </article>;
      })}
    </div>
  </section>;
}
