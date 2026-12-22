import parcelTenure from './aptParcelTenure.json';

// Confirmed ownership/rental management divisions of the same development.
// Keep the ownership ID as the MOLIT reporting key, never import rental sales.
// Confirmation uses K-apt 2026-11 and the BuildingHUB aggregate register;
// the list does not infer co-membership from a road address or parcel alone.
export const aptMixedTenure = {
  A13307204: { rentalId:'A13377902', saleHomes:2399, rentalHomes:1005 },
  A10045302: { rentalId:'A10045301', saleHomes:3116, rentalHomes:2034 },
  A14272304: { rentalId:'A14272311', saleHomes:3830, rentalHomes:1497 },
  A10044002: { rentalId:'A10044001', saleHomes:1534, rentalHomes:336 },
  A10045404: { rentalId:'A10045402', saleHomes:1598, rentalHomes:684 },
  A10027920: { rentalId:'A10027969', saleHomes:1369, rentalHomes:333 },
  A13003202: { rentalId:'A13075403', saleHomes:1110, rentalHomes:432 },
  A13187305: { rentalId:'A13176902', saleHomes:1315, rentalHomes:335 },
  A13201208: { rentalId:'A13275302', saleHomes:1716, rentalHomes:734 },
  A15303002: { rentalId:'A15303202', saleHomes:1772, rentalHomes:564 },
  'A13302001': { rentalId:'A13388001', saleHomes:822, rentalHomes:510, residentialRegister:true },
  'A13373301': { rentalId:'A13373302', saleHomes:937, rentalHomes:211, residentialRegister:true },
  'A15210107': { rentalId:'A15278301', saleHomes:932, rentalHomes:304, residentialRegister:true },
  'A41183811': { rentalId:'A41137221', saleHomes:505, rentalHomes:645, residentialRegister:true },
  'A41183807': { rentalId:'A41174822', saleHomes:416, rentalHomes:496, residentialRegister:true },
  'A12119007': { rentalId:'A12177802', saleHomes:640, rentalHomes:311, residentialRegister:true },
  'A13402305': { rentalId:'A13472201', saleHomes:396, rentalHomes:247, residentialRegister:true },
  'A14207202': { rentalId:'A14207201', saleHomes:510, rentalHomes:180, residentialRegister:true },
  'A13813006': { rentalId:'A13873701', saleHomes:285, rentalHomes:153, residentialRegister:true },
  'A13402002': { rentalId:'A13402304', saleHomes:385, rentalHomes:264, residentialRegister:true },
  'A12009304': { rentalId:'A12009001', saleHomes:554, rentalHomes:150, residentialRegister:true },
  'A41222114': { rentalId:'A41271701', saleHomes:2418, rentalHomes:504, residentialRegister:true },
  'A13606004': { rentalId:'A13606005', saleHomes:3936, rentalHomes:580, residentialRegister:true },
  'A12181103': { rentalId:'A12181102', saleHomes:1424, rentalHomes:568, residentialRegister:true },
  'catalog-f5fe1acece67ceed18e9c35b': { rentalId:'A13375904', saleHomes:536, rentalHomes:238, residentialRegister:true },
} as const;
const groups: Readonly<Partial<Record<string, typeof aptMixedTenure[keyof typeof aptMixedTenure]>>> = aptMixedTenure;
const legacyCatalogToOwner = new Map<string,string>([
  ['catalog-ad121ce86764b8ee88d696ff', 'A13302001'],
  ['catalog-6696931c0522b8c1689f8c16', 'A13302001'],
  ['catalog-77b570b373b03e15d080201f', 'A13373301'],
  ['catalog-1202f9e4bb2448eb670428f2', 'A13373301'],
  ['catalog-3a976b93ea588f9a28198d09', 'A15210107'],
  ['catalog-1f46b46c6df0ea65af6f1063', 'A15210107'],
  ['catalog-ad0557b0169aea2984549b3f', 'A41183811'],
  ['catalog-f3d9b0c274e3d8cbc4d6f54d', 'A41183811'],
  ['catalog-99f596397bf2cb4c2390c691', 'A41183807'],
  ['catalog-8fa40b7a253ec38f1b4886b2', 'A41183807'],
  ['catalog-5f3044c634bf63aa5ebccb98', 'A12119007'],
  ['catalog-96cad507d128e497ded7c750', 'A12119007'],
  ['catalog-9300c2df709c531760e256e8', 'A13402305'],
  ['catalog-380ed067435411603b5be665', 'A13402305'],
  ['catalog-9c8fb444a1bbb11b4f9dd87c', 'A14207202'],
  ['catalog-b175aa54939d01166b7e5ce6', 'A14207202'],
  ['catalog-c81cae88185b758a44b017f0', 'A13813006'],
  ['catalog-c17bb1bb2b9313629523a76d', 'A13813006'],
]);
const rentalToSale = new Map<string,string>(Object.entries(groups).map(([id, group]) => [group!.rentalId, id]));

// One SH management account covers three Baengnyeonsan phases. Its
// households are allocated per phase, but that account has no single owner ID.
for (const [owner, item] of Object.entries(parcelTenure)) {
  if (!('catalogId' in item)) continue;
  rentalToSale.set(item.rentalId,owner);
  legacyCatalogToOwner.set(item.catalogId,owner);
}

export const aptMixedTenureManagementSource = 'https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=11&searchOccuDate=202611';
export function mixedTenureOwnershipId(id:string) { return rentalToSale.get(id) ?? legacyCatalogToOwner.get(id); }
export function usesMixedTenureResidentialRegister(id:string) {
  const match = groups[id];
  return !!match && 'residentialRegister' in match;
}
export function mixedTenureHouseholds(id:string) {
  const match = groups[id] ?? (Object.hasOwn(parcelTenure,id)
    ? parcelTenure[id as keyof typeof parcelTenure] : undefined);
  return match ? { homes:match.saleHomes + match.rentalHomes, rentalHomes:match.rentalHomes } : undefined;
}

export function mergeAptMixedTenureDirectory<T extends { id:string; homes:number }>(rows:readonly T[]): T[] {
  const ids = new Set(rows.map(row=>row.id));
  return rows.flatMap(row=>{
    const owner = mixedTenureOwnershipId(row.id);
    if (owner && ids.has(owner)) return [];
    const record = mixedTenureHouseholds(row.id);
    return record ? [{...row, homes:record.homes}] : [row];
  });
}
