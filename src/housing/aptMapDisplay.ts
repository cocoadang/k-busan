import { aptOutlineLabelPoint, outlineAttribution, type AptOutline, type AptOutlineSource } from './aptComplexOutline';

// Reference layers are deliberately outside the complex outline contract.
// Only the two map renderers consume them. They never define a site or a walk.
export type AptMapReference = {
  source: 'kras_parcel' | 'building_footprints' | 'osm_residential';
  reference: string;
  polygons: AptOutline;
};
export type AptMapDisplay = {
  outline?: AptOutline;
  outlineSource?: AptOutlineSource;
  outlineReference?: string;
  mapReference?: AptMapReference;
  keepMapPoint?: true;
};

export function aptMapReference(row?: AptMapDisplay) {
  return row?.outline?.length ? undefined : row?.mapReference;
}

export function aptMapLabelPoint(row?: AptMapDisplay, polygons = row?.outline, source = row?.outlineSource) {
  return row?.keepMapPoint || aptMapReference(row) ? undefined : aptOutlineLabelPoint(polygons, source);
}

export function aptMapAttribution(row?: AptMapDisplay, tileSource?: AptOutlineSource) {
  const layer = aptMapReference(row);
  if (layer?.source === 'osm_residential') return { href: layer.reference, label: '주거지 참고선 · 단지 경계 미확인 © OpenStreetMap' };
  if (layer?.source === 'kras_parcel') {
    const authority = layer.reference.startsWith('https://kras.gg.go.kr/') ? '경기도' : '서울시';
    return { href: layer.reference, label: '필지 참고선 · 단지 전체 경계 미확인 · ' + authority + ' 일사편리' };
  }
  if (layer?.source === 'building_footprints') {
    if (layer.reference === 'https://www.data.go.kr/data/15083092/fileData.do') {
      return { href: layer.reference, label: '건물 윤곽 참고선 · 대지 경계 아님 · 국토교통부 GIS건물통합정보(브이월드)' };
    }
    if (layer.reference.startsWith('https://smap.seoul.go.kr/')) {
      return { href: layer.reference, label: '건물 윤곽 참고선 · 대지 경계 아님 · 서울 S-Map 도로명주소 건물' };
    }
    if (layer.reference.startsWith('https://gris.gg.go.kr/')) {
      return { href: layer.reference, label: '건물 윤곽 참고선 · 대지 경계 아님 · 경기부동산포털 도로명주소 건물' };
    }
    return { href: layer.reference, label: '건물 윤곽 참고선 · 대지 경계 아님 © OpenStreetMap' };
  }
  if (row?.keepMapPoint && row.outlineSource === 'osm' && row.outlineReference) {
    return { href: row.outlineReference, label: '단지 경계 © OpenStreetMap' };
  }
  return outlineAttribution(tileSource ?? row?.outlineSource, row?.outlineReference);
}
