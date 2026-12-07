import seoul from './aptSeoulLivingAreas.json';

const labels: Readonly<Partial<Record<string, string>>> = seoul.complexes;

export function aptLivingArea(id: string, lawd: string): string | undefined {
  return lawd.startsWith('11') ? labels[id] : undefined;
}
