import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aptCatalogMarketBackfill, aptOperatingMarketBackfill, aptProptechAliasMarketBackfill, aptMarketBackfillSales } from '../housing/aptMarketBackfill';
import { aptCatalogMarketHistory } from '../housing/aptOfficialTierMarket';
import { aptMarketBackfillAvailabilityPath } from '../housing/aptMarketBackfillAvailability';
import { calculateRecentMarketPeaks, recentMarketPeakWindow } from '../housing/aptRecentMarketPeaks';
test('market archives and browser availability list match without merging apartment phases', () => {
  const expected = JSON.parse(readFileSync('public' + aptMarketBackfillAvailabilityPath, 'utf8'));
  assert.deepEqual(Object.keys(aptCatalogMarketBackfill).sort(), expected);
  assert.equal(expected.length,2020);
  assert.equal(Object.keys(aptOperatingMarketBackfill).length,216);
  assert.equal(Object.keys(aptMarketBackfillSales).length,2236);
  let rows = 0;
  for (const [id,saved] of Object.entries(aptCatalogMarketBackfill)) {
    assert.match(id,/^catalog-[a-f0-9]{24}$/);
    assert.ok(saved);
    assert.ok(saved.rows.length);
    rows += saved.rows.length;
    assert.equal(new Set(saved.rows.map(deal => deal.join('|'))).size,saved.rows.length);
    for (const [date, area, price, floor] of saved.rows) {
      assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
      assert.ok(date >= saved.officialSince && date <= saved.officialThrough);
      assert.ok(Number.isFinite(area) && area > 0 && Number.isSafeInteger(price) && price > 0 && Number.isSafeInteger(floor));
    }
    assert.deepEqual(aptCatalogMarketHistory(id)?.rows, saved.rows);
  }
  assert.equal(rows,66666);
  assert.equal(aptCatalogMarketHistory('catalog-9b2bf36db8e440d8e5c7de23')?.rows.length,4);
  assert.equal(aptCatalogMarketHistory('catalog-73d677522b97604ecfefe7f8')?.rows.length,15);
  assert.equal(aptCatalogMarketHistory('catalog-3eb342de667d836b8744596a')?.rightsRows?.length,7);
  assert.equal(aptCatalogMarketHistory('catalog-0bfdefab0b7f75a034edf7ec'),undefined);
  assert.equal(aptCatalogMarketHistory('A10020294'),undefined);
});
test('potential pins use existing recent formula and later reported cancellations win', () => {
  const now = Date.parse('2026-12-09T09:28:00Z');
  const window=recentMarketPeakWindow(now);
  const first=calculateRecentMarketPeaks([aptMarketBackfillSales],[],window);
  assert.equal(Object.keys(first.peaks).length,2228);
  const id = 'A10020294';
  const record=aptOperatingMarketBackfill[id]!;
  const cancelled = {[id]:record.rows.map(r=>r.join('|'))};
  const next=calculateRecentMarketPeaks([aptMarketBackfillSales],[cancelled],window);
  assert.ok(first.peaks[id]);
  assert.equal(next.peaks[id],undefined);
});

test('additional price-missing K-apt aliases use only separately verified ordinary reports',()=>{
  const records=Object.entries(aptProptechAliasMarketBackfill);
  assert.equal(records.length,178);
  assert.equal(records.reduce((count,[id,row])=>count+(row?.rows.length??0),0),24163);
  const examples={'A43575706':408,'A10024716':375,'A42385503':361,'A43181406':352};
  for(const [id,count] of Object.entries(examples)) assert.equal(aptProptechAliasMarketBackfill[id]?.rows.length,count);
  for(const [id,data] of records) {
    assert.match(id,/^A\d{8}$/);
    assert.ok(data && data.rows.length>0 && data.officialThrough==='2026-12-07');
    assert.equal(new Set(data.rows.map(row=>row.join('|'))).size,data.rows.length);
  }
  assert.equal(aptProptechAliasMarketBackfill['catalog-9b2bf36db8e440d8e5c7de23'],undefined);
  assert.equal(aptProptechAliasMarketBackfill['catalog-73d677522b97604ecfefe7f8'],undefined);
});
