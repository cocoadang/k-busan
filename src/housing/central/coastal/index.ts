import sites from './sites.odbl.json';
import entries26110 from './26110.json';
import entries26140 from './26140.json';
import entries26170 from './26170.json';
import entries26200 from './26200.json';
import entries26230 from './26230.json';
import entries26260 from './26260.json';
import entries26290 from './26290.json';
import entries26320 from './26320.json';
import entries26350 from './26350.json';
import entries26380 from './26380.json';
import entries26410 from './26410.json';
import entries26440 from './26440.json';
import entries26470 from './26470.json';
import entries26500 from './26500.json';
import entries26530 from './26530.json';
import entries26710 from './26710.json';
import entries47111 from './47111.json';
import entries47113 from './47113.json';

export const coastalDistricts = ['26110', '26140', '26170', '26200', '26230', '26260', '26290', '26320', '26350', '26380', '26410', '26440', '26470', '26500', '26530', '26710', '47111', '47113'];
export const coastalSites = sites;
export const coastalStock: Record<string,unknown> = Object.assign({},
  entries26110,
  entries26140,
  entries26170,
  entries26200,
  entries26230,
  entries26260,
  entries26290,
  entries26320,
  entries26350,
  entries26380,
  entries26410,
  entries26440,
  entries26470,
  entries26500,
  entries26530,
  entries26710,
  entries47111,
  entries47113);
