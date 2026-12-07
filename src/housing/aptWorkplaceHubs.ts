import type { AptCoordinates, AptWorkplace } from './aptWorkplaceRanking';

export type AptWorkplaceHub = AptWorkplace & { hub: string; station: string; aliases: readonly string[] };

// Fixed, public station reference points on the Apt transit network, not actual office entrances.
export const aptWorkplaceHubs: readonly AptWorkplaceHub[] = [
  { hub: '강남', station: '강남역', label: '강남역 기준', address: '', coordinates: [37.497925, 127.027602], aliases: ['강남', '강남역'] },
  { hub: '여의도', station: '여의도역', label: '여의도역 기준', address: '', coordinates: [37.521606, 126.924163], aliases: ['여의도', '여의도역'] },
  { hub: '종로', station: '종각역', label: '종각역 기준', address: '', coordinates: [37.570161, 126.983176], aliases: ['종로', '종각', '종각역'] },
  { hub: '판교', station: '판교역', label: '판교역 기준', address: '', coordinates: [37.394359, 127.111155], aliases: ['판교', '판교역'] },
];

export function aptWorkplaceHubForText(text: string) {
  const exact = text.trim().replace(/\s+/g, '');
  return aptWorkplaceHubs.find(hub => hub.aliases.includes(exact));
}

export function kakaoOfficeSelection(workplaces: readonly { place: AptWorkplace }[]) {
  const indexes: number[] = [];
  const coordinates: AptCoordinates[] = [];
  workplaces.forEach(({ place }, index) => {
    if (place.hub) return;
    indexes.push(index);
    coordinates.push(place.coordinates);
  });
  return { indexes, coordinates };
}

export function restoreAptOfficeOrder<T>(routes: readonly (T | null)[], indexes: readonly number[], officeCount: number) {
  const result = Array<T | null>(officeCount).fill(null);
  indexes.forEach((office, index) => { result[office] = routes[index] ?? null; });
  return result;
}
