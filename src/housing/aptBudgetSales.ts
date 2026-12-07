import officialAudit from './aptPriceAudit20261129.json';

export type Sale = [date: string, area: number, price: number, floor: number];
export const aptSearchArea = { minimum: 40, maximum: 60 } as const;

export function aptSearchSales(complexId: string, sales: Sale[]): Sale[] {
  return excludeUnusuallyLowSales(complexId, sales)
    .filter(([, area]) => area >= aptSearchArea.minimum && area <= aptSearchArea.maximum);
}

export function isNewerAptSale(sale: Sale, prior: Sale): boolean {
  return sale[0] > prior[0] || (sale[0] === prior[0] && sale[2] > prior[2]);
}

const minimumComparableSales = 3;
const maximumAreaDifference = 0.5;
const maximumDateDifference = 90 * 86_400_000;
const lowPriceRatio = 0.8;

// Same-size public sales were 11–13.7억. The Apt three-month feed lacks enough peers to flag this sale automatically.
// https://hogangnono.com/apt/20C39/0/3
const reviewedExclusions = new Map([
  ['A13820007', new Set(['2026-10-15|46.26|92500|7'])],
]);

const savedExclusions = new Map(Object.entries(officialAudit.excluded)
  .map(([id, sales]) => [id, new Set(sales.map(sale => sale.join('|')))] as const));

export function isReviewedAptSaleExclusion(complexId: string, saleKey: string) {
  return Boolean(reviewedExclusions.get(complexId)?.has(saleKey) || savedExclusions.get(complexId)?.has(saleKey));
}

const floorBand = (floor: number) => (floor <= 1 ? floor : 2);

export function excludeUnusuallyLowSales(complexId: string, sales: Sale[]): Sale[] {
  const reviewed = reviewedExclusions.get(complexId);
  const audited = savedExclusions.get(complexId);
  const unique = new Map(sales.map(sale => [sale.join('|'), sale]));
  const candidates = [...unique].filter(([key]) => !reviewed?.has(key) && !audited?.has(key)).map(([key, sale]) => ({
    key, sale, time: Date.parse(sale[0]), unitPrice: sale[2] / sale[1],
  }));

  return candidates.filter(({ key, sale, time, unitPrice }) => {
    const peers = candidates.filter(other => other.key !== key &&
      Math.abs(other.sale[1] - sale[1]) <= maximumAreaDifference &&
      Math.abs(other.time - time) <= maximumDateDifference &&
      floorBand(other.sale[3]) === floorBand(sale[3]))
      .map(other => other.unitPrice)
      .sort((a, b) => a - b);
    if (peers.length < minimumComparableSales) return true;
    const median = (peers[Math.floor((peers.length - 1) / 2)] + peers[Math.floor(peers.length / 2)]) / 2;
    return unitPrice > median * lowPriceRatio;
  }).map(({ sale }) => sale);
}
