import evidence from './aptVerifiedSearchGapSales.20261207.json';
import { aptSearchSales, isNewerAptSale, type Sale } from './aptBudgetSales';

type Identity = { id: string; lawd: string; district: string; dong: string; name: string; parcel: string; address: string };
type VerifiedRow = [...Sale, file: keyof typeof evidence.files, recordNo: number];
type EvidenceComplex = Omit<Identity, 'id'> & { rows: VerifiedRow[] };
export type AptSearchGapEvidence = {
  source: string; reference: string; observedOn: string; file: string; sha256: string; recordNo: number;
};
type MonthRecord = {
  archiveCancelled?: readonly string[];
  liveCancelled?: readonly string[];
  liveDirect?: readonly string[];
  liveUnresolved?: readonly string[];
  reconcile: (checked: Sale[]) => Sale[];
};

const checkedComplexes = evidence.complexes as unknown as Record<string, EvidenceComplex>;
const words = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
const complexName = (value: string) => words(value).toLowerCase().replace(/[^\da-z가-힣]/gu, '').replace(/아파트$/u, '');
const lot = (value: string) => words(value).replace(/-0$/u, '');
const monthOf = (date: string) => date.slice(0, 7).replace('-', '');

export function selectVerifiedAptSearchGap(
  complex: Identity, recent: Sale[], existingOlder: Sale | undefined, currentMonth: string, searchMonths: ReadonlySet<string>,
  monthRecord: (month: string) => MonthRecord,
): { sale: Sale; evidence: AptSearchGapEvidence } | undefined {
  // An audited archive fills a true gap only; never replace an ordinary eligible sale.
  if (existingOlder) return;
  const exact = Object.hasOwn(checkedComplexes, complex.id) ? checkedComplexes[complex.id] : undefined;
  if (!exact || complex.lawd !== exact.lawd || words(complex.district) !== words(exact.district) ||
      words(complex.dong) !== words(exact.dong) || lot(complex.parcel) !== lot(exact.parcel) ||
      complexName(complex.name) !== complexName(exact.name) || words(complex.address) !== words(exact.address)) return;
  if (aptSearchSales(complex.id, recent).length) return;
  const byMonth = new Map<string, VerifiedRow[]>();
  for (const row of exact.rows) {
    const month = monthOf(row[0]);
    if (month >= currentMonth || searchMonths.has(month)) continue;
    byMonth.set(month, [...(byMonth.get(month) ?? []), row]);
  }
  const eligible = new Map<string, { sale: Sale; row: VerifiedRow }>();
  for (const [month, rows] of byMonth) {
    const current = monthRecord(month);
    // An incomplete/ambiguous match for this complex cannot establish an archive fallback.
    if (current.liveUnresolved?.includes(complex.id)) continue;
    const veto = new Set([...(current.archiveCancelled ?? []), ...(current.liveCancelled ?? []), ...(current.liveDirect ?? [])]);
    const candidates = rows.map(row => ({ row, sale: row.slice(0, 4) as Sale }))
      .filter(({ sale }) => !veto.has(sale.join('|')));
    const accepted = new Set(current.reconcile(candidates.map(candidate => candidate.sale)).map(sale => sale.join('|')));
    for (const candidate of candidates) {
      const key = candidate.sale.join('|');
      if (accepted.has(key)) eligible.set(key, candidate);
    }
  }
  let best: Sale | undefined;
  for (const sale of aptSearchSales(complex.id, [...eligible.values()].map(item => item.sale))) {
    if (!best || isNewerAptSale(sale, best)) best = sale;
  }
  if (!best) return;
  const record = eligible.get(best.join('|'))?.row;
  if (!record) return;
  const source = evidence.files[record[4]];
  return { sale: best, evidence: { source: evidence.source, reference: evidence.reference, observedOn: evidence.observedOn,
    file: source.file, sha256: source.sha256, recordNo: record[5] } };
}
