import { Fragment, useMemo, useState, type FormEvent } from 'react';
import type { AptOutline, AptOutlineSource } from '../../../src/housing/aptComplexOutline';
import { locationGradeAxes } from '../../../src/components/ApartmentRadar';
import { maxAptLocationScore, readAptLocationScore, type AptLocationGrade } from '../../../src/housing/aptLocationScores';
import type { AptSchoolEnrollmentNotice } from '../../../src/housing/aptSchoolEnrollmentNotice';
import type { AptReviewedSchoolAssignment } from '../../../src/housing/aptReviewedSchoolRoutes';
import { aptSearchArea } from '../../../src/housing/aptBudgetSales';
import { WorkplaceField, type WorkplaceInput } from './AptWorkplaceField';
import { aptMeasuredOriginGroups, findAptMatches, type AptSearchFeed, type AptUnitType, type SearchQuery } from '../../../src/housing/aptSearchMatches';
import type { AptCommute, AptTransitNetwork } from '../../../src/housing/aptTransitRouting';
import { aptWorkplaceHubForText, kakaoOfficeSelection, restoreAptOfficeOrder } from '../../../src/housing/aptWorkplaceHubs';
import { verifiedAptCommuteScore, type AptRecommendationTiers } from '../../../src/housing/aptWorkplaceRanking';
import apartmentDetails from '../../../src/housing/aptCardDetails.json';
import { aptOfficialComplexFacts } from '../../../src/housing/aptOfficialComplexFacts';
import { mixedTenureHouseholds, usesMixedTenureResidentialRegister } from '../../../src/housing/aptMixedTenure';
import { aptComplexGroup, aptDisplayName } from '../../../src/housing/aptComplexNames';

type Grades = AptLocationGrade[];
export type Complex = { schoolEnrollment2027?: AptSchoolEnrollmentNotice; reviewedSchoolAssignment?: AptReviewedSchoolAssignment; marketOnly?: boolean; id: string; name: string; dong: string; district: string; region: string; livingArea?: string; homes: number; address: string; approvalDate?: string | null; coordinates?: [number, number]; routeEntrances?: [number, number][]; outline?: AptOutline; outlineSource?: AptOutlineSource; outlineReference?: string; unitTypes?: AptUnitType[]; details?: CardDetails; grades: Grades };
export type SearchFeed = AptSearchFeed<Complex> & { revision?: string };
type TierFeed = { revision: string; tiers: AptRecommendationTiers };
const pageSize = 24;
const commuteMode = { rail: '지하철', walk: '도보', bus: '버스', mixed: '지하철·버스' };
function commuteDetails(trip: AptCommute | null, includedInRanking: boolean) {
  if (!trip) return '';
  const times = [trip.km.toFixed(1) + 'km'];
  if (trip.duration) times.push(...[
    ['도보', trip.duration.walking], ['승차', trip.duration.rail],
    [trip.source === 'kakao' ? '환승 도보' : '환승', trip.duration.transfer], ['대기', trip.duration.waiting],
  ].filter(([, minutes]) => Number(minutes) > 0).map(([label, minutes]) => `${label} ${Math.round(Number(minutes))}분`));
  const transfers = trip.transfers ?? trip.railTransfers;
  if (transfers !== undefined) {
    if (trip.mode === 'mixed' && trip.railTransfers === 0 && transfers) {
      times.push(`환승 ${transfers}회 (지하철끼리 환승 없음)`);
    } else if (trip.mode === 'rail') {
      times.push(transfers ? `환승 ${transfers}회` : '환승 없음');
    } else {
      times.push(transfers ? `환승 ${transfers}회` : '환승 없음');
    }
  }
  if (trip.comparedEntrances && trip.comparedEntrances > 1) times.push(`출입구 ${trip.comparedEntrances}곳 비교`);
  const score = verifiedAptCommuteScore(trip);
  times.push(score ? `통근 ${formatScore(score.points)}점${includedInRanking ? '' : ' · 순위 미반영'}`
    : trip.centerFallback ? '단지 중심점 기준 · 점수 제외'
      : trip.source === 'kakao' ? '승차 횟수 미확인 · 점수 제외' : '추정 경로 · 점수 제외');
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
  const mixed = mixedTenureHouseholds(complex.id);
  const rentalHint = mixed ? `${usesMixedTenureResidentialRegister(complex.id) ? '건축물대장 주거 세대 기준' : 'K-apt 합산 기준'}: 임대 ${mixed.rentalHomes.toLocaleString('ko-KR')}세대 / 전체 ${mixed.homes.toLocaleString('ko-KR')}세대`
    : '전체 공급 세대 중 공공·민간 임대주택으로 공급된 세대의 비율';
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
      <dt className="text-slate-600" title={name === '임대 비율' ? rentalHint : undefined}>{name}</dt>
      <dd className="font-medium tabular-nums text-slate-900" aria-label={value === '—' ? '미확인' : undefined}>{value}</dd>
    </div>)}
  </dl>;
}

