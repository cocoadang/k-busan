import { buildingLabel, buildingWalkRanges, formatWalkRange, type BuildingRoute, type BuildingWalk } from '../housing/aptBuildingWalks';

const distance = (meters: number) => meters.toLocaleString('ko-KR') + 'm';

function WalkingRoute({ label, route }: { label: string; route?: BuildingRoute }) {
  return <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
    <dt className="font-medium">{label}</dt>
    <dd>
      {route ? <>
        <span>{route.name} {distance(route.meters)} · 약 {Math.max(1, Math.round(route.meters / 80))}분</span>
        <small className="block text-slate-600">{route.gate.registered ? '지도에 등록된 출입구' : '보행망으로 추정한 단지 출입구'}
          {route.estimated && ' · 추정 경로'}</small>
        {label === '초등학교' && <small className="block text-slate-600">차도 횡단 횟수·차로 수 미확인</small>}
      </> : '경로 자료 없음'}
    </dd>
  </div>;
}

export function AptBuildingWalkPanel({ buildings, active, onSelect }: {
  buildings: BuildingWalk[];
  active?: BuildingWalk;
  onSelect: (id: string) => void;
}) {
  const ranges = buildingWalkRanges(buildings);
  if (!ranges) return null;
  return <section className="mt-4 rounded-lg bg-slate-50 p-3 text-sm" aria-label="동별 보행 거리">
    <h3 className="font-semibold">동별 보행 거리</h3>
    <dl className="mt-2 space-y-1 text-xs">
      <div className="flex justify-between gap-2"><dt>지하철역</dt><dd>{ranges.station ? formatWalkRange(ranges.station) : '경로 자료 없음'}</dd></div>
      <div className="flex justify-between gap-2"><dt>배정 초등학교</dt><dd>{ranges.school ? formatWalkRange(ranges.school) : '경로 자료 없음'}</dd></div>
    </dl>
    <label className="mt-3 grid gap-1">
      <span className="font-medium">주거동</span>
      <select className="rounded border border-slate-300 bg-white px-2 py-1" value={active?.id ?? ''} onChange={event => onSelect(event.target.value)}>
        <option value="">동 선택</option>
        {buildings.map((item, index) => <option key={item.id} value={item.id}>{buildingLabel(item, index)}</option>)}
      </select>
    </label>
    {active && <dl className="mt-3 space-y-2 text-xs">
      <WalkingRoute label="지하철역" route={active.station} />
      <WalkingRoute label="초등학교" route={active.school} />
    </dl>}
    <a className="mt-2 block text-right text-xs text-slate-600 underline" href="https://www.openstreetmap.org/copyright">보행망 © OpenStreetMap</a>
  </section>;
}
