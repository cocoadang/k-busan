import gwangmyeong from './aptGwangmyeongMapOutlines.json';

type Entry = { outline: number[][][][]; references: string[] };
const reviewed = gwangmyeong.complexes as Readonly<Partial<Record<string, Entry>>>;

// Published residential boundaries. They are not legal cadastral lines and
// are only used for the selected map overlay, not walking or scoring.
export function reviewedAptMapOutline(id: string) {
  const entry = reviewed[id];
  if (!entry) return undefined;
  return { outline: entry.outline, outlineSource: 'osm' as const, outlineReference: entry.references[0] };
}
