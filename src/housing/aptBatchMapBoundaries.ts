import ownerDongtanDec10 from './apt-map-outlines/market-owner-dec10-dongtan.json';
import extension1 from './apt-map-outlines/gyeonggi-ledger-extension-01.json';
import extension2 from './apt-map-outlines/gyeonggi-ledger-extension-02.json';
import b0 from './apt-map-outlines/verified-20261208-01.json';
import b1 from './apt-map-outlines/verified-20261208-02.json';
import b2 from './apt-map-outlines/verified-20261208-03.json';
import b3 from './apt-map-outlines/verified-20261208-04.json';
import b4 from './apt-map-outlines/verified-20261208-05.json';
import b5 from './apt-map-outlines/verified-20261208-06.json';
import b6 from './apt-map-outlines/verified-20261208-07.json';
import b7 from './apt-map-outlines/verified-20261208-08.json';
import b8 from './apt-map-outlines/tier-reviewed-20261208-01.json';
import b9 from './apt-map-outlines/tier-reviewed-20261208-02.json';
import b10 from './apt-map-outlines/tier-reviewed-20261208-03.json';
import type { AptOutlineSource } from './aptComplexOutline';

type Boundary = { outline: number[][][][]; outlineSource: AptOutlineSource; outlineReference?: string };
type Reference = Boundary & { coordinates: number[] };
const verified = {...extension1,...extension2,...b0,...b1,...b2,...b3,...b4,...b5,...b6,...b7,...ownerDongtanDec10} as Readonly<Partial<Record<string,Boundary>>>;
const references = {...b8,...b9,...b10} as Readonly<Partial<Record<string,Reference>>>;

export function verifiedAptBatchBoundary(id: string) {
  return verified[id];
}
export function verifiedAptBatchReferenceBoundary(area: string, label: string, point?: [number,number]) {
  const item = references[area+'|'+label];
  if (!item || !point || Math.abs(item.coordinates[0]-point[0])>.00025 ||
      Math.abs(item.coordinates[1]-point[1])>.00025) return undefined;
  const {coordinates: _sourcePoint, ...boundary} = item;
  return boundary;
}
