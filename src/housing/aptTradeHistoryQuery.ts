import { kstContractMonth, tradeHistoryComplexes, tradeHistoryFirstMonth, tradeHistoryMaxMonths } from './apartmentTradeHistory';

const maxPage = 100;
type Query = { complex: string; district: string; family: string; start: string; end: string; page: number };
const obj = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const monthPattern = /^\d{4}(0[1-9]|1[0-2])$/;
const monthNumber = (x: string) => Number(x.slice(0, 4)) * 12 + Number(x.slice(4));
export function parseTradeHistoryQuery(query: unknown, currentMonth = kstContractMonth()): Query | null {
  if (!obj(query) || Object.keys(query).some(k => !['complex', 'family', 'start', 'end', 'page'].includes(k))) return null;
  const { complex, family, start, end, page = '1' } = query;
  if (![complex, family, start, end, page].every(x => typeof x === 'string')) return null;
  const scope = tradeHistoryComplexes.find(c => c.id === complex);
  if (!scope || typeof family !== 'string' || !scope.families.some(f => f.id === family) ||
      typeof start !== 'string' || typeof end !== 'string' || !monthPattern.test(start) || !monthPattern.test(end) ||
      start < tradeHistoryFirstMonth || end > currentMonth || monthNumber(end) - monthNumber(start) >= tradeHistoryMaxMonths ||
      start > end || typeof page !== 'string' || !/^[1-9]\d{0,2}$/.test(page) || Number(page) > maxPage) return null;
  return { complex: scope.id, district: scope.district, family, start, end, page: Number(page) };
}

