type Identity = {
  id: string; marketOnly?: boolean; address?: string; coordinates?: readonly number[];
  outline?: unknown; outlineSource?: string;
}
export type ReviewedMarketStationExit = {
  address: string; coordinates: readonly number[]; outlineSource: string | null; outlineDigest: string | null;
  basis: 'boundary' | 'anchor'; metres: number; station: string; ref: string; node: number;
  officialReference?: string; osmStopArea?: number;
  exitCoordinates: readonly number[]; officialLines: readonly (readonly string[])[];
};
export const aptMarketStationOfficialSource = 'https://data.seoul.go.kr/dataList/OA-22449/L/1/datasetView.do';
export const aptMarketStationOsmCopyright = 'https://www.openstreetmap.org/copyright';
export function aptMarketStationOfficialEvidence(entry: Pick<ReviewedMarketStationExit, 'officialReference'>) {
  return entry.officialReference
    ? {url: entry.officialReference, label: '기관 출입구 안내'}
    : {url: aptMarketStationOfficialSource, label: '출입구 목록(2025.08.05)'};
}
// Exact externally provisioned catalogue ID, whose legacy suffix is 25 hex characters.
const exactExtendedId = 'catalog-28d332097b302b33ffd531077';
const formats = /^(?:catalog-[a-f0-9]{24}|A\d{8})$/;
export async function reviewedMarketStationExit(complex: Identity): Promise<ReviewedMarketStationExit | undefined> {
  if (!complex.marketOnly || (!formats.test(complex.id) && complex.id !== exactExtendedId)) return;
  const evidence = await import('./aptReviewedMarketStationExits.20261220.odbl.json');
  const entry = (evidence.default.records as Partial<Record<string, ReviewedMarketStationExit>>)[complex.id];
  if (!entry || complex.address !== entry.address || complex.coordinates?.length !== 2 ||
    complex.coordinates[0] !== entry.coordinates[0] || complex.coordinates[1] !== entry.coordinates[1]) return;
  const outline = Array.isArray(complex.outline) && complex.outline.length > 0;
  if (entry.basis === 'anchor') return outline ? undefined : entry;
  if (!outline || complex.outlineSource !== entry.outlineSource || !globalThis.crypto?.subtle) return;
  const bytes = new TextEncoder().encode(JSON.stringify(complex.outline));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
  return hex === entry.outlineDigest ? entry : undefined;
}
