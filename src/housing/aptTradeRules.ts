import type { Sale } from './aptBudgetSales';

export function molitSale(row: Record<string,string>, month: string): Sale {
  const date = String(row.dealYear) + '-' + String(row.dealMonth).padStart(2, '0') + '-' + String(row.dealDay).padStart(2, '0');
  const area = Number(row.excluUseAr), price = Number(String(row.dealAmount).replace(/,/g, ''));
  const floor = String(row.floor ?? '').trim();
  if (!/^20\d\d-\d\d-\d\d$/.test(date) || date.slice(0, 7).replace('-', '') !== month ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      !Number.isFinite(area) || area <= 0 || !Number.isSafeInteger(price) || price <= 0 ||
      !/^-?\d+$/.test(floor) || !Number.isSafeInteger(Number(floor))) throw Error('MOLIT_INVALID_TRADE');
  return [date, area, price, Number(floor)];
}

// Check the transaction's current snapshot, not the result of an earlier read.
// Older metropolitan batches predate the raw counter. A full cancellation
// has nonzero raw input and is therefore still eligible to replace a month.
export function guardAptMonth(old: {exists: boolean; get(key: string): any}, fetched: number) {
  if (fetched || !old.exists) return;
  const populated = ['salesJson', 'cancelledJson', 'directJson', 'referenceDirectJson'].some(field =>
    Object.values(JSON.parse(old.get(field) ?? '{}')).some(rows => Array.isArray(rows) && rows.length > 0));
  if (populated || old.get('audit')?.fetched > 0 || old.get('rawCount') > 0 || old.get('unresolved')?.length)
    throw Error('MOLIT_EMPTY_REPLACEMENT');
}

// Re-fetch at most once outside the transaction, never reusing an empty probe.
export async function retryEmptyAptMonth<T>(attempt: (retry: boolean) => Promise<T>) {
  try { return await attempt(false); }
  catch (error) {
    if (!(error instanceof Error) || error.message !== 'MOLIT_EMPTY_REPLACEMENT') throw error;
    return attempt(true);
  }
}

export function brokeredAptRows(rows: Sale[], direct?: string[]) {
  if (!direct?.length) return rows;
  const excluded = new Set(direct);
  return rows.filter(row => !excluded.has(row.join('|')));
}

// In a metropolitan report sales contains each active contract and direct
// contains one key per private sale. A brokered twin can have the same tuple.
export function directOnlyKeys(sales: Sale[], direct: string[]) {
  if (!direct.length) return [];
  const remaining = new Map<string, number>();
  for (const key of direct) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  for (const sale of sales) {
    const key = sale.join('|');
    if (remaining.has(key)) remaining.set(key, remaining.get(key)! - 1);
  }
  return [...remaining].filter(([, count]) => count >= 0).map(([key]) => key);
}

// Calendar months in Korea are independent of the time of the last sale.
export function aptMarketWindow(period: number, now = Date.now()) {
  const today = new Date(now + 9 * 3_600_000);
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - period + 1, 1));
  return { start: since.toISOString().slice(0, 10), through: today.toISOString().slice(0, 10) };
}
