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

import gyeonggiReview1 from './apt-map-outlines/osm-gyeonggi-review-01.json';
import gyeonggiReview2 from './apt-map-outlines/osm-gyeonggi-review-02.json';
import gyeonggiReview3 from './apt-map-outlines/osm-gyeonggi-review-03.json';
import gyeonggiReview4 from './apt-map-outlines/osm-gyeonggi-review-04.json';
import gyeonggiReview5 from './apt-map-outlines/osm-gyeonggi-review-05.json';

type Entry = { outline: number[][][][]; references: string[] };
const reviewed: Readonly<Partial<Record<string, Entry>>> = {
  ...osm01, ...osm02, ...osm03, ...osm04, ...osm05, ...osm06, ...osm07, ...osm08,
  ...gwangmyeong.complexes, ...yonginBora,
  ...gyeonggiReview1, ...gyeonggiReview2, ...gyeonggiReview3, ...gyeonggiReview4, ...gyeonggiReview5,
};

// Published residential boundaries. They are not legal cadastral lines and
// are only used for the selected map overlay, not walking or scoring.
export function reviewedAptMapOutline(id: string) {
  const entry = reviewed[id];
  if (!entry) return undefined;
  return { outline: entry.outline, outlineSource: 'osm' as const, outlineReference: entry.references[0] };
}

// A13511003 (압구정로 113) is a reference-only tier candidate. Do not make it
// a 지도·시세 link or use the combined phase 1+2 redevelopment boundary.
const misung2Outline = [[[[37.5249193,127.0186544],[37.5243094,127.0178979],[37.5239841,127.0174967],[37.5237002,127.0172027],[37.5235446,127.017071],[37.5233402,127.0172336],[37.5231789,127.0174616],[37.5230274,127.0181209],[37.5228198,127.0193735],[37.5228628,127.0195287],[37.5236269,127.021005],[37.5236858,127.0209556],[37.5238604,127.0208159],[37.5244631,127.0203479],[37.5240165,127.0194285],[37.5247048,127.0189017],[37.5247177,127.0188041],[37.5249193,127.0186544]]]];
export function reviewedAptTierReferenceOutline(area: string, item: { name: string; coordinates?: [number, number] }) {
  const point = item.coordinates;
  if (area !== '압구정' || item.name !== '미성2차' || !point ||
      Math.abs(point[0] - 37.52357) > .0003 || Math.abs(point[1] - 127.01943) > .0003) return undefined;
  return {
    outline: misung2Outline, outlineSource: 'osm' as const,
    outlineReference: 'https://www.openstreetmap.org/way/432034139',
  };
}
