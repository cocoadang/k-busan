import anyangReview from './apt-map-outlines/osm-anyang-dec10.json';
import reviewedTierOutlinesDec21 from './apt-map-outlines/tier-review-dec21-outlines.json';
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
type TierEntry = Entry & { homes: number; anchor: number[]; id?: string };
const reviewedTierOutlines: Readonly<Partial<Record<string, TierEntry>>> = reviewedTierOutlinesDec21;
const reviewedTierComplexes = new Map(Object.values(reviewedTierOutlinesDec21 as Record<string,TierEntry>)
  .flatMap(entry => entry.id ? [[entry.id,entry] as const] : []));
const reviewed: Readonly<Partial<Record<string, Entry>>> = {
  ...osm01, ...osm02, ...osm03, ...osm04, ...osm05, ...osm06, ...osm07, ...osm08,
  ...gwangmyeong.complexes, ...yonginBora,
  ...gyeonggiReview1, ...gyeonggiReview2, ...gyeonggiReview3, ...gyeonggiReview4, ...gyeonggiReview5, ...anyangReview,
};

// Published residential boundaries. They are not legal cadastral lines and
// are only used for the selected map overlay, not walking or scoring.
export function reviewedAptMapOutline(id: string) {
  const entry = reviewed[id] ?? reviewedTierComplexes.get(id);
  if (!entry) return undefined;
  return { outline: entry.outline, outlineSource: 'osm' as const, outlineReference: entry.references[0] };
}

// A13511003 (압구정로 113) is a reference-only tier candidate. Do not make it
// a 지도·시세 link or use the combined phase 1+2 redevelopment boundary.
// November 8 VWorld geometry of all 18 parcels matches 2026-10 MOLIT ledger.
const misung2Outline = [[[[37.5235781,127.0170073],[37.5236443,127.0170807],[37.5237585,127.0172074],[37.5238922,127.0173559],[37.5239921,127.0174666],[37.524089,127.0175742],[37.5243002,127.0178088],[37.5243263,127.0178377],[37.5243914,127.0179221],[37.5244654,127.018018],[37.5245664,127.0181491],[37.5248238,127.018483],[37.5240952,127.0193007],[37.5240896,127.019307],[37.5240764,127.0193216],[37.5240702,127.0193777],[37.5243417,127.0199123],[37.5243872,127.0198756],[37.5244821,127.0198063],[37.5246251,127.0200877],[37.5245324,127.0201618],[37.5244868,127.0201983],[37.5244704,127.0202919],[37.5240243,127.0206491],[37.5237448,127.0208728],[37.5235884,127.020998],[37.5235593,127.0209407],[37.5232811,127.020342],[37.5229657,127.0196633],[37.5228881,127.0194962],[37.5228802,127.0194774],[37.5228735,127.0194578],[37.5228681,127.0194377],[37.522864,127.019417],[37.5228613,127.0193959],[37.52286,127.0193748],[37.52286,127.0193534],[37.5228614,127.0193323],[37.5231689,127.0174815],[37.5231841,127.0173907],[37.5231875,127.0173734],[37.523192,127.0173565],[37.5231976,127.0173402],[37.5232042,127.0173245],[37.5232203,127.0172953],[37.5232297,127.017282],[37.5232398,127.0172697],[37.5234722,127.0170102],[37.5235263,127.0169498],[37.5235781,127.0170073]]],[[[37.524349,127.0190975],[37.5245365,127.0189474],[37.524722,127.0193125],[37.5245344,127.0194626],[37.5242806,127.0196658],[37.5240952,127.0193007],[37.524349,127.0190975]]]];
export function reviewedAptTierReferenceOutline(area: string, item: { name: string; homes?: number; coordinates?: [number, number] }) {
  const point = item.coordinates;
  const entry = reviewedTierOutlines[`${area}|${item.name}`];
  if (entry && point && entry.homes === item.homes &&
      Math.abs(point[0] - entry.anchor[0]) < .00025 && Math.abs(point[1] - entry.anchor[1]) < .00025) {
    return { outline: entry.outline, outlineSource: 'osm' as const, outlineReference: entry.references[0] };
  }
  if (area !== '압구정' || item.name !== '미성2차' || !point ||
      Math.abs(point[0] - 37.52357) > .0003 || Math.abs(point[1] - 127.01943) > .0003) return undefined;
  return {
    outline: misung2Outline, outlineSource: 'vworld' as const,
    outlineReference: 'https://www.data.go.kr/data/15045882/fileData.do',
  };
}
