// Public complex names can differ from the management names used for matching and floor plans.
const groupNames: Readonly<Partial<Record<string, string>>> = {
  A13984005: '월계 미륭·미성·삼호3차',
};

const displayNames: Readonly<Partial<Record<string, string>>> = {
  A15781003: '가양도시개발9-2단지',
  A13593908: '대치1단지',
  A46571004: '창우동 부영아파트',
  A10045301: '남산타운 (임대)',
  A10045302: '남산타운 (분양)',
  A13204408: '창동 주공17단지 (상계17단지)',
  A13528105: '개포우성 1·2차',
  A13686302: '래미안크리시엘',
  A13822002: '잠실 트리지움',
  A42703002: '과천 래미안슈르',
};

export function aptComplexGroup(id: string) {
  return groupNames[id];
}

export function aptDisplayName(complex: { id: string; name: string }) {
  return aptComplexGroup(complex.id) ?? displayNames[complex.id] ?? complex.name;
}
