// Public complex names can differ from the management names used for matching and floor plans.
const groupNames: Readonly<Partial<Record<string, string>>> = {
  A13984005: '월계 미륭·미성·삼호3차',
};

const displayNames: Readonly<Partial<Record<string, string>>> = {
  A15781003: '가양도시개발9-2단지',
  A13593908: '대치1단지',
  A46571004: '창우동 부영아파트',
};

export function aptComplexGroup(id: string) {
  return groupNames[id];
}

export function aptDisplayName(complex: { id: string; name: string }) {
  return aptComplexGroup(complex.id) ?? displayNames[complex.id] ?? complex.name;
}
