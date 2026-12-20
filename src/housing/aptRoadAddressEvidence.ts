import kapt from './kaptLargeApartmentCatalog.json';
import reviewed from './aptReviewedRoadAddresses.20261220.json';
import { parseAptRoadAddress } from './aptRoadAddress';

type Identity = {id: string; address: string; name?: string; lawd?: string; homes?: number};
type Review = {name: string; originalAddress: string; homes: number; roadAddress: string; source: string; basis?: string};

const nativeKapt = new Map(kapt.complexes.map(([id, , lawd, , , name, , , address]) =>
  [String(id), {lawd: String(lawd), name: String(name), address: String(address)}] as const));
const explicitlyReviewed: Readonly<Partial<Record<string, Review>>> = reviewed.complexes;

/** Add a display-only address. Never change the raw address/parcel used by existing joins. */
export function aptRoadAddressFields(row: Identity): {roadAddress?: string; roadAddressSource?: string; roadAddressBasis?: 'verified-building'} {
  const proof = explicitlyReviewed[row.id];
  if (proof && row.address === proof.originalAddress && row.name === proof.name && row.homes === proof.homes) {
    const resolved = parseAptRoadAddress(proof.roadAddress);
    if (resolved) return {roadAddress: resolved, roadAddressSource: proof.source, ...(proof.basis === 'verified-building' ? {roadAddressBasis:'verified-building' as const} : {})};
  }
  const native = nativeKapt.get(row.id);
  const kaptRoad = native?.lawd === row.lawd && native
    ? parseAptRoadAddress(native.address, native.name) : undefined;
  const roadAddress = parseAptRoadAddress(row.address, row.name) ?? kaptRoad;
  return roadAddress ? {roadAddress, ...(roadAddress === kaptRoad ? {roadAddressSource:kapt.source} : {})} : {};
}
