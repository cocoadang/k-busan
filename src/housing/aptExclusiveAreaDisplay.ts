const areaDisplay = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2, useGrouping: false });

/** Format visible square meters only; keep exact areas in lookups, scores and links. */
export function formatAptExclusiveArea(area: number) {
  return areaDisplay.format(area);
}
