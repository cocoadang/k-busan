
const province = /^(?:서울(?:특별시)?|경기(?:도)?|부산(?:광역시)?|인천(?:광역시)?|대구(?:광역시)?|대전(?:광역시)?|울산(?:광역시)?|광주(?:광역시)?|세종(?:특별자치시)?|강원(?:도|특별자치도)?|충청(?:남도|북도)|경상(?:남도|북도)|전라(?:남도|북도)|전북특별자치도|제주(?:도|특별자치도)?) /u;
const houseNumbers = /\s[0-9]+(?:-[0-9]+)?(?:\s*·\s*[0-9]+(?:-[0-9]+)?)*$/u;
const roadName = /(?:^|\s)[가-힣A-Za-z0-9·.\-]+(?:대로|로|길)$/u;

function singleRoadAddress(value: string, complexName?: string): string | undefined {
  let address = value.trim().replace(/\s+/gu, ' ');
  if (complexName?.trim() && address.endsWith(' ' + complexName.trim())) {
    address = address.slice(0, -(complexName.trim().length + 1));
  }
  if (!address || !province.test(address)) return;
  const numbers = houseNumbers.exec(address);
  if (!numbers || !roadName.test(address.slice(0, numbers.index))) return;
  // A single exact road address may have several street numbers (e.g., 67·69).
  // Refuse mixed multi-address strings rather than silently choosing one road.
  if (/[,;()\n]/u.test(address)) return;
  return address;
}

export function parseAptRoadAddress(value?: string | null, complexName?: string): string | undefined {
  if (!value?.trim()) return;
  // Preserve each stored road-address entrance. Strip only optional parenthetical
  // notes, not a street number, and reject partial mixtures of road and lot.
  const segments = value.replace(/\s*\([^()]*\)(?=\s*(?:,|$))/gu, '').split(',');
  const parsed = segments.map(segment => singleRoadAddress(segment, complexName));
  return parsed.every(Boolean) ? parsed.join(', ') : undefined;
}

const parcelEnding = /(?:^|\s)[가-힣0-9·.-]+(?:동|리|가)\s+(?:산\s*)?[1-9]\d*(?:-(?:0|[1-9]\d*))?(?:\s*번지)?(?:\s*일원)?$/u;

export function parseAptParcelAddress(value?: string | null): string | undefined {
  if (!value?.trim()) return;
  // Keep explicitly documented sites and multiple complete lots; never promote
  // incomplete lot strings or a development site to a precise building address.
  const segments = value.split(',').map(segment => segment.trim().replace(/\s+/gu, ' '));
  return segments.every(segment => province.test(segment) && parcelEnding.test(segment))
    ? segments.join(', ') : undefined;
}

export const aptRoadAddressPending = '주소 확인 전';

export function aptDisplayRoadAddress(row: {roadAddress?: string; address?: string | null; name?: string; roadAddressBasis?: 'verified-building'}): string {
  const reviewed = parseAptRoadAddress(row.roadAddress);
  if (reviewed) return reviewed + (row.roadAddressBasis === 'verified-building' ? ' (단지 내 확인 주소)' : '');
  const storedRoad = parseAptRoadAddress(row.address, row.name);
  if (storedRoad) return storedRoad;
  const parcel = parseAptParcelAddress(row.address);
  return parcel ? parcel + ' (지번)' : aptRoadAddressPending;
}

/** A cadastral correction can replace a lot/point, not an independently known road address. */
export function aptParcelCorrectionAddress(row: {address: string; name?: string; roadAddress?: string}, correctedParcelAddress: string) {
  return {
    address: correctedParcelAddress,
    roadAddress: parseAptRoadAddress(row.roadAddress)
      ?? parseAptRoadAddress(correctedParcelAddress, row.name) ?? parseAptRoadAddress(row.address, row.name),
  };
}
