import { gunzipSync } from 'node:zlib';
import type { Sale } from './aptBudgetSales';
import operating from './apt-market-backfill/operating.json';
import c0 from './apt-market-backfill/catalog-00.json';
import c1 from './apt-market-backfill/catalog-01.json';
import c2 from './apt-market-backfill/catalog-02.json';
import c3 from './apt-market-backfill/catalog-03.json';
import c4 from './apt-market-backfill/catalog-04.json';
import c5 from './apt-market-backfill/catalog-05.json';
import c6 from './apt-market-backfill/catalog-06.json';
import c7 from './apt-market-backfill/catalog-07.json';
import c8 from './apt-market-backfill/catalog-08.json';
import c9 from './apt-market-backfill/catalog-09.json';
import c10 from './apt-market-backfill/catalog-10.json';
import c11 from './apt-market-backfill/catalog-11.json';

import alias0 from './apt-market-backfill/alias-operating-00.json';
import alias1 from './apt-market-backfill/alias-operating-01.json';
import alias2 from './apt-market-backfill/alias-operating-02.json';
import alias3 from './apt-market-backfill/alias-operating-03.json';
import alias4 from './apt-market-backfill/alias-operating-04.json';
import alias5 from './apt-market-backfill/alias-operating-05.json';

type Backfill = { rows:Sale[]; officialSince:string; officialThrough:string; };
type Index = Readonly<Partial<Record<string, Backfill>>>;
const load = (encoded:string):Index =>
  JSON.parse(gunzipSync(Buffer.from(encoded,'base64')).toString('utf8')) as Index;
export const aptCatalogMarketBackfill = load([c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11].join(''));
export const aptProptechAliasMarketBackfill = load([alias0,alias1,alias2,alias3,alias4,alias5].join(''));
export const aptOperatingMarketBackfill = {...load(operating),...aptProptechAliasMarketBackfill};
export const aptMarketBackfillSales: Readonly<Record<string, Sale[]>> = Object.fromEntries(
  Object.entries({...aptCatalogMarketBackfill,...aptOperatingMarketBackfill})
    .flatMap(([id, evidence]) => evidence ? [[id,evidence.rows] as const] : []),
);
