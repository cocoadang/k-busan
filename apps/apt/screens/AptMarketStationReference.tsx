import { useEffect, useState } from 'react';
import type { AptLocationGrade } from '../../../src/housing/aptLocationScores';
import { aptMarketStationOfficialEvidence, aptMarketStationOsmCopyright, reviewedMarketStationExit, type ReviewedMarketStationExit } from '../../../src/housing/aptReviewedMarketStationExits';

type Identity = Parameters<typeof reviewedMarketStationExit>[0];
export function AptScoredStationExterior({grade}: {grade?: AptLocationGrade}) {
  if (grade?.distanceBasis !== 'boundary' || grade.stationDistanceMetres === undefined || !grade.label || !grade.source) return null;
  const [station, distance] = grade.label.split(' · ');
  return <p className="mt-1 text-xs text-slate-600" title={grade.summary}>
    {station} · {distance}
    {grade.stationOfficialReference && <>{' · '}<a className="underline" href={grade.stationOfficialReference}>출입구 출처</a></>}
    {' · '}<a className="underline" href={grade.source}>지도 좌표</a>
    {' · '}<a className="underline" href={aptMarketStationOsmCopyright}>© OpenStreetMap contributors</a>
  </p>;
}

export function AptMarketStationReference({ complex }: {complex: Identity}) {
  const [result, setResult] = useState<{identity: Identity; exit: ReviewedMarketStationExit}>();
  useEffect(() => {
    let active = true;
    void reviewedMarketStationExit(complex).then(exit => {
      if (active) setResult(exit ? {identity: complex, exit} : undefined);
    }).catch(() => { if (active) setResult(undefined); });
    return () => { active = false; };
  }, [complex]);
  const exit = result?.identity === complex ? result.exit : undefined;
  if (!exit) return null;
  const official = aptMarketStationOfficialEvidence(exit);
  const basis = exit.basis === 'anchor' ? '단지 지도 기준점' : exit.outlineSource === 'sales_plan' ? '분양계획 경계' : '단지 지도 경계';
  return <p className="mt-1 text-xs text-slate-600">
    {exit.station}역 {exit.ref}번 출입구 · {basis} 직선 {Math.round(exit.metres).toLocaleString('ko-KR')}m
    {' · '}보행거리 아님{' · '}
    <a className="underline" href={official.url}>{official.label}</a>
    {' · '}<a className="underline" href={`https://www.openstreetmap.org/node/${exit.node}`}>지도 좌표</a>
    {' · '}<a className="underline" href={aptMarketStationOsmCopyright}>© OpenStreetMap contributors</a>
  </p>;
}
