import { mkdirSync, writeFileSync } from 'node:fs';
import { centralMapDirectory } from '../src/housing/aptCentralCatalog';
import { aptUnifiedCatalogDirectory } from '../src/housing/aptUnifiedCatalog';
import { withAptMapCoverage } from '../src/housing/aptMapCoverage';
import { indexMapRows } from '../src/housing/aptMapDelivery';
import { readMarketPins } from '../src/housing/aptMarketPins';

const rows = [...aptUnifiedCatalogDirectory().map(withAptMapCoverage), ...centralMapDirectory()];
const directory = indexMapRows(rows).pins();
const { bytes, ids } = readMarketPins(Buffer.from(JSON.stringify({directory})));
for (const row of rows) {
  if (!ids.has(row.id) && !row.id.startsWith('catalog-')) throw Error('APT_PIN_LOOKUP_INCOMPLETE');
}
mkdirSync('dist/.apt', {recursive:true});
writeFileSync('dist/.apt/market-pins.json', bytes);
console.log('Prepared', ids.size, 'public market pins');
