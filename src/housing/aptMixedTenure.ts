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
} as const;
const groups: Readonly<Partial<Record<string, typeof aptMixedTenure[keyof typeof aptMixedTenure]>>> = aptMixedTenure;
const rentalToSale = new Map<string,string>(Object.entries(groups).map(([id, group]) => [group!.rentalId, id]));

export const aptMixedTenureManagementSource = 'https://www.k-apt.go.kr/cmmn/introMmentPop.do?bjdCode=11&searchOccuDate=202611';
export function mixedTenureOwnershipId(id:string) { return rentalToSale.get(id); }
export function mixedTenureHouseholds(id:string) {
  const match = groups[id];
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
