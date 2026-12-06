import { useMemo, useState, type FormEvent } from 'react';
import type { AptOutline, AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { locationGradeAxes } from '../../../src/components/ApartmentRadar';
import { isProvisionalAptSchoolScore, maxAptLocationScore, readAptLocationScore, type AptLocationGrade } from '../../../src/housing/aptLocationScores';
import { aptSearchArea } from '../../../src/housing/aptBudgetSales';
import { WorkplaceField, type WorkplaceInput } from './AptWorkplaceField';
import { findAptMatches, type AptSearchFeed, type AptUnitType, type SearchQuery } from '../../../src/housing/aptSearchMatches';
import type { AptCommute, AptTransitNetwork } from '../../../src/housing/aptTransitRouting';
import { aptCommuteScore } from '../../../src/housing/aptWorkplaceRanking';
import apartmentDetails from '../../../src/housing/aptCardDetails.json';
import { aptOfficialComplexFacts } from '../../../src/housing/aptOfficialComplexFacts';
import { aptComplexGroup, aptDisplayName } from '../../../src/housing/aptComplexNames';

type Grades = AptLocationGrade[];
export type Complex = { id: string; name: string; dong: string; district: string; region: string; homes: number; address: string; approvalDate?: string | null; coordinates?: [number, number]; routeEntrances?: [number, number][]; outline?: AptOutline; outlineSource?: AptOutlineSource; outlineReference?: string; unitTypes?: AptUnitType[]; details?: CardDetails; grades: Grades };
export type SearchFeed = AptSearchFeed<Complex>;
const pageSize = 24;
const commuteMode = { rail: '지하철', walk: '도보', bus: '버스', mixed: '지하철·버스' };
const formatCommute = (trip: AptCommute | null) => trip
  ? commuteMode[trip.mode] + ' 약 ' + Math.round(trip.minutes) + '분 · ' + trip.km.toFixed(1) + 'km' + (trip.source === 'kakao' ? '' : ' · 추정')
    + (trip.comparedEntrances && trip.comparedEntrances > 1 ? ' · 출입구 ' + trip.comparedEntrances + '곳 비교' : '')
  : '경로 미확인';
function commuteDetails(trip?: AptCommute | null) {
  if (!trip) return '';
  const times = trip.duration ? [
    ['도보', trip.duration.walking], ['승차', trip.duration.rail],
    [trip.source === 'kakao' ? '환승 도보' : '환승', trip.duration.transfer], ['대기', trip.duration.waiting],
  ].filter(([, minutes]) => Number(minutes) > 0).map(([label, minutes]) => `${label} ${Math.round(Number(minutes))}분`) : [];
  const transfers = trip.transfers ?? trip.railTransfers;
  if (transfers !== undefined) {
    if (trip.mode === 'mixed' && trip.railTransfers === 0 && transfers) {
      times.push(`환승 ${transfers}회 (지하철끼리 환승 없음)`);
    } else if (trip.mode === 'rail') {
      times.push(transfers ? `지하철 환승 ${transfers}회` : '지하철 환승 없음');
    } else {
      times.push(transfers ? `환승 ${transfers}회` : '환승 없음');
    }
  }
  const { points, deducted } = aptCommuteScore(trip);
  times.push(`통근 ${formatScore(points)}점` + (deducted > 0 ? ` (−${formatScore(deducted)}점)` : ''));
  return times.join(' · ');
}

const formatScore = (points: number) => points.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export const formatPrice = (price: number) => {
  const eok = Math.floor(price / 10000);
  const remainder = price % 10000;
  return [eok ? `${eok}억` : '', remainder ? `${remainder.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ') + ' 원';
};

type CardDetails = { floorAreaRatio?: number; coverageRatio?: number; parkingPerHome?: number; rentalShare?: number };
const detailsById: Record<string, CardDetails> = apartmentDetails;

export function ApartmentFacts({ complex }: { complex: Complex }) {
  const official = aptOfficialComplexFacts(complex.id);
  const details = { ...detailsById[complex.id], ...complex.details, ...official };
  const approvalYear = complex.approvalDate?.slice(0, 4);
  const percent = (value?: number) => value == null ? '—' : value.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '%';
  const ratio = (value?: number) =>
    value != null && details.ratioBasis ? percent(value) + ' · ' + details.ratioBasis : percent(value);
  const facts = [
    ['연식', approvalYear ? approvalYear + '년 준공' : '—'],
    ['용적률', ratio(details.floorAreaRatio)],
    ['건폐율', ratio(details.coverageRatio)],
    ['세대당 주차', details?.parkingPerHome == null ? '—' : details.parkingPerHome.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '대'],
    ['임대 비율', percent(official.rentalShare ?? complex.details?.rentalShare)],
  ];
  return <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-3">
    {facts.map(([name, value]) => <div key={name} className="min-w-0">
      <dt className="text-slate-600" title={name === '임대 비율' ? '전체 공급 세대 중 공공·민간 임대주택으로 공급된 세대의 비율' : undefined}>{name}</dt>
      <dd className="font-medium tabular-nums text-slate-900" aria-label={value === '—' ? '미확인' : undefined}>{value}</dd>
    </div>)}
  </dl>;
}

export function LocationRadar({ grades }: { grades: Grades }) {
  const point = (index: number, value: number) => {
    const radians = index * Math.PI / 3 - Math.PI / 2;
    const radius = 50 * value / maxAptLocationScore;
    return [70 + Math.cos(radians) * radius, 70 + Math.sin(radians) * radius];
  };
  const polygon = (value: number) => grades.map((_, index) => point(index, value).join(',')).join(' ');
  const scores = grades.map(readAptLocationScore);
  const stationPending = grades[1]?.pending;
  const stationReview = stationPending?.startsWith('경로 재확인 필요') ? stationPending : undefined;
  const measured = scores.map((score, index) => score === null || (index === 1 && stationReview) ? null : point(index, score));
  return <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-2" role="group" aria-label="브역대신평초 6각형">
      <svg viewBox="0 0 140 140" className="w-28 shrink-0 text-blue-700" aria-hidden="true">
        {[2, 4, 6, 8, 10].map(value => <polygon key={value} points={polygon(value)} fill="none" stroke="#cbd5e1" />)}
        {measured.every(Boolean) && <polygon points={measured.map(p => p?.join(',')).join(' ')} fill="#bfdbfe" fillOpacity="0.7" />}
        {measured.map((p, index) => {
          const [x, y] = point(index, 12);
          const next = measured[(index + 1) % measured.length];
          return <g key={locationGradeAxes[index][0]}>
            <text x={x} y={y} dominantBaseline="middle" textAnchor="middle" fontSize="10" fill="currentColor">{locationGradeAxes[index][0]}</text>
            {p && next && <line x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]} stroke="currentColor" strokeWidth="2" />}
            {p && <circle cx={p[0]} cy={p[1]} r="3" fill="currentColor" />}
          </g>;
        })}
      </svg>
      <dl className="min-w-0 flex-1 space-y-1 text-xs">
        {scores.map((score, index) => {
          const review = index === 1 ? stationReview : undefined;
          const schoolProvisional = index === 5 && isProvisionalAptSchoolScore(grades[index]);
          return (
            <div key={locationGradeAxes[index][0]} className="flex items-baseline justify-between gap-x-2">
              <dt className="font-semibold" title={review ?? (index === 1 || index === 5
                ? [grades[index].label, grades[index].summary].filter(Boolean).join(' · ') || undefined : undefined)}>
                {locationGradeAxes[index][1]}
              </dt>
              {review
                ? <dd className="min-w-0 text-right text-amber-800">
                  <details>
                    <summary className="cursor-pointer">경로 재확인 필요</summary>
                    <p className="mt-1 max-w-48 text-left text-slate-700">{review.replace(/^경로 재확인 필요: /, '')}</p>
                  </details>
                </dd>
                : schoolProvisional
                  ? <dd className="min-w-0 text-right text-amber-900">
                    <details>
                      <summary className="cursor-pointer tabular-nums">{score}/{maxAptLocationScore} <span className="rounded bg-amber-50 px-1 text-[10px]">임시</span></summary>
                      <p className="mt-1 max-w-48 text-left text-slate-700">
                        {[grades[index].label, grades[index].pending, grades[index].summary].filter(Boolean).join(' · ') || '배정 학교 또는 통학로 확인이 필요한 점수입니다.'}
                      </p>
                    </details>
                  </dd>
                  : <dd className="tabular-nums text-slate-700" aria-label={score === null ? '미확인' : undefined}>
                    {score === null ? '—' : score + '/' + maxAptLocationScore}
                  </dd>}
            </div>
          );
        })}
      </dl>
  </div>;
}

function PriceRange({ minimum, budget, onMinimum, onBudget }: {
  minimum: string; budget: string; onMinimum: (value: string) => void; onBudget: (value: string) => void;
}) {
  const upper = Math.max(50, Math.ceil(Math.max(Number(minimum), Number(budget)) / 10) * 10);
  const high = budget === '' ? upper : Number(budget);
  const low = Math.min(Number(minimum), high);
  const thumb = 'pointer-events-none absolute inset-x-0 top-0 m-0 h-8 w-full appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-blue-500 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-blue-700 [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-blue-700';
  return (
    <fieldset className="col-span-full min-w-0 rounded-xl bg-slate-50 px-4 py-2">
      <legend className="text-sm font-semibold">매매가 범위</legend>
      <div className="relative h-8">
        <div className="absolute inset-x-2.5 top-3 h-2 rounded-full bg-slate-200" aria-hidden="true">
          <div className="absolute h-full rounded-full bg-blue-600" style={{ left: `${low / upper * 100}%`, right: `${(1 - high / upper) * 100}%` }} />
        </div>
        <input type="range" aria-label="최소 매매가 범위 (억 원)" min={0} max={upper} step="0.1" value={low}
          className={thumb} onChange={event => onMinimum(String(Math.min(Number(event.target.value), high)))} />
        <input type="range" aria-label="최대 매매가 범위 (억 원)" min={0} max={upper} step="0.1" value={high}
          className={thumb} onChange={event => onBudget(String(Math.max(Number(event.target.value), Number(minimum), 0.1)))} />
      </div>
      <div className="flex justify-between text-xs text-slate-600" aria-hidden="true"><span>0억 원</span><span>{upper}억 원</span></div>
    </fieldset>
  );
}

export default function ApartmentBudgetSearch() {
  const [budget, setBudget] = useState('');
  const [minimum, setMinimum] = useState('');
  const [workplaces, setWorkplaces] = useState<WorkplaceInput[]>([{ text: '' }, { text: '' }]);
  const [workplaceError, setWorkplaceError] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState<SearchQuery | null>(null);
  const [salesError, setSalesError] = useState(false);
  const [feed, setFeed] = useState<SearchFeed | null>(null);
  const [network, setNetwork] = useState<AptTransitNetwork | null>(null);
  const [measured, setMeasured] = useState<Map<string, (AptCommute | null)[]> | undefined>();
  const [networkError, setNetworkError] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [rangeError, setRangeError] = useState(false);
  const matches = useMemo(() => query ? findAptMatches<Complex>(query, feed, network, measured) : [], [query, feed, network, measured]);
  const pageCount = Math.ceil(matches.length / pageSize);
  const firstRank = (page - 1) * pageSize + 1;
  const shown = matches.slice(firstRank - 1, page * pageSize);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const maximum = budget === '' ? Infinity : Math.round(Number(budget) * 10000);
    const lower = Math.round(Number(minimum) * 10000);
    const invalid = (budget !== '' && (!Number.isSafeInteger(maximum) || maximum <= 0))
      || !Number.isSafeInteger(lower) || lower < 0 || lower > maximum;
    setRangeError(invalid);
    const unselected = workplaces.some(value => value.text.trim() && !value.selected);
    setWorkplaceError(unselected);
    if (invalid || unselected) return;
    const selectedWorkplaces = workplaces.flatMap((value, index) =>
      value.selected ? [{ number: index + 1, place: value.selected }] : [],
    );
    setPage(1);
    const nextQuery = { minimum: lower, maximum, workplaces: selectedWorkplaces };
    setQuery(nextQuery);
    setMeasured(undefined);
    let sales = feed;
    let transit = network;
    const needSales = !feed || Date.now() - checkedAt >= 60_000;
    const needNetwork = selectedWorkplaces.length > 0 && !network;
    if (!needSales && !needNetwork && !selectedWorkplaces.length) return;
    setLoading(true);
    const requests: Promise<void>[] = [];
    if (needSales) requests.push(fetch('/api/apt/search', { signal: AbortSignal.timeout(20_000) })
      .then(async response => {
        if (!response.ok) throw Error('APT_SEARCH_UNAVAILABLE');
        sales = await response.json() as SearchFeed;
        setFeed(sales);
        setSalesError(false);
        setCheckedAt(Date.now());
      }).catch(() => setSalesError(true)));
    if (needNetwork) {
      setNetworkError(false);
      requests.push(fetch('/api/apt/transit-network', { signal: AbortSignal.timeout(15_000) })
        .then(async response => {
          if (!response.ok) throw Error('APT_TRANSIT_NETWORK_UNAVAILABLE');
          transit = await response.json() as AptTransitNetwork;
          setNetwork(transit);
        }).catch(() => setNetworkError(true)));
    }
    await Promise.all(requests);
    if (sales && selectedWorkplaces.length) {
      const candidates = findAptMatches<Complex>(nextQuery, sales, transit)
        .filter(({ complex }) => Array.isArray(complex.coordinates)).slice(0, 8);
      if (candidates.length) {
        try {
          let extraOrigins = 24 - candidates.length;
          const originGroups = candidates.map(({ complex }) => {
            const entrances = complex.routeEntrances;
            if (entrances?.length && entrances.length - 1 <= extraOrigins) {
              extraOrigins -= entrances.length - 1;
              return entrances;
            }
            return [complex.coordinates!];
          });
          const response = await fetch('/api/apt/commute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ originGroups,
              offices: selectedWorkplaces.map(({ place }) => place.coordinates) }),
            signal: AbortSignal.timeout(10_000),
          });
          if (response.ok) {
            const { routes } = await response.json() as { routes: (AptCommute | null)[][] };
            const found = new Map<string, (AptCommute | null)[]>();
            candidates.forEach(({ complex }, index) => {
              if (routes[index]?.some(Boolean)) found.set(complex.id, routes[index]);
            });
            if (found.size) setMeasured(found);
          }
        } catch { /* The estimated results remain available. */ }
      }
    }
    setLoading(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:items-end sm:p-5">
        <label className="grid gap-1 text-sm font-semibold">최소 매매가 (억 원)
          <input className="min-w-0 rounded-lg border border-slate-300 p-2.5 text-base" type="number" min="0" step="0.0001"
            placeholder="선택" value={minimum} onChange={event => { setMinimum(event.target.value); setRangeError(false); }} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">최대 매매가 (억 원)
          <input className="min-w-0 rounded-lg border border-slate-300 p-2.5 text-base" type="number" min="0.0001" step="0.0001"
            placeholder="선택" value={budget} onChange={event => { setBudget(event.target.value); setRangeError(false); }} />
        </label>
        {workplaces.map((value, index) => <div key={index} className="min-w-0 self-start"><WorkplaceField number={index + 1} value={value} onChange={next => {
          setWorkplaces(values => values.map((current, i) => i === index ? next : current));
          setWorkplaceError(false);
        }} /></div>)}
        {workplaceError && <p role="alert" className="text-sm text-red-700 sm:col-span-full">입력한 회사의 위치를 찾아 선택해 주세요.</p>}
        <PriceRange minimum={minimum} budget={budget} onMinimum={value => { setMinimum(value); setRangeError(false); }}
          onBudget={value => { setBudget(value); setRangeError(false); }} />
        {rangeError && <p role="alert" className="text-sm text-red-700 sm:col-span-full">최소 매매가를 최대 매매가 이하로 입력하세요.</p>}
        <button type="submit" disabled={loading} className="col-span-full min-h-11 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:justify-self-start">아파트 찾기</button>
      </form>
      {query && <div aria-live="polite">
        {loading ? <p role="status">저장된 단지와 실거래를 불러오고 있습니다.</p> : (
          <section aria-labelledby="apartment-search-results" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 id="apartment-search-results" className="text-lg font-bold">검색 결과 <span className="text-sm font-normal text-slate-600">{matches.length}개 단지 · 전용 {aptSearchArea.minimum}~{aptSearchArea.maximum}㎡</span></h2>
            {salesError && feed && <p role="status" className="mt-1 text-sm text-amber-800">실거래 갱신에 실패해 직전에 불러온 자료를 표시합니다.</p>}
            {query.workplaces.length > 0 && networkError && !measured?.size && <p role="status" className="mt-1 text-sm text-amber-800">지하철 노선망을 불러오지 못해 매매가와 6각형 점수로 정렬했습니다. 다시 검색하면 재시도합니다.</p>}
            {!feed && <p role="alert" className="mt-2 text-sm text-red-700">Apt 검색 데이터를 불러오지 못했습니다. 잠시 후 다시 검색해 주세요.</p>}
            {matches.length ? <ol start={firstRank} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map(({ complex, listing: [date, area, price], commutes, points, priority, usesOlderSale }, index) => {
                const rank = firstRank + index;
                const isTopThree = rank <= 3;
                const name = aptDisplayName(complex);
                return <li key={complex.id} className={`min-w-0 rounded-xl border p-4 ${isTopThree ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white'}`}>
                  <h3 className="flex items-center gap-2 font-semibold">
                    <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold tabular-nums ${isTopThree ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{rank}위</span>
                    <a className="min-w-0 truncate text-blue-800 hover:underline" title={name} href={`/?view=map&complex=${encodeURIComponent(complex.id)}&area=${area}`}>{name}</a>
                    <span className="shrink-0 whitespace-nowrap text-xs font-normal text-slate-600">
                      · {complex.homes.toLocaleString('ko-KR')}세대
                      {aptComplexGroup(complex.id) && <span className="sr-only sm:not-sr-only"> (통합 관리)</span>}
                    </span>
                  </h3>
                  {query.workplaces.length > 0 && <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                    {query.workplaces.map(({ number, place }, index) => {
                      const trip = commutes[index];
                      const details = commuteDetails(trip);
                      const { railPenalty, busPenalty } = aptCommuteScore(trip);
                      const deductions = [
                        railPenalty && `지하철 ${railPenalty / 10}회 탑승 −${railPenalty}점`,
                        busPenalty && `버스 ${busPenalty / 20}회 탑승 −${busPenalty}점`,
                      ].filter(Boolean).join(' · ');
                      const penaltyTitle = trip?.mode === 'mixed' && !trip.boardings && deductions
                        ? '확인 가능한 최소 탑승 감점 · ' + deductions : deductions;
                      return <div key={number} className="flex gap-1">
                        <dt title={place.address || place.label}>회사 {number}</dt>
                        <dd className="tabular-nums"><span className="font-semibold text-blue-800">{formatCommute(trip)}</span>
                          {details && <small className="block text-xs" title={penaltyTitle || undefined}>{details}</small>}</dd>
                      </div>;
                    })}
                  </dl>}
                  {query.workplaces.length > 0 && <details className="mt-2 text-xs text-slate-700">
                    <summary className="cursor-pointer font-medium tabular-nums">종합 {formatScore(priority)}점</summary>
                    <p className="mt-1 tabular-nums">매매가 {formatScore(points.price)}점 · 6각형 {formatScore(points.location)}점 · 통근 {formatScore(points.commute)}점</p>
                  </details>}
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 py-1.5 text-sm tabular-nums">
                    <span>{area}㎡{usesOlderSale && <time dateTime={date} className="ml-2 text-xs text-slate-600">{date} 계약</time>}</span>
                    <strong>{formatPrice(price)}</strong>
                  </div>
                  <LocationRadar grades={complex.grades} />
                </li>;
              })}
            </ol> : feed && <p className="mt-4 text-sm text-slate-700">가격과 전용면적 조건에 맞는 거래가 없습니다.</p>}
            {pageCount > 1 && <nav className="mt-5 flex items-center justify-center gap-4 text-sm" aria-label="검색 결과 페이지">
              <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}
                className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">이전</button>
              <span className="tabular-nums">{page} / {pageCount}</span>
              <button type="button" disabled={page === pageCount} onClick={() => setPage(page + 1)}
                className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">다음</button>
            </nav>}
          </section>
        )}
      </div>}
    </div>
  );
}
