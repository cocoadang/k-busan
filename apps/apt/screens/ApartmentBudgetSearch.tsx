import { formatAptExclusiveArea } from '../../../src/housing/aptExclusiveAreaDisplay';
import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { aptDisplayRoadAddress } from '../../../src/housing/aptRoadAddress';
import type { AptMapDisplay } from '../../../src/housing/aptMapDisplay';
import { locationGradeAxes } from '../../../src/components/ApartmentRadar';
import { maxAptLocationScore, readAptLocationScore, type AptLocationGrade } from '../../../src/housing/aptLocationScores';
import type { AptCatalogJointSchool2027 } from '../../../src/housing/aptCatalog2027SchoolNotice';
import type { AptSchoolEnrollmentNotice } from '../../../src/housing/aptSchoolEnrollmentNotice';
import type { AptReviewedSchoolAssignment } from '../../../src/housing/aptReviewedSchoolRoutes';
import { WorkplaceField, type WorkplaceInput } from './AptWorkplaceField';
import { appendAptMapSearchCandidates, aptMeasuredOriginGroups, findAptMatches, parseAptPurchaseCap, type AptSearchFeed, type AptMapSearchFeed, type AptMapSearchCandidate, type AptUnitType, type SearchQuery } from '../../../src/housing/aptSearchMatches';
import type { AptCommute, AptTransitNetwork } from '../../../src/housing/aptTransitRouting';
import { aptWorkplaceHubForText, kakaoOfficeSelection, restoreAptOfficeOrder } from '../../../src/housing/aptWorkplaceHubs';
import type { AptRecommendationTiers } from '../../../src/housing/aptWorkplaceRanking';
import apartmentDetails from '../../../src/housing/aptCardDetails.json';
import { aptOfficialComplexFacts } from '../../../src/housing/aptOfficialComplexFacts';
import { mixedTenureHouseholds, usesMixedTenureResidentialRegister } from '../../../src/housing/aptMixedTenure';
import { aptDisplayName } from '../../../src/housing/aptComplexNames';

