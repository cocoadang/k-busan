import assert from 'node:assert/strict';
import test from 'node:test';
import { aptLivingPriceMonths, aptLivingPriceRows, type AptTierComplex, type AptTierVerifiedRow } from '../housing/aptLivingPriceMap';
import expansion from '../housing/aptExpansionComparables.json';
import archive from '../housing/aptTierIndeogwonReview.json';

test('Indeogwon keeps the three reviewed members and replaces only the requested two', () => {
  const directory: AptTierComplex[] = [
    { id:'A43171701', name:'인덕원삼성', district:'안양시 동안구', dong:'관양동', homes:1314, coordinates:[37.3986075,126.9790332] },
    { id:'A10025188', name:'인덕원푸르지오 엘센트로아파트', district:'의왕시', dong:'포일동', homes:1774, coordinates:[37.3944322,126.9839692] },
    { id:'A10027233', name:'평촌더샵센트럴시티', district:'안양시 동안구', dong:'관양동', homes:1459, coordinates:[37.4002392,126.9631554] },
  ];
  const {rows}=aptLivingPriceRows({directory,
    prices:{
      // Same official transaction in the archive; do not count the canonical feed copy again.
      A43171701:[['2026-10-24',59.89,125000,22]],
      A10025188:[['2026-10-26',84.99,166000,10]],
      A10027233:[['2026-11-01',59,140000,10]],
    },
    months:aptLivingPriceMonths(Date.UTC(2026,11,8)),
    priceBasis:'highest-unit-price',minimumHouseholds:400,householdWeight:true,
    verifiedSupplement:expansion.rows as unknown as AptTierVerifiedRow[],
    referenceHouseholds:expansion.homes,representativeLocations:archive.coordinates,
  });
  const row=rows.find(r=>r.name==='인덕원')!;
  assert.deepEqual(new Set(row.rankedComparisons.map(c=>c.name)),new Set([
    '인덕원삼성','인덕원삼호','인덕원푸르지오 엘센트로아파트','인덕원숲속마을4단지','인덕원센트럴푸르지오',
  ]));
  const samsung=row.rankedComparisons.find(c=>c.name==='인덕원삼성')!;
  assert.equal(samsung.id,'A43171701');
  assert.equal(samsung.price,Math.round(125000*59/59.89));
  const archivedSamsung=archive.complexes.find(c=>c.name==='인덕원삼성')!;
  assert.equal(samsung.sales,archivedSamsung.rows.filter(([,area])=>Number(area)>=59 && Number(area)<60).length);
  assert.ok(row.rankedComparisons.every(c=>c.coordinates?.length===2));
  assert.equal(rows.filter(r=>r.rankedComparisons.some(c=>c.id==='A43171701')).length,1);
});
