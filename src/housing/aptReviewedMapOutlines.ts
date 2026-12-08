import gwangmyeong from './aptGwangmyeongMapOutlines.json';
import osm01 from './apt-map-outlines/osm-01.json';
import osm02 from './apt-map-outlines/osm-02.json';
import osm03 from './apt-map-outlines/osm-03.json';
import osm04 from './apt-map-outlines/osm-04.json';
import osm05 from './apt-map-outlines/osm-05.json';
import osm06 from './apt-map-outlines/osm-06.json';
import osm07 from './apt-map-outlines/osm-07.json';
import osm08 from './apt-map-outlines/osm-08.json';
import yonginBora from './apt-map-outlines/osm-yongin-bora.json';

type Entry = { outline: number[][][][]; references: string[] };
const reviewed: Readonly<Partial<Record<string, Entry>>> = {
  ...osm01, ...osm02, ...osm03, ...osm04, ...osm05, ...osm06, ...osm07, ...osm08,
  ...gwangmyeong.complexes, ...yonginBora,
};

// Published residential boundaries. They are not legal cadastral lines and
// are only used for the selected map overlay, not walking or scoring.
export function reviewedAptMapOutline(id: string) {
  const entry = reviewed[id];
  if (!entry) return undefined;
  return { outline: entry.outline, outlineSource: 'osm' as const, outlineReference: entry.references[0] };
}
