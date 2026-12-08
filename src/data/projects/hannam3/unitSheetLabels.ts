// Titles transcribed from the 2019.03.29 drawing sheets, in the exact public gallery order.
// An area group is not a household count, and a single sheet can contain more than one variant.
const group = (area: number, pairs: readonly string[]) => pairs.flatMap(type =>
  ['확장형', '기본형'].map(variant => ({ area, label: `${area}㎡ ${type} · ${variant}` })));
const one = (area: number, label: string) => ({ area, label: `${area}㎡ ${label}` });
export const hannam3HistoricalSheetLabels = [
  ...group(151, ['A']),
  ...group(141, ['A']),
  ...group(132, ['T4A','C','B','A','A-1']),
  ...group(118, ['T21B','T21A','T4A','D','D T21A 복층','C','B','B2','A','A-1']),
  ...group(84, ['T22B','T22A','T21C','T21B','T21A','T14A','T6A','T4H','T4A','T3A','PA','G','F','E','D','C','B','A']),
  ...group(59, ['T22E','T22D']),
  one(59,'T22A · 확장형'), one(59,'T21F · 확장형'), one(59,'T22A · 기본형'), one(59,'T21F · 기본형'),
  ...group(59, ['T21E','T21D','T21C','T21B','T21A','T14A','T12A','T11A','M','M-1','L','K','J','I','H','G','F','E','D','D T21A 복층','C','A']),
  ...group(54, ['A']),
  ...group(51, ['T13A','B','A']),
  one(46,'T3A · T3A-1'), one(46,'B형'), one(46,'A · 기본형'),
  one(39,'T3B · T3B-1 · T3B-2'), one(39,'T3A · T3A-041 · T3A-042'), one(39,'B형'), one(39,'A · 기본형'),
] as const;
