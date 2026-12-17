import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

type CatalogSchool = [school: string, meters: number, reference: string];
export type AptCatalogMapExtras = [point: [number, number], school: CatalogSchool | null, assignedSchool?: string | null, plannedMoveIn?: [month:string,reference:string]];
const cache = new Map<string, Promise<Record<string,AptCatalogMapExtras>>>();
export function fetchAptCatalogMapExtras(id: string): Promise<AptCatalogMapExtras | undefined> {
  const token = /^catalog-([a-f0-9]{24})$/.exec(id)?.[1];
  if (!token) return Promise.resolve(undefined);
  const key=token[0];
  let shard=cache.get(key);
  if(!shard){
    shard=fetch('/apt-catalog-map-details/20261208/'+key+'.json',{signal:AbortSignal.timeout(8000)})
      .then(response=>{if(!response.ok)throw Error('APT_CATALOG_MAP_DETAILS_UNAVAILABLE');return response.json() as Promise<Record<string,AptCatalogMapExtras>>;})
      .catch(error=>{cache.delete(key);throw error;});
    cache.set(key,shard);
  }
  return shard.then(rows=>rows[token]);
}

export function aptCatalogSchoolBoundaryGrade(school: CatalogSchool): AptLocationGrade | undefined {
  const [name,meters,reference]=school;
  if (!name || !Number.isFinite(meters) || meters<0 || !/^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/\d+$/.test(reference)) return undefined;
  const metrics:AptLocationGrade[]=Array.from({length:6},()=>({grade:null}));
  metrics[5]={grade:1,label:'직선거리 '+Math.ceil(meters)+' m',pending:'학교 경계 최단거리 기준'};
  const count=scoreAptLocation(metrics,0,null)[5].score;
  return {grade:1,score:count,distanceBasis:'boundary',label:name+' · 경계 '+meters.toLocaleString('ko-KR')+'m',source:reference,
    schoolDistanceMetres:meters,
    summary:'공식 배정 학교의 경계까지 최단거리입니다. 실제 통학로와 횡단 여부는 확인 전입니다.'};
}