export function SchoolEnrollmentNote({ notice, reviewed, representative }: {
  notice?: AptSchoolEnrollmentNotice; reviewed?: AptReviewedSchoolAssignment; representative?: AptLocationGrade;
}) {
  if (!notice) return reviewed ? <p className="mt-1 text-xs text-slate-600">
    통학구역 ({reviewed.edition.replaceAll('-', '.')} 학구도 기준)
    {reviewed.coverage === 'split-zone' ? ' · 주소별 배정이 다릅니다.'
      : reviewed.zones.length === 1 && !hasRepresentativeSchoolDetail(representative, undefined, reviewed)
        ? ': ' + reviewed.zones[0].name : ''}
    {' · '}<a className="underline" href={reviewed.source}>공식 학구도</a>
  </p> : null;
  const years = (notice.confirmedAcademicYears ?? [notice.academicYear]).join('·');
  if (notice.coverage === 'split-zone') return <div className="mt-1 space-y-0.5 text-xs text-slate-600">
    <p>통학구역 ({years}학년도) · 주소별 배정이 다릅니다.</p>
    <p>대표 학교는 비교용이며, 실제 배정은 주소별 고시를 확인하세요.</p>
    <p>
      <a className="underline" href={notice.noticeUrl}>의왕 통학구역</a>
      {' · '}<a className="underline" href={notice.addressJoinUrl}>안양 통학구역</a>
      {' · '}<a className="underline" href={notice.zoneGeometrySource}>공식 학구도</a>
    </p>
  </div>;
  return <div className="mt-1 space-y-0.5 text-xs text-slate-600">
    <p>
      배정 초등학교 ({years}학년도){!hasRepresentativeSchoolDetail(representative,notice) && ': ' + notice.school.name}
      {' · '}<a className="underline" href={notice.noticeUrl}>교육지원청 확정 공고</a>
    </p>
  </div>;
}


function hasRepresentativeSchoolDetail(grade?: AptLocationGrade, notice?: AptSchoolEnrollmentNotice, reviewed?: AptReviewedSchoolAssignment) {
  if (!grade?.label || grade.grade === null) return false;
  const [name] = grade.label.split(' · ');
  if (/[·,/]/.test(name)) return false;
  const official = notice ? (notice.coverage === 'split-zone' ? notice.zones : [notice.school]) : reviewed?.zones;
  const normalize = (school: string) => school.replace(/ 배정구역 기준$/, '').replace(/등학교$/, '').trim();
  return !official?.length || official.some(school => normalize(school.name) === normalize(name));
}

export function RepresentativeSchoolDetail({ grade, notice, reviewed }: {
  grade?: AptLocationGrade; notice?: AptSchoolEnrollmentNotice; reviewed?: AptReviewedSchoolAssignment;
}) {
  if (!grade || !hasRepresentativeSchoolDetail(grade,notice,reviewed)) return null;
  return <p className="mt-1 text-xs text-slate-600" aria-label="대표 초등학교 거리">
    {grade.label}
    {grade.source && <> {' · '}<a className="underline" href={grade.source}>거리 출처</a></>}
  </p>;
}

