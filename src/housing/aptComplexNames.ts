// Public complex names can differ from the management names used for matching and floor plans.
const groupNames: Readonly<Partial<Record<string, string>>> = {
  A13984005: '월계 미륭·미성·삼호3차',
};

export function aptComplexGroup(id: string) {
  return groupNames[id];
}

export function aptDisplayName(complex: { id: string; name: string }) {
  return aptComplexGroup(complex.id) ?? complex.name;
}
