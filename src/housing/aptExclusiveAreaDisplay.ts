const areaDisplay = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2, useGrouping: false });

/** Format visible square meters only; keep exact areas in lookups, scores and links. */
export function formatAptExclusiveArea(area: number) {
  return areaDisplay.format(area);
}

/** Keep distinct exact areas distinguishable only in the current selector. */
export function aptExclusiveAreaOptions(areas: readonly number[]) {
  const options = Array.from(new Set(areas), value => ({ value, rounded: formatAptExclusiveArea(value) }));
  const counts = new Map<string, number>();
  for (const { rounded } of options) counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
  return options.map(({ value, rounded }) => ({
    value,
    label: (counts.get(rounded) === 1 ? rounded : String(value)) + '㎡',
  }));
}