export function LocationRadar({ grades, compact = false, rankingAxes }: { grades: Grades; compact?: boolean; rankingAxes?: readonly boolean[] }) {
  const point = (index: number, value: number) => {
    const radians = index * Math.PI / 3 - Math.PI / 2;
    const radius = 50 * value / maxAptLocationScore;
    return [70 + Math.cos(radians) * radius, 70 + Math.sin(radians) * radius];
  };
  const polygon = (value: number) => grades.map((_, index) => point(index, value).join(',')).join(' ');
  const scores = grades.map((metric, index) => compact && rankingAxes?.[index] === false ? null : readAptLocationScore(metric));
  const stationPending = grades[1]?.pending;
  const stationReview = stationPending?.startsWith('경로 재확인 필요') ? stationPending : undefined;
  const measured = scores.map((score, index) => score === null || (index === 1 && stationReview) ? null : point(index, score));
  const axisName = (index: number) => locationGradeAxes[index][1];
  const axisValue = (index: number) => index === 1 && stationReview ? '—' : scores[index] ?? '—';
  const scoreLabel = compact ? scores.flatMap((_, i) => {
    const value = axisValue(i);
    return value === '—' ? [] : [`${axisName(i)} ${value}/10`];
  }).join(', ') : '';
  if (compact && !scoreLabel) return null;
  return <div className={compact
      ? 'flex min-w-0 flex-col items-center justify-center'
      : 'mt-3 flex items-center gap-2 border-t border-slate-200 pt-2'} role="group"
      aria-label={compact ? `브역대신평초 6각형: ${scoreLabel}` : '브역대신평초 6각형'}>
      <svg viewBox={compact ? '-4 0 148 140' : '0 0 140 140'}
        className={compact ? 'w-32 max-w-full shrink-0 text-blue-800' : 'w-28 shrink-0 text-blue-700'} aria-hidden="true">
        {[2, 4, 6, 8, 10].map(value => <polygon key={value} points={polygon(value)} fill="none" stroke="#cbd5e1" />)}
        {measured.every(Boolean) && <polygon points={measured.map(p => p?.join(',')).join(' ')} fill="#bfdbfe" fillOpacity="0.7" />}
        {measured.map((p, index) => {
          const [x, y] = point(index, 12);
          const next = measured[(index + 1) % measured.length];
          if (compact && !p) return null;
          return <g key={locationGradeAxes[index][0]}>
            <text x={x} y={y} dominantBaseline="middle" textAnchor="middle" fontSize={compact ? 12 : 10}
              fontWeight={compact ? 600 : undefined} fill="currentColor">
              {locationGradeAxes[index][0]}{compact ? ` ${axisValue(index)}` : ''}
            </text>
            {p && next && <line x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]} stroke="currentColor" strokeWidth="2" />}
            {p && <circle cx={p[0]} cy={p[1]} r="3" fill="currentColor" />}
          </g>;
        })}
      </svg>
      {compact && !rankingAxes && stationReview && <p className="max-w-40 text-center text-xs text-amber-800"
        title={stationReview}>역 경로 재확인 필요</p>}
      {!compact && <dl className="min-w-0 flex-1 space-y-1 text-xs">
        {scores.map((score, index) => {
          const review = index === 1 ? stationReview : undefined;
          const metric = grades[index];
          const boundary = metric.distanceBasis === 'boundary' || /경계.*직선거리/.test(metric.label ?? '');
          return (
            <div key={locationGradeAxes[index][0]} className="flex items-baseline justify-between gap-x-2">
              <dt className="font-semibold" title={review ?? (index === 1
                ? [metric.label, metric.summary].filter(Boolean).join(' · ') || undefined : undefined)}>
                {locationGradeAxes[index][1]}
              </dt>
              {review
                ? <dd className="min-w-0 text-right text-amber-800">
                  <details>
                    <summary className="cursor-pointer">경로 재확인 필요</summary>
                    <p className="mt-1 max-w-48 text-left text-slate-700">{review.replace(/^경로 재확인 필요: /, '')}</p>
                  </details>
                </dd>
                : <dd className="tabular-nums text-slate-700" aria-label={score === null ? '미확인' : undefined}>
                    {index !== 5 && metric.distanceBasis && <a href={metric.source}
                      title={metric.label ?? undefined} className="mr-1 text-[10px] text-slate-500 underline-offset-2 hover:underline">
                      {boundary ? '직선거리' : metric.distanceBasis === 'boundary-touch' ? '경계 맞닿음' : '보행'}
                    </a>}
                    {score === null ? '—' : score + '/' + maxAptLocationScore}
                  </dd>}
            </div>
          );
        })}
      </dl>}
  </div>;
}

