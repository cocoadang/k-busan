import type { MascotGeoPoint, MascotPoint, MascotProjection } from './aptPinWalk';

type LeafletProjectionSource = {
  getZoom(): number;
  getPixelOrigin(): MascotPoint;
  containerPointToLayerPoint(point: [number, number]): MascotPoint;
  project(point: MascotGeoPoint, zoom: number): MascotPoint;
  unproject(point: [number, number], zoom: number): {lat: number; lng: number};
};

export function aptLeafletMascotProjection(map: LeafletProjectionSource): MascotProjection {
  // React can evaluate its queued state updater after Leaflet removes the pane.
  // Capture the viewport now; projecting on the CRS with an explicit zoom is pane-free.
  const zoom = map.getZoom();
  const origin = map.getPixelOrigin();
  const layerOrigin = map.containerPointToLayerPoint([0, 0]);
  const x = origin.x + layerOrigin.x;
  const y = origin.y + layerOrigin.y;
  return {
    project(point) {
      const pixel = map.project(point, zoom);
      return { x: Math.round(pixel.x) - x, y: Math.round(pixel.y) - y };
    },
    unproject(point) {
      const {lat, lng} = map.unproject([point.x + x, point.y + y], zoom);
      return [lat, lng];
    },
  };
}
