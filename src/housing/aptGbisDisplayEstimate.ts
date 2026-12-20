import { aptWorkplaceHubs } from './aptWorkplaceHubs';
import type { AptTransitNetwork } from './aptTransitRouting';
import { isKoreanPoint, straightLineKm, type AptWorkplace } from './aptWorkplaceRanking';

type HubLeg = readonly [minutes:number, mode:'bus'|'mixed', busRouteId:string, busRoute:string, boardStopId:string,
  alightStopId:string, exactRailNode?:number];
export type AptGbisDisplayBundle = {
  basis:'gbis-kotsa-2023-rail-display-only';
  railEdition:string;
  railNetworkSha256:string;
  gbisSnapshot:string;
  topologySources:unknown;
  historicalSpeedSource:{statisticalYear:number;report:string};
  rows:Readonly<Record<string,{coordinates:[number,number];hubs:Readonly<Partial<Record<string,HubLeg>>>}>>;
};
export type AptGbisCardEstimate = { minutes:number;mode:'bus'|'mixed'; source:'gbis-display-only';
  busRoute:string;gbisSnapshot:string;speedYear:number };

export function aptGbisDisplayCommute(network: AptTransitNetwork | null | undefined,
  complex:{id:string;coordinates?:[number,number]}, place:AptWorkplace): AptGbisCardEstimate | null {
  const source = network?.gbisDisplayEstimates;
  if (!source || source.basis !== 'gbis-kotsa-2023-rail-display-only' || source.railEdition !== network?.updatedOn
    || source.historicalSpeedSource.statisticalYear !== 2023 || !/^\d{4}-\d{2}-\d{2}$/.test(source.gbisSnapshot)
    || !place.hub || !isKoreanPoint(complex.coordinates) || !isKoreanPoint(place.coordinates)) return null;
  const hub = aptWorkplaceHubs.find(value=>value.hub===place.hub);
  if (!hub || straightLineKm(hub.coordinates,place.coordinates) > .001) return null;
  const record = Object.hasOwn(source.rows,complex.id) ? source.rows[complex.id] : undefined;
  if (!record || !isKoreanPoint(record.coordinates) || straightLineKm(record.coordinates,complex.coordinates) > .001) return null;
  const estimate = record.hubs[hub.hub];
  if (!estimate) return null;
  const [minutes,mode,busRouteId,busRoute,boardId,alightId,node] = estimate;
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 360 || !busRoute
    || ![busRouteId,boardId,alightId].every(id=>/^\d+$/.test(id)) || boardId === alightId
    || (mode === 'mixed' ? !Number.isSafeInteger(node) || !network?.stations[node!] : mode !== 'bus' || node !== undefined)) return null;
  return {minutes,mode,source:'gbis-display-only',busRoute,gbisSnapshot:source.gbisSnapshot,
    speedYear:source.historicalSpeedSource.statisticalYear};
}