type AptSearchMatch = ReturnType<typeof findAptMatches<Complex>>[number];

export function ApartmentSearchResultCard({ match, workplaces, rank }: {
  match: AptSearchMatch; workplaces: SearchQuery['workplaces']; rank: number;
}) {
  const { complex, listing: [date, area, price], commutes, points, priority, usesOlderSale, tier, commuteComparison, locationComparison } = match;
  const name = aptDisplayName(complex);
  const showScore = points.verifiedWeight > 0;
  const top = showScore && rank <= 3;
  const showRoutes = commutes.some(Boolean);
  const showRadar = locationComparison.some(Boolean);
  const components = [
    ['급지', points.tier, tier ? tier.name + ' · ' + tier.rank.toFixed(1) + '급지' : '확인된 생활권 급지 없음'],
    ['가격', points.price, '입력 예산을 기준으로 5,000만원당 1점 차이, 최대 20점'],
    ...(workplaces.length ? [['통근', points.commute, '모든 검색 결과에서 공통으로 확인된 회사 경로만 순위에 반영합니다.'] as const] : []),
    ['육각형', points.location, '모든 검색 결과에 공통으로 확인된 항목만 비교합니다.'],
  ] as const;
  const scoredComponents = components.flatMap(([label, value, title]) => value === null ? [] : [[label, value, title] as const]);
  return <li className={`@container min-w-0 rounded-xl border p-3 sm:p-3.5 ${top ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white'}`}>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
      <div className="min-w-0">
        <h3 className="flex items-start gap-1.5 text-sm font-semibold leading-tight">
          {showScore && <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-bold tabular-nums ${top ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{rank}위</span>}
          <a className="min-w-0 break-keep py-0.5 text-blue-800 [overflow-wrap:anywhere] hover:underline" href={`/?view=map&complex=${encodeURIComponent(complex.id)}&area=${area}`}>{name}</a>
        </h3>
        <p className="mt-0.5 text-xs tabular-nums text-slate-600">
          {complex.livingArea && <>{complex.livingArea} 생활권 · </>}{complex.homes.toLocaleString('ko-KR')}세대{aptComplexGroup(complex.id) ? ' · 통합 관리' : ''}
        </p>
      </div>
      {showScore && <div role="group" className="whitespace-nowrap text-right leading-none text-blue-900" aria-label={points.verifiedWeight < 100 ? `확인 점수 ${formatScore(priority)}점, 확인 항목 배점 ${points.verifiedWeight}점` : `종합 ${formatScore(priority)}점`}>
        <strong className="text-lg tabular-nums">{formatScore(priority)}</strong><span className="ml-0.5 text-xs">{points.verifiedWeight < 100 ? `/${points.verifiedWeight}점` : '점'}</span>
      </div>}
    </div>
    <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
      <strong className="whitespace-nowrap text-base">{formatPrice(price)}</strong>
      <span className="text-xs text-slate-600">{area}㎡</span>
      {usesOlderSale && <time dateTime={date} className="text-xs text-slate-600">{date} 계약</time>}
    </div>
    {scoredComponents.length > 0 && <dl aria-label="종합 점수 구성" className="mt-1.5 flex flex-wrap gap-1.5 text-xs tabular-nums">
      {scoredComponents.map(([label, value, title]) => <div key={label} title={title} className="inline-flex items-baseline gap-1 rounded-md bg-slate-100 px-1.5 py-0.5">
        <dt className="text-slate-700">{label}</dt>
        <dd className="font-semibold text-slate-900">{`${formatScore(value)}점`}</dd>
      </div>)}
    </dl>}
    {(showRoutes || showRadar) && <div className={`mt-2 grid min-w-0 items-center gap-y-1 border-t border-slate-200 pt-1.5 ${showRoutes && showRadar ? '@[21rem]:grid-cols-[minmax(0,1fr)_8rem] @[21rem]:gap-x-2' : ''}`}>
      {showRoutes && <dl aria-label="회사별 통근" className="grid min-w-0 gap-1.5 text-xs">
        {workplaces.map(({ number, place }, index) => {
          const trip = commutes[index];
          if (!trip) return null;
          return <div key={number} className="min-w-0">
            <dt title={place.address || place.label} className="flex flex-wrap items-baseline gap-x-1.5 font-semibold text-slate-800">
              <span className="whitespace-nowrap">{place.hub ? place.label : `회사 ${number}`}</span>
              <span className="whitespace-nowrap tabular-nums text-blue-800">{`약 ${Math.round(trip.minutes)}분`}</span>
              <span className="font-normal text-slate-600">{commuteMode[trip.mode]}{trip.source === 'kakao' ? '' : ' · 추정'}</span>
            </dt>
            <dd className="mt-0.5 break-keep leading-snug tabular-nums text-slate-700">{commuteDetails(trip, commuteComparison[index])}</dd>
          </div>;
        })}
      </dl>}
      {showRadar && <LocationRadar grades={complex.grades} compact rankingAxes={locationComparison} />}
    </div>}
    <SchoolEnrollmentNote notice={complex.schoolEnrollment2027} reviewed={complex.reviewedSchoolAssignment} representative={complex.grades[5]} />
    <RepresentativeSchoolDetail grade={complex.grades[5]} notice={complex.schoolEnrollment2027} reviewed={complex.reviewedSchoolAssignment} />
  </li>;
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
  const [tierFeed, setTierFeed] = useState<TierFeed | null>(null);
  const [tierCheckedAt, setTierCheckedAt] = useState(0);
  const [network, setNetwork] = useState<AptTransitNetwork | null>(null);
  const [measured, setMeasured] = useState<Map<string, (AptCommute | null)[]> | undefined>();
  const [networkError, setNetworkError] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [rangeError, setRangeError] = useState(false);
  const tiers = tierFeed && feed?.revision === tierFeed.revision ? tierFeed.tiers : undefined;
  const matches = useMemo(() => query ? findAptMatches<Complex>(query, feed, network, measured, tiers) : [], [query, feed, network, measured, tiers]);
  const pageCount = Math.ceil(matches.length / pageSize);
  const firstRank = (page - 1) * pageSize + 1;
  const shown = matches.slice(firstRank - 1, page * pageSize);
  const coverageNotes: string[] = [];
  if (matches.length) {
    const {locationComparison,commuteComparison}=matches[0];
    const axes=locationComparison.filter(Boolean).length;
    const offices=commuteComparison.filter(Boolean).length;
    if (axes<locationComparison.length) coverageNotes.push(`육각형은 전체 후보의 공통 항목만 반영합니다 (${axes}/${locationComparison.length}개).`);
    if (offices<commuteComparison.length) coverageNotes.push(`통근은 모든 후보의 경로가 확보된 직장만 반영합니다 (${offices}/${commuteComparison.length}곳).`);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const maximum = budget === '' ? Infinity : Math.round(Number(budget) * 10000);
    const lower = Math.round(Number(minimum) * 10000);
    const invalid = (budget !== '' && (!Number.isSafeInteger(maximum) || maximum <= 0))
      || !Number.isSafeInteger(lower) || lower < 0 || lower > maximum;
    setRangeError(invalid);
    const selectedPlaces = workplaces.map(value => value.selected ?? aptWorkplaceHubForText(value.text));
    const unselected = workplaces.some((value, index) => value.text.trim() && !selectedPlaces[index]);
    setWorkplaceError(unselected);
    if (invalid || unselected) return;
    const selectedWorkplaces = selectedPlaces.flatMap((place, index) =>
      place ? [{ number: index + 1, place }] : [],
    );
    const kakaoOffices = kakaoOfficeSelection(selectedWorkplaces);
    setPage(1);
    const nextQuery = { minimum: lower, maximum, workplaces: selectedWorkplaces };
    setQuery(nextQuery);
    setMeasured(undefined);
    let sales = feed;
    let transit = network;
    let ranked = tierFeed;
    const needTiers = !tierFeed || Date.now() - tierCheckedAt >= 60_000 || tierFeed.revision !== feed?.revision;
    const needSales = !feed || Date.now() - checkedAt >= 60_000;
    const needNetwork = selectedWorkplaces.length > 0 && !network;
    if (!needSales && !needNetwork && !needTiers && !selectedWorkplaces.length) return;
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
    if (needTiers) requests.push(fetch('/api/apt/living-prices?view=recommendation', { signal: AbortSignal.timeout(20_000) })
      .then(async response => {
        if (!response.ok) throw Error('APT_TIER_UNAVAILABLE');
        const payload = await response.json() as TierFeed;
        if (typeof payload.revision !== 'string' || !payload.tiers || typeof payload.tiers !== 'object' || Array.isArray(payload.tiers)) throw Error('APT_TIER_INVALID');
        ranked = payload;
        setTierFeed(payload);
        setTierCheckedAt(Date.now());
      }).catch(() => { /* Rank only verified coverage if the living-price feed is unavailable. */ }));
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
    if (sales && kakaoOffices.coordinates.length) {
      const candidates = findAptMatches<Complex>(nextQuery, sales, transit, undefined, ranked && ranked.revision === sales.revision ? ranked.tiers : undefined)
        .filter(({ complex }) => Array.isArray(complex.coordinates)).slice(0, 8);
      if (candidates.length) {
        try {
          const origins = aptMeasuredOriginGroups(candidates.map(({ complex }) => ({
            coordinates: complex.coordinates!, routeEntrances: complex.routeEntrances,
          })));
          const response = await fetch('/api/apt/commute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ originGroups: origins.map(origin => origin.points),
              offices: kakaoOffices.coordinates }),
            signal: AbortSignal.timeout(10_000),
          });
          if (response.ok) {
            const { routes } = await response.json() as { routes: (AptCommute | null)[][] };
            const found = new Map<string, (AptCommute | null)[]>();
            candidates.forEach(({ complex }, index) => {

              const group = routes[index];
              if (!group?.some(Boolean)) return;
              const origin = origins[index];
              const withOrigin = origin.centerFallback
                ? group.map(route => route ? { ...route, centerFallback: true as const } : null) : group;
              found.set(complex.id, restoreAptOfficeOrder(withOrigin, kakaoOffices.indexes, selectedWorkplaces.length));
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
            {query.workplaces.length > 0 && networkError && !measured?.size && <p role="status" className="mt-1 text-sm text-amber-800">지하철 노선망을 불러오지 못해 확인된 항목으로 정렬했습니다. 다시 검색하면 재시도합니다.</p>}
            {!feed && <p role="alert" className="mt-2 text-sm text-red-700">Apt 검색 데이터를 불러오지 못했습니다. 잠시 후 다시 검색해 주세요.</p>}
            {coverageNotes.length > 0 && <p className="mt-1 text-xs text-slate-600">{coverageNotes.join(' ')}</p>}
            {matches.length ? <ol start={firstRank} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((match, index) => <Fragment key={match.complex.id}>
                <ApartmentSearchResultCard match={match} workplaces={query.workplaces} rank={firstRank + index} />
              </Fragment>)}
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