import type { CentralEvidence } from '../../../src/housing/aptCentralCatalog';
type Grades = AptLocationGrade[];
export type Complex = AptMapDisplay & { central?: {evidence?:CentralEvidence;aliases?:string[];tenure:string;blocks:number;builder:string;type?:string;areas?:[string,number][]}; catalogTile?: boolean; unifiedGrades?: boolean; originalAddress?: string; catalogJointSchool2027?: AptCatalogJointSchool2027; schoolEnrollment2027?: AptSchoolEnrollmentNotice; reviewedSchoolAssignment?: AptReviewedSchoolAssignment; marketOnly?: boolean; id: string; name: string; dong: string; district: string; region: string; livingArea?: string; homes: number; address: string; roadAddress?: string; roadAddressSource?: string; roadAddressBasis?: 'verified-building'; approvalDate?: string | null; coordinates?: [number, number]; routeEntrances?: [number, number][]; unitTypes?: AptUnitType[]; details?: CardDetails; grades: Grades };
export type SearchFeed = AptSearchFeed<Complex> & { revision?: string; mapSearch?: AptMapSearchFeed<Complex> };
type TierFeed = { revision: string; centralTiers?: AptRecommendationTiers; tiers: AptRecommendationTiers };
const pageSize = 24;
const commuteMode = { rail: '지하철', walk: '도보', bus: '버스', mixed: '지하철·버스' };
const formatScore = (points: number) => points.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export const formatPrice = (price: number) => {
  const eok = Math.floor(price / 10000);
  const remainder = price % 10000;
  return [eok ? `${eok}억` : '', remainder ? `${remainder.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ') + ' 원';
};

type CardDetails = { floorAreaRatio?: number; coverageRatio?: number; parkingPerHome?: number; rentalShare?: number };
const detailsById: Record<string, CardDetails> = apartmentDetails;

export function aptCompletionYearLabel(approvalDate?: string | null) {
  const year = approvalDate?.match(/^(\d{4})(?:-|$)/)?.[1];
  return year ? `${year}년 준공` : null;
}

export function ApartmentFacts({ complex }: { complex: Complex }) {
  const official = aptOfficialComplexFacts(complex.id);
  const details = { ...detailsById[complex.id], ...complex.details, ...official };
  const mixed = mixedTenureHouseholds(complex.id);
  const rentalHint = mixed ? `${usesMixedTenureResidentialRegister(complex.id) ? '건축물대장 주거 세대 기준' : 'K-apt 합산 기준'}: 임대 ${mixed.rentalHomes.toLocaleString('ko-KR')}세대 / 전체 ${mixed.homes.toLocaleString('ko-KR')}세대`
    : '전체 공급 세대 중 공공·민간 임대주택으로 공급된 세대의 비율';
  const percent = (value?: number) => value == null ? '—' : value.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '%';
  const evidence = complex.central?.evidence;
  const ratioBasis = evidence?.ratioBasis ?? details.ratioBasis;
  const ratio = (value?: number) =>
    value != null && ratioBasis ? percent(value) + ' · ' + ratioBasis : percent(value);
  const facts = [
    ['용적률', ratio(details.floorAreaRatio)],
    ['건폐율', ratio(details.coverageRatio)],
    [evidence?.parkingDenominator ? '관리 호당 주차' : '세대당 주차', details?.parkingPerHome == null ? '—' : details.parkingPerHome.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '대'],
    ['임대 비율', percent(official.rentalShare ?? complex.details?.rentalShare) + (evidence?.rentalBasis ? ' · '+evidence.rentalBasis : '')],
  ];
  return <><dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-3">
    {facts.map(([name, value]) => <div key={name} className="min-w-0">
      <dt className="text-slate-600" title={name === '임대 비율' ? evidence?.note ?? rentalHint : undefined}>{name}</dt>
      <dd className="font-medium tabular-nums text-slate-900" aria-label={value === '—' ? '미확인' : undefined}>{value}</dd>
    </div>)}
  </dl>
    {evidence?.note && <p className="mt-1 text-xs leading-5 text-slate-600">{evidence.note}</p>}
    {evidence?.ratioReference?.map(({label,ratios,source})=>
      <p className="mt-1 text-xs leading-5 text-slate-600" key={label}>
        {label} · 용적률 {percent(ratios[0]??undefined)} · 건폐율 {percent(ratios[1]??undefined)}{' '}
        <a className="underline" href={source} target="_blank" rel="noreferrer">근거</a>
      </p>)}
  </>;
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
  // The scored geometry (or confirmed route) is the one representative distance.
  const distance = representative?.schoolDistanceMetres !== undefined || representative?.distanceBasis === 'walk'
    ? undefined : notice.displayDistance;
  return <div className="mt-1 space-y-0.5 text-xs text-slate-600">
    <p>
      배정 초등학교 ({years}학년도){!hasRepresentativeSchoolDetail(representative,notice) && ': ' + notice.school.name}
      {' · '}<a className="underline" href={notice.noticeUrl}>교육지원청 통학구역 안내</a>
      {notice.currentAssignmentSource && <> · <a className="underline" href={notice.currentAssignmentSource}>2026학년도 근거</a></>}
    </p>
    {distance && <p><a className="underline" href={distance.source}>
      {distance.basis === 'mapped-boundaries' ? '지도 경계 간 직선거리' : '대표점 간 직선거리(참고)'} {Math.round(distance.metres)}m
    </a> · 실제 통학로 아님</p>}
  </div>;
}


export function CatalogJointSchoolNote({ notice }: { notice?: AptCatalogJointSchool2027 }) {
  if (!notice) return null;
  const representative = notice.options.find(school => school.id === notice.representativeByDistanceId);
  return <div className="mt-1 space-y-0.5 text-xs text-slate-600">
    <p>공동통학구역 ({notice.academicYear}학년도) · <a className="underline" href={notice.noticeUrl}>교육지원청 통학구역 안내</a></p>
    {representative && <p>비교용 대표 학교: <a className="underline" href={representative.source}>{representative.name} {Math.round(representative.metres)}m</a> · 경계 간 직선거리</p>}
    <details>
      <summary className="cursor-pointer">공동 배정 학교 {notice.options.length}곳</summary>
      <p className="pt-0.5">{notice.options.map((school,index)=><Fragment key={school.id}>
        {index > 0 && ' · '}<a className="underline" href={school.source}>{school.name} {Math.round(school.metres)}m</a>
      </Fragment>)}</p>
      <p>실제 통학로와는 다릅니다.</p>
    </details>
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

function SchoolRouteReference({ route }: { route: NonNullable<AptLocationGrade['schoolRouteReview']> }) {
  const points = route.possibleCrossings;
  const osm = 'https://www.openstreetmap.org/';
  return <details className="mt-1 text-xs leading-relaxed text-slate-600">
    <summary className="cursor-pointer">통학로 참고 · {points ? '횡단 가능 지점 ' + points.length + '곳' : '횡단 여부 미확인'}</summary>
    <p><a className="underline" href={osm+'node/'+route.startNode}>단지 {route.fromPoint ? '기준점' : '경계'} 부근</a>에서{' '}
      <a className="underline" href={osm+'node/'+route.endNode}>{route.school} 경계 부근</a>까지 공개 보행망으로 추정했습니다.
      실제 출입구와 통학로에 따라 횡단 지점이 달라질 수 있어 점수에는 반영하지 않았습니다.</p>
    {points && <ul className="flex flex-wrap gap-x-3">
      {points.map(({node,road,lanes},index) => <li key={node}>
        <a className="underline" href={osm+'node/'+node}>지점 {index+1}</a>{' · '}
        <a className="underline" href={osm+'way/'+road}>{lanes ? lanes+'차로' : '차로 수 미확인'}</a>
      </li>)}
    </ul>}
    <p>{route.asOf} 기준 · <a className="underline" href={route.source}>© OpenStreetMap contributors</a></p>
  </details>;
}

export function RepresentativeSchoolDetail({ grade, notice, reviewed }: {
  grade?: AptLocationGrade; notice?: AptSchoolEnrollmentNotice; reviewed?: AptReviewedSchoolAssignment;
}) {
  if (!grade) return null;
  const route = grade.schoolRouteReview && <SchoolRouteReference route={grade.schoolRouteReview} />;
  if (!hasRepresentativeSchoolDetail(grade,notice,reviewed)) return route ?? null;
  const [school] = (grade.label ?? '').split(' · ');
  const savedDistance = grade.label?.match(/([\d,.]+)\s*m\b/)?.[1];
  const distance = grade.schoolDistanceMetres;
  const metres = savedDistance ?? (distance === undefined ? undefined : Number(distance.toFixed(2)).toLocaleString('ko-KR'));
  const label = school.replace(/\s+배정구역 기준$/, '');
  const basis = grade.distanceBasis === 'center' ? '학교 중심점 기준, 통학로와 별개'
    : grade.distanceBasis === 'boundary' || /직선거리/.test(grade.label ?? '')
    ? '지도 경계 기준, 통학로와 별개' : /추정/.test(grade.label ?? '') ? '보행망 추정' : undefined;
  const nearby = grade.schoolDistanceReference === 'nearby-school' && !label.includes('인근 학교 추정');
  const assignment = grade.schoolAssignment;
  const visible = <>{label}{nearby && ' (인근 학교 추정)'}{metres && ` · ${metres}m`}
    {grade.schoolDistanceReference === 'nearest-in-zone-options' && ' (통학구역 내 최단거리)'}</>;
  return <><p className="mt-1 text-xs text-slate-600" aria-label={basis ? `대표 초등학교: ${basis}` : '대표 초등학교'} title={basis}>
    {grade.source ? <a href={grade.source} className="underline-offset-2 hover:underline">{visible}</a> : visible}
    {assignment && !notice && <a href={assignment.source} className="mt-0.5 block underline underline-offset-2">
      {assignment.title} · {assignment.asOf} 기준
    </a>}
  </p>{route}</>;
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
  const brt = grades[1]?.label?.startsWith('BRT ·');
  const axisName = (index: number) => index === 1 && brt ? 'BRT 접근성'
    : index === 4 && grades[4]?.label?.endsWith('m 추정') ? '평지 추정' : locationGradeAxes[index][1];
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
              {index === 1 && brt ? 'BRT' : locationGradeAxes[index][0]}{compact ? ` ${axisValue(index)}` : ''}
            </text>
            {p && next && <line x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]} stroke="currentColor" strokeWidth="2" />}
            {p && <circle cx={p[0]} cy={p[1]} r="3" fill="currentColor" />}
          </g>;
        })}
      </svg>
      {compact && !rankingAxes && stationReview && <p className="max-w-40 text-center text-xs text-amber-800">역 경로 재확인 필요</p>}
      {!compact && <dl className="min-w-0 flex-1 space-y-1 text-xs">
        {scores.map((score, index) => {
          const review = index === 1 ? stationReview : undefined;
          return (
            <div key={locationGradeAxes[index][0]} className="flex items-baseline justify-between gap-x-2">
              <dt className="font-semibold">
                {axisName(index)}
              </dt>
              {review
                ? <dd className="min-w-0 text-right text-amber-800">경로 재확인 필요</dd>
                : <dd className="tabular-nums text-slate-700" aria-label={score === null ? '미확인' : undefined}>
                    {score === null ? '—' : score + '/' + maxAptLocationScore}
                  </dd>}
            </div>
          );
        })}
      </dl>}
  </div>;
}

export function LocationScoreEvidence({grades}:{grades:Grades}) {
  return <details className="mt-2 text-xs text-slate-600">
    <summary className="cursor-pointer font-semibold text-slate-700">점수 산정 근거</summary>
    <dl className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 leading-relaxed">
      {grades.map(({label,summary,source},index)=>{
        if (!label && !summary) return null;
        const axis=index===1 && label?.startsWith('BRT ·') ? 'BRT 접근성' : locationGradeAxes[index][1];
        return <div key={axis} className="grid grid-cols-[4rem_1fr] gap-1">
          <dt className="font-semibold text-slate-800">{axis} 기준</dt>
          <dd className="min-w-0 break-words">{label}
            {summary && <p>{summary}</p>}
            {source && /^https:\/\//.test(source) &&
              <a className="text-blue-800 underline" href={source} target="_blank" rel="noopener noreferrer" aria-label={axis+' 근거 자료'}>자료 보기</a>}
          </dd>
        </div>;
      })}
    </dl>
  </details>;
}

function SearchResultPrice({ area, price }: {area: number; price: number}) {
  return <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
    <strong className="whitespace-nowrap text-base">{formatPrice(price)}</strong>
    <span className="text-xs text-slate-600">전용 {formatAptExclusiveArea(area)}㎡</span>
  </div>;
}

type AptSearchMatch = ReturnType<typeof findAptMatches<Complex>>[number];

export function ApartmentSearchResultCard({ match, workplaces, rank }: {
  match: AptSearchMatch; workplaces: SearchQuery['workplaces']; rank: number;
}) {
  const { complex, listing: [, area, price], commutes, points, priceUsesResultMaximum, priority, tier, locationComparison } = match;
  const name = aptDisplayName(complex);
  const completion = aptCompletionYearLabel(complex.approvalDate);
  const showScore = points.verifiedWeight > 0;
  const showMaximum = points.verifiedWeight < 100;
  const top = showScore && rank <= 3;
  const showRoutes = commutes.some(Boolean);
  const showRadar = locationComparison.some(Boolean);
  const components = [
    [complex.central ? '시내 급지' : '급지', points.tier, tier ? tier.name + (tier.nearbyMetres == null ? '' : ' 인근 기준 · 중심까지 '+tier.nearbyMetres+'m') + ' · ' + tier.rank.toFixed(1) + '급지 · 59㎡ 환산가격으로 배점' : '확인된 생활권 급지 없음'],
    ['가격', points.price, priceUsesResultMaximum ? '단지 매매가 ÷ 검색 결과의 최고 매매가 × 30점' : '단지 매매가 ÷ 입력한 최대 매매가 × 30점'],
    ...(workplaces.length ? [['통근', points.commute, '모든 후보에 실측 또는 자료 기반 추정 경로가 있는 직장만 반영합니다.'] as const] : []),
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
          {complex.central && <>{complex.region.slice(0,2)} {complex.dong} · </>}
          {complex.homes.toLocaleString('ko-KR')}세대{completion && ' · ' + completion}
        </p>
      </div>
      {showScore && <div role="group" className="whitespace-nowrap text-right leading-none text-blue-900" aria-label={showMaximum ? `확인 점수 ${formatScore(priority)}점, 확인 항목 배점 ${formatScore(points.verifiedWeight)}점` : `종합 ${formatScore(priority)}점`}>
        <strong className="text-lg tabular-nums">{formatScore(priority)}</strong><span className="ml-0.5 text-xs">{showMaximum ? `/${formatScore(points.verifiedWeight)}점` : '점'}</span>
      </div>}
    </div>
    <SearchResultPrice area={area} price={price} />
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
          const estimated = trip.source !== 'kakao' || trip.centerFallback;
          return <div key={number} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <dt title={place.address || place.label} className="whitespace-nowrap font-semibold text-slate-800">
              {place.hub ? place.label : `회사 ${number}`}
            </dt>
            <dd className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="whitespace-nowrap font-semibold tabular-nums text-blue-800">{`약 ${Math.round(trip.minutes)}분`}</span>
              {trip.estimate?.method === 'central-transit-v1' && trip.mode !== 'walk'
                ? <span className="text-slate-600">{trip.mode==='mixed' ? 'BRT·지하철' : trip.mode==='bus' ? 'BRT' : '대전 1호선'} · 추정</span>
                : !(trip.mode === 'rail' && estimated) &&
                <span className="text-slate-600">{commuteMode[trip.mode]}{estimated ? ' · 추정' : ''}</span>}
            </dd>
          </div>;
        })}
      </dl>}
      {showRadar && <LocationRadar grades={complex.grades} compact rankingAxes={locationComparison} />}
    </div>}
  </li>;
}

const mapCandidateSections = [
  ['insufficient-metrics','가격·면적 조건 충족 · 입지 자료 부족'],
  ['outside-budget','전용 40~60㎡ 확인 거래가 예산 밖'],
  ['no-comparable-area','전용 40~60㎡ 확인 거래 없음'],
  ['no-sale','확인된 매매 거래 없음'],
  ['identity-hold','단지 범위 대조 필요'],
  ['rental','임대 전용'],
] as const;

const mapSearchAxisLabels=['브랜드','역세권','세대수','연식','지형','초등학교'];

export function MapSearchCandidates({rows,directory}:{rows:AptMapSearchCandidate<Complex>[];directory:Complex[]}) {
  const [lookup,setLookup]=useState('');
  const [limits,setLimits]=useState<Record<string,number>>({});
  const limit = (section:string) => limits[section] ?? pageSize;
  const more = (section:string,total:number) => total > limit(section) &&
    <button type="button" className="mt-2 rounded border px-3 py-2 text-sm font-medium text-blue-800"
      onClick={()=>setLimits(current=>({...current,[section]:(current[section] ?? pageSize)+pageSize}))}>
      더 보기 ({limit(section)} / {total})</button>;
  if(!directory.length)return null;
  const normalize=(value:string)=>value.toLowerCase().replace(/\s+/g,'');
  const term=normalize(lookup);
  const found=term ? directory.filter(complex=>{
    const labels=[complex.name,complex.address,complex.originalAddress ?? '',complex.roadAddress ?? '',complex.id];
    if (complex.central) {
      labels.push(...complex.central.aliases ?? [],complex.dong,complex.district,complex.region);
      const words=lookup.trim().toLowerCase().split(/\s+/);
      if (words.length>1 && words.every(word=>labels.some(label=>normalize(label).includes(word)))) return true;
      const city=complex.region.slice(0,2);
      if (term.startsWith(city) && labels.some(label=>normalize(label).includes(term.slice(2))))return true;
    }
    return labels.some(value=>normalize(value).includes(term));
  }) : [];
  return <details className="mt-4 rounded-lg border border-slate-200 p-3">
    <summary className="cursor-pointer text-sm font-semibold text-slate-900">전체 단지 · 지도 보기 <span className="text-xs font-normal text-slate-600">{directory.length.toLocaleString('ko-KR')}곳</span></summary>
    <label className="mt-3 grid gap-1 text-xs font-semibold">단지명 또는 주소
      <input className="min-w-0 rounded-lg border border-slate-300 p-2.5 text-base" value={lookup} onChange={event=>{setLookup(event.target.value); setLimits({});}} />
    </label>
    {term ? (found.length ? <><ul className="mt-2 grid gap-1 sm:grid-cols-2">
      {found.slice(0,limit('lookup')).map(complex=><li key={complex.id} className="min-w-0 border-t border-slate-100 px-1 py-2 text-xs">
        <a href={'/?view=map&complex='+encodeURIComponent(complex.id)} className="break-keep font-semibold text-blue-800 underline-offset-2 hover:underline">{complex.name} 지도 보기</a>
        <p className="break-words text-slate-600">{aptDisplayRoadAddress(complex)}</p>
      </li>)}
    </ul>{more('lookup',found.length)}</> : <p className="mt-2 text-xs text-slate-600">이름이나 주소와 일치하는 단지가 없습니다.</p>) :
    <div className="mt-3 space-y-2">{mapCandidateSections.map(([reason,title])=>{
      const items=rows.filter(row=>row.reason===reason).sort((a,b)=>a.complex.name.localeCompare(b.complex.name,'ko'));
      if(!items.length)return null;
      return <details key={reason} className="rounded-lg border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">{title} {items.length}곳</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {items.slice(0,limit(reason)).map(({complex,listing,missingAxes,identityHold})=><li key={complex.id} className="min-w-0 border-t border-slate-100 px-1 py-2 text-xs">
            <a href={'/?view=map&complex='+encodeURIComponent(complex.id)} className="break-keep font-semibold text-blue-800 underline-offset-2 hover:underline">
              {complex.name} <span className="font-normal">지도 보기</span>
            </a>
            <p className="break-words text-slate-600">{aptDisplayRoadAddress(complex)}</p>
            {missingAxes&&<p className="mt-0.5 text-slate-600">비교 자료 부족: {missingAxes.map(axis=>mapSearchAxisLabels[axis]).join(' · ')}</p>}
            {identityHold&&<p className="mt-0.5 text-slate-600"><a href={identityHold.source} className="underline">서울시 자료</a>와 지도 목록의 세대수 범위가 달라 가격 비교에서 제외했습니다.</p>}
            {listing&&<SearchResultPrice area={listing[1]} price={listing[2]} />}
          </li>)}
        </ul>
        {more(reason,items.length)}
      </details>;
    })}</div>}
  </details>;
}

export default function ApartmentBudgetSearch() {
  const [budget, setBudget] = useState('');
  const [workplaces, setWorkplaces] = useState<WorkplaceInput[]>([{ text: '' }]);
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
  const [priceError, setPriceError] = useState(false);
  const tiers = tierFeed && feed?.revision === tierFeed.revision ? tierFeed.tiers : undefined;
  const candidateCoverage = useMemo(() => query ? appendAptMapSearchCandidates<Complex>(query,feed,feed?.mapSearch) : null, [query,feed]);
  const matches = useMemo(() => query ? findAptMatches<Complex>(query, candidateCoverage?.feed??null, network, measured, tiers) : [], [query, candidateCoverage, network, measured, tiers]);
  const pageCount = Math.ceil(matches.length / pageSize);
  const firstRank = (page - 1) * pageSize + 1;
  const shown = matches.slice(firstRank - 1, page * pageSize);
  const groupKeys = [...new Set(matches.map(match => match.coverageMask))];
  const shownGroups = groupKeys.flatMap(key => {
    const start = shown.findIndex(match => match.coverageMask === key);
    if (start < 0) return [];
    const first = matches.findIndex(match => match.coverageMask === key);
    return [{ key, rank: firstRank + start - first, rows: shown.filter(match => match.coverageMask === key) }];
  });

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const maximum = parseAptPurchaseCap(budget);
    setPriceError(maximum === null);
    const selectedPlaces = workplaces.map(value => value.selected ?? aptWorkplaceHubForText(value.text));
    const unselected = workplaces.some((value, index) => value.text.trim() && !selectedPlaces[index]);
    setWorkplaceError(unselected);
    if (maximum === null || unselected) return;
    const selectedWorkplaces = selectedPlaces.flatMap((place, index) =>
      place ? [{ number: index + 1, place }] : [],
    );
    const kakaoOffices = kakaoOfficeSelection(selectedWorkplaces);
    setPage(1);
    const nextQuery = { minimum: 0, maximum, workplaces: selectedWorkplaces };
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
        if (payload.centralTiers) payload.tiers = {...payload.tiers, ...payload.centralTiers};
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
      const candidates = findAptMatches<Complex>(nextQuery, appendAptMapSearchCandidates<Complex>(nextQuery,sales,sales.mapSearch).feed, transit, undefined, ranked && ranked.revision === sales.revision ? ranked.tiers : undefined)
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
      <form onSubmit={search} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:items-start sm:p-5">
        <label className="grid min-w-0 gap-1 text-sm font-semibold sm:col-span-full sm:max-w-md">최대 매매가 (억 원)
          <input className="min-w-0 rounded-lg border border-slate-300 p-2.5 text-base" inputMode="decimal"
            placeholder="비워 두면 상한 없음" value={budget} aria-invalid={priceError} onChange={event => { setBudget(event.target.value); setPriceError(false); }} />
        </label>
        {priceError && <p role="alert" className="text-sm text-red-700 sm:col-span-full">최대 매매가는 0보다 큰 금액으로, 소수점 넷째 자리까지 입력해 주세요.</p>}
        {workplaces.map((value, index) => <div key={index} className="min-w-0 self-start"><WorkplaceField number={index + 1} value={value} autoFocus={index === 1} onChange={next => {
          setWorkplaces(values => values.map((current, i) => i === index ? next : current));
          setWorkplaceError(false);
        }} /></div>)}
        {workplaces.length === 1 && <button type="button"
          className="col-span-full inline-flex min-h-10 w-fit items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          onClick={() => setWorkplaces(values => values.length === 1 ? [...values, { text: '' }] : values)}>
          <Plus aria-hidden="true" className="size-4" /> 회사 위치 추가
        </button>}
        {workplaceError && <p role="alert" className="text-sm text-red-700 sm:col-span-full">입력한 회사의 위치를 찾아 선택해 주세요.</p>}
        <button type="submit" disabled={loading} className="col-span-full min-h-11 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:justify-self-start">아파트 찾기</button>
      </form>
      {query && <div aria-live="polite">
        {loading ? <p role="status">저장된 단지와 실거래를 불러오고 있습니다.</p> : (
          <section aria-label="아파트 목록" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            {candidateCoverage?.feed && feed?.mapSearch && <MapSearchCandidates rows={candidateCoverage.unranked}
              directory={[...candidateCoverage.feed.directory,...candidateCoverage.unranked.map(row=>row.complex)]} />}
            {salesError && feed && <p role="status" className="mt-1 text-sm text-amber-800">실거래 갱신에 실패해 직전에 불러온 자료를 표시합니다.</p>}
            {query.workplaces.length > 0 && networkError && !measured?.size && <p role="status" className="mt-1 text-sm text-amber-800">지하철 노선망을 불러오지 못해 확인된 항목으로 정렬했습니다. 다시 검색하면 재시도합니다.</p>}
            {!feed && <p role="alert" className="mt-2 text-sm text-red-700">내집 찾기 데이터를 불러오지 못했습니다. 잠시 후 다시 검색해 주세요.</p>}
            {matches.length ? shownGroups.map(group => <section key={group.key || 'all'} className="first:mt-0 [&:not(:first-child)]:mt-4">
              {groupKeys.length > 1 && group.rows[0].points.verifiedWeight !== 100 && <h3 className="mb-2 text-sm font-semibold text-slate-900">
                {`${group.rows[0].points.commute === null ? '통근 제외' : '통근 포함'} 순위 (확인 배점 ${formatScore(group.rows[0].points.verifiedWeight)}점)`}
                {group.rows[0].points.tier === null ? ' · 급지 자료 없음' : ''}
              </h3>}
              <ol start={group.rank} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.rows.map((match, index) => <Fragment key={match.complex.id}>
                  <ApartmentSearchResultCard match={match} workplaces={query.workplaces} rank={group.rank + index} />
                </Fragment>)}
              </ol>
            </section>) : feed && <p className="mt-4 text-sm text-slate-700">현재 조건에서 비교 가능한 추천 단지가 없습니다.</p>}
            {matches.length > 0 && <p className="mt-3 text-xs text-slate-500"><a className="hover:underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>}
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
