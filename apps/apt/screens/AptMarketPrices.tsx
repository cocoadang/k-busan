import { aptExclusiveAreaOptions, formatAptExclusiveArea } from '../../../src/housing/aptExclusiveAreaDisplay';
import { useEffect, useState } from 'react';
import { formatPrice } from './ApartmentBudgetSearch';
import { excludeUnusuallyLowSales, type Sale } from '../../../src/housing/aptBudgetSales';

import type { AptMarketRight, AptNoticeSupply } from '../../../src/housing/aptOfficialTierMarket';

type Ask = { area: number; price: number; checkedOn: string; registeredOn: string; url: string };
type MarketReference = { label: string; source: string; asOf?: string; examples: [string,number,number,number,string][] };
type History = { centralStatus?: 'rental'|'no-brokered-sale'; reference?: MarketReference; rows: Sale[]; completeMonths: string[]; asks: Ask[]; historySource: string | null; officialThrough: string | null; officialSince?: string; historyNote?: string; noticeSupply?: AptNoticeSupply; rightsRows?: AptMarketRight[]; rightsOfficialThrough?: string; layoutSource?: string; layoutLabel?: string; recruitmentNotice?: string; hideMarketCoverage?: boolean };

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}

function PriceChart({ rows, asks }: { rows: Sale[]; asks: Ask[] }) {
  if (!rows.length) return null;
  const time = (date: string) => Date.parse(date);
  const askPrice = asks.length ? median(asks.map(row => row.price)) : null;
  const allPrices = [...rows.map(row => row[2]), ...asks.map(row => row.price)];
  const min = Math.min(...allPrices) * 0.95;
  const max = Math.max(...allPrices) * 1.05;
  const first = Math.min(...rows.map(row => time(row[0])));
  const last = Math.max(first + 86400000, ...rows.map(row => time(row[0])), ...asks.map(row => time(row.checkedOn)));
  const x = (date: string) => 38 + 270 * (time(date) - first) / (last - first);
  const y = (price: number) => 117 - 98 * (price - min) / (max - min);
  const months = new Map<string, Sale[]>();
  for (const row of [...rows].reverse()) {
    const month = row[0].slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  const line = [...months.values()].map(month => [x(month[Math.floor(month.length / 2)][0]), y(median(month.map(row => row[2])))].join(',')).join(' ');

  return <figure className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-2 pt-1">
    <svg viewBox="0 0 320 145" className="w-full" role="img" aria-label="실거래 개별 가격, 월별 중앙값과 확인 호가 비교">
      {[min, (min + max) / 2, max].map(price => <g key={price}>
        <line x1="38" x2="308" y1={y(price)} y2={y(price)} stroke="#cbd5e1" />
        <text x="35" y={y(price) + 3} textAnchor="end" fontSize="9" fill="#475569">{(price / 10000).toFixed(1)}억</text>
      </g>)}
      {askPrice !== null && <line x1="38" x2="308" y1={y(askPrice)} y2={y(askPrice)} stroke="#c2410c" strokeWidth="1.5" strokeDasharray="5 4" />}
      {rows.map(([date, area, price, floor], index) => <circle key={index} cx={x(date)} cy={y(price)} r="2.6" fill="#2563eb" opacity="0.5">
        <title>{date} · {formatAptExclusiveArea(area)}㎡ · {floor}층 · {formatPrice(price)}</title>
      </circle>)}
      <polyline points={line} fill="none" stroke="#1d4ed8" strokeWidth="1.8" />
      <text x="38" y="135" fontSize="10" fill="#475569">{new Date(first).toISOString().slice(0, 7)}</text>
      <text x="308" y="135" textAnchor="end" fontSize="10" fill="#475569">{new Date(last).toISOString().slice(0, 7)}</text>
    </svg>
    {askPrice !== null && <figcaption className="px-2 pb-2 text-xs text-orange-800">┄ 확인 호가 중앙값</figcaption>}
  </figure>;
}

type MarketProps = { id: string; preferredArea?: number | null; marketOnly?: boolean };

export default function AptMarketPrices(props: MarketProps) {
  // Changing the selected complex must not preserve the last price, source,
  // chosen floor plan or period while its new history is loading.
  return <MarketHistory key={props.id} {...props} />;
}

function MarketHistory({ id, preferredArea, marketOnly }: MarketProps & {key?: string}) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState(12);
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [expandedRights, setExpandedRights] = useState(false);
  useEffect(() => {
    setExpandedRights(false);
    const request = new AbortController();
    fetch('/api/apt/market-history?complex=' + encodeURIComponent(id), { signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]) })
      .then(response => { if (!response.ok) throw Error('MARKET_HISTORY'); return response.json(); })
      .then(value => { if (!request.signal.aborted) setHistory(value); })
      .catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [id]);

  const now = new Date(Date.now() + 9 * 3600000);
  const archiveEnd=marketOnly && history?.officialThrough ? new Date(history.officialThrough+'T00:00:00Z') : now;
  const start = new Date(Date.UTC(archiveEnd.getUTCFullYear(), archiveEnd.getUTCMonth() - period + 1, 1)).toISOString().slice(0, 10);
  const since = history?.officialSince && new Date(history.officialSince+'T00:00:00Z');
  const months = since ? (archiveEnd.getUTCFullYear() - since.getUTCFullYear()) * 12 +
    archiveEnd.getUTCMonth() - since.getUTCMonth() + 1 : 0;
  const periods = marketOnly ? [12,24,36].filter(value => value === 12 || months > value-12) : [12,36];
  const sourceLabel = history?.historySource?.startsWith('https://land.seoul.go.kr/') ? '서울시' : '국토부';
  const rows = excludeUnusuallyLowSales(id, history?.rows ?? []).sort((a, b) => b[0].localeCompare(a[0]));
  const asks = [...(history?.asks ?? [])].sort((a, b) => a.price - b.price);
  const areas = [...new Set([...rows.map(row => row[1]), ...asks.map(row => row.area)])].sort((a,b) => a-b);
  const area = selected ?? (preferredArea != null && areas.includes(preferredArea) ? preferredArea : rows[0]?.[1] ?? asks[0]?.area);
  const filtered = rows.filter(row => row[1] === area && row[0] >= start);
  const cutoff = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
  const matchingAsks = asks.filter(row => row.area === area);
  const listings = matchingAsks.filter(row => row.checkedOn >= cutoff);
  const olderAsks = matchingAsks.filter(row => row.checkedOn < cutoff);
  const actual = filtered.length ? median(filtered.slice(0, 3).map(row => row[2])) : null;
  const gap = actual && listings.length ? 100 * (median(listings.map(row => row.price)) / actual - 1) : null;

  if (history?.centralStatus && !history.rows.length) {
    const ref=history.reference;
    const months=history.completeMonths.length;
    return <section aria-label="매매 자료 확인 결과" className="mt-4 border-t border-slate-200 pt-3">
      <h4 className="text-sm font-semibold">{months ? '아파트 중개 매매 · '+months+'개월 조회' : '아파트 중개 매매'}</h4>
      <p className="mt-1 text-xs text-slate-600">{history.historyNote}</p>
      {ref && <div className="mt-3 rounded-lg bg-slate-50 p-3">
        <strong className="text-sm text-slate-800">{ref.label} 참고</strong>
        <ul className="mt-1 divide-y divide-slate-200 text-xs tabular-nums">
          {ref.examples.map(([date,area,price,floor,kind],i)=><li key={i} className="flex flex-wrap items-center justify-between gap-1 py-1.5">
            <span><time dateTime={date}>{date}</time> · {formatAptExclusiveArea(area)}㎡ · {floor}층 · {kind}</span>
            <strong>{formatPrice(price)}</strong>
          </li>)}
        </ul>
        <p className="mt-1 text-xs leading-5 text-slate-600">
          {ref.asOf ? ref.asOf+' 확인 사례' : '최근 최대 3건'} · 시세·급지·추천 계산에서 제외합니다.{' '}
          <a className="underline" href={ref.source} target="_blank" rel="noreferrer">자료 출처</a>
        </p>
      </div>}
    </section>;
  }

  if (history?.noticeSupply && !history.rows.length) return <section aria-label="최초 분양가" className="mt-4 border-t border-slate-200 pt-3">
    <h3 className="text-sm font-bold">최초 분양가</h3>
    <p className="mt-1 text-xs text-slate-600">실거래 미확인 · 현재 시세와 별도</p>
    <ul className="mt-2 divide-y divide-slate-100 text-xs tabular-nums">
      {history.noticeSupply.bands.map(([area,min,max])=><li key={area} className="flex justify-between gap-2 py-1.5">
        <span>{formatAptExclusiveArea(area)}㎡형</span><strong>{formatPrice(min)} ~ {formatPrice(max)}</strong>
      </li>)}
    </ul>
    <a className="mt-2 inline-block text-xs text-blue-800 underline" href={history.noticeSupply.notice} target="_blank" rel="noreferrer">공식 모집공고</a>
  </section>;

  const rightsPanel = history?.rightsRows?.length ? <section aria-label="분양권·입주권 실거래" className="mt-4 border-t border-slate-200 pt-3">
    <h3 className="text-sm font-bold">분양권·입주권 실거래</h3>
    <p className="mt-1 text-xs text-slate-600">국토부 신고 자료 · {history.rightsOfficialThrough ?? history.officialThrough}까지</p>
    {!history.rows.length && history.historyNote && <p className="mt-1 text-xs text-slate-600">{history.historyNote}</p>}
    <ul className="mt-2 divide-y divide-slate-100 text-xs">
      {history.rightsRows.slice(0, expandedRights ? history.rightsRows.length : 8).map(([date,area,price,floor,kind])=>
        <li key={[date,area,price,floor,kind].join('|')} className="flex flex-wrap justify-between gap-x-2 py-1.5 tabular-nums">
          <span><time dateTime={date}>{date}</time> · {kind} · {formatAptExclusiveArea(area)}㎡ · {floor}층</span><strong>{formatPrice(price)}</strong>
        </li>)}
    </ul>
    {history.rightsRows.length > 8 && <button type="button" onClick={()=>setExpandedRights(value=>!value)} className="mt-2 text-xs font-semibold text-blue-800">{expandedRights ? '접기' : '거래 ' + history.rightsRows.length + '건 모두 보기'}</button>}
    {history.recruitmentNotice && <a className="mt-2 block text-xs text-blue-800 underline" href={history.recruitmentNotice} target="_blank" rel="noreferrer">입주자모집공고</a>}
    {history.layoutSource && <a className="mt-2 block text-xs text-blue-800 underline" href={history.layoutSource} target="_blank" rel="noreferrer">{history.layoutLabel ?? '공식 단지배치도'}</a>}
  </section> : null;
  if (rightsPanel && history && !history.rows.length) return rightsPanel;
  if (history && !history.rows.length && !history.asks.length && !history.historySource && history.historyNote) {
    return <p className="mt-3 border-t pt-2 text-sm text-slate-600">{history.historyNote}</p>;
  }

  return <section aria-label="평형별 매매 시세" className="mt-4 border-t border-slate-200 pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold">평형별 매매 시세</h3>
      {areas.length > 0 && <label className="flex items-center gap-2 text-xs">전용면적
        <select value={area} onChange={event => { setSelected(Number(event.target.value)); setExpanded(false); }} className="rounded-md border border-slate-300 bg-white px-2 py-1.5">
          {aptExclusiveAreaOptions(areas).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
    </div>
    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
      <div className="rounded-lg bg-blue-50 p-2"><dt>{actual === null ? '해당 면적 실거래' : `최근 실거래 ${Math.min(3, filtered.length)}건 중앙값`}</dt><dd className="mt-1 font-bold text-blue-900">{actual === null ? (error ? '실거래 조회 실패' : history ? '기간 내 거래 없음' : '실거래 확인 중') : formatPrice(Math.round(actual))}</dd></div>
      <div className="rounded-lg bg-orange-50 p-2"><dt>확인 호가 {listings.length ? listings.length + '건' : ''}</dt><dd className="mt-1 font-bold text-orange-900">{listings.length ? [...new Set([listings[0].price, listings[listings.length - 1].price])].map(formatPrice).join(' ~ ') : !history ? (error ? '호가 조회 실패' : '호가 확인 중') : olderAsks.length ? '최근 14일 확인 호가 없음' : asks.length ? '이 면적의 확인 매물 없음' : '확인된 매물 자료 없음'}</dd>
        {gap !== null && <dd className="mt-1">실거래 중앙값 대비 {gap > 0 ? '+' : ''}{gap.toFixed(1)}%</dd>}
      </div>
    </dl>
    {listings.length > 0 && <ul className="mt-2 divide-y divide-slate-100 text-xs">
      {listings.map(row => <li key={row.url} className="flex flex-wrap justify-between gap-x-2 py-1">
        <a className="font-semibold text-orange-800 hover:underline" href={row.url} target="_blank" rel="noreferrer">{formatPrice(row.price)} · 매물 원문</a>
        <span className="text-slate-600">{row.checkedOn} 확인 · {row.registeredOn.slice(5)} 등록</span>
      </li>)}
    </ul>}
    {olderAsks.length > 0 && <details className="mt-2 text-xs text-slate-600">
      <summary className="cursor-pointer">이전 확인 호가 {olderAsks.length}건</summary>
      <ul className="mt-1 space-y-1">{olderAsks.map(row => <li key={row.url}>
        <a className="underline" href={row.url} target="_blank" rel="noreferrer">{formatPrice(row.price)} · {row.checkedOn} 확인</a>
      </li>)}</ul>
    </details>}
    <div className="mt-3 flex items-center justify-between gap-2">
      <h4 className="text-sm font-semibold">실거래 이력</h4>
      <div className="flex gap-1" aria-label="실거래 기간">
        {periods.map(value => <button type="button" key={value} aria-pressed={period === value} onClick={() => { setPeriod(value); setExpanded(false); }}
          className="rounded border border-slate-200 px-2 py-1 text-xs aria-pressed:bg-blue-50 aria-pressed:text-blue-800">{value/12}년</button>)}
      </div>
    </div>
    {history?.officialSince && history.officialThrough && !history.hideMarketCoverage && <p className="mt-2 text-xs text-slate-600">
      {sourceLabel} 일반 매매 · {marketOnly && history.officialSince < start ? start : history.officialSince}
      {history.officialSince !== history.officialThrough && <>~{history.officialThrough}</>}
    </p>}
    {error && <p role="status" className="mt-2 text-xs text-amber-800">실거래 이력을 불러오지 못했습니다.</p>}
    {!error && !history && <p role="status" className="mt-2 text-xs text-slate-600">실거래 이력을 불러오는 중입니다.</p>}
    {history?.historyNote && <p className="mt-1 text-xs text-slate-600">{history.historyNote}</p>}
    {history && !history.officialThrough && history.completeMonths.filter(month => month >= start.slice(0, 7).replace('-', '')).length < period &&
      <p className="mt-2 text-xs text-slate-600">확보한 신고 거래만 표시합니다.</p>}
    <PriceChart rows={filtered} asks={listings} />
    {filtered.length > 0 ? <ul className="mt-2 divide-y divide-slate-100 text-sm">
      {filtered.slice(0, expanded ? filtered.length : 8).map(([date,,price,floor], index) => <li className="flex flex-wrap justify-between gap-x-2 py-1.5 tabular-nums" key={index}>
        <span><time dateTime={date}>{date}</time> · {floor}층</span><strong>{formatPrice(price)}</strong>
      </li>)}
    </ul> : history && <p className="mt-2 text-sm text-slate-600">선택한 기간에 저장된 거래가 없습니다.</p>}
    {filtered.length > 8 && <button type="button" onClick={() => setExpanded(!expanded)} className="mt-2 text-xs font-semibold text-blue-800">{expanded ? '접기' : '거래 ' + filtered.length + '건 모두 보기'}</button>}
    {history?.historySource && !history.officialThrough && <p className="mt-2 text-xs text-slate-600"><a href={history.historySource} target="_blank" rel="noreferrer" className="underline">추가 거래 확인 출처</a></p>}
    {rightsPanel}
  </section>;
}
