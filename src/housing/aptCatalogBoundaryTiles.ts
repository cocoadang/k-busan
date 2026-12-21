import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import { mixedTenureOwnershipId } from './aptMixedTenure';

export const catalogBoundaryStep = .1;
export const catalogBoundaryCoverage = '/apt-catalog-outlines/20261208/index.json';
export type CatalogBounds = [south: number, west: number, north: number, east: number];
export type CatalogBoundary = [
  key: string, name: string, point: [number, number], bounds: CatalogBounds, outline: AptOutline, source?: AptOutlineSource, pointOnlyRental?: boolean,
];
export type CatalogVerifiedPoint = [name:string, lat:number, lng:number, rental:boolean, hasMarketHistory?:boolean, pointSchool?:string|null, verifiedOutline?:AptOutline, verifiedOutlineSource?:AptOutlineSource];
type PointInventory = {source:string; points:Record<string,CatalogVerifiedPoint>};
let pointInventory: Promise<PointInventory> | undefined;
export const aptVerifiedPointPath = '/apt-catalog-points/20261209.json';
function readVerifiedCatalogPoints(): Promise<PointInventory> {
  pointInventory ??= fetch(aptVerifiedPointPath,{signal:AbortSignal.timeout(7000)}).then(r=>{
    if(!r.ok) throw Error('APT_VERIFIED_POINTS_UNAVAILABLE');
    return r.json() as Promise<PointInventory>;
  }).catch(err=>{pointInventory=undefined;throw err;});
  return pointInventory;
}
export async function catalogVerifiedPoint(id:string): Promise<CatalogVerifiedPoint|undefined> {
  if (!/^catalog-[a-f0-9]{24}$/.test(id)) return;
  return (await readVerifiedCatalogPoints()).points[id];
}

export type CorrectedAptParcel = [legalAddress:string, verifiedPoint:[number,number] | null];
type Tile = [pack: number,start: number,length: number];
export type CatalogBoundaryIndex = { count: number; tiles: Record<string,Tile>; extra?: Record<string,Tile>; precision?: Record<string,Tile>; renumbered?: Record<string,Tile>; officialCoordinates?: Record<string,Tile>; correctedParcels?: Record<string,CorrectedAptParcel>; withdrawn?: string[]; aliases?: Record<string,string>; aliasPoints?: Record<string,[number,number]> };
type Index = CatalogBoundaryIndex;
const paths = new Map<string, Promise<CatalogBoundary[]>>();
const fullPacks = new Map<number, ArrayBuffer>();
const references = { current: undefined as Promise<Index> | undefined };
export const boundaryInView = (a: CatalogBounds, b: CatalogBounds) =>
  a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

export function catalogBoundaryTileIds(bounds: CatalogBounds): string[] {
  const [s,w,n,e] = bounds;
  if (!bounds.every(Number.isFinite) || n<s || e<w || n-s>.11 || e-w>.16) return [];
  const tiles: string[] = [];
  for (let y=Math.floor(s/catalogBoundaryStep);y<=Math.floor(n/catalogBoundaryStep);++y)
    for (let x=Math.floor(w/catalogBoundaryStep);x<=Math.floor(e/catalogBoundaryStep);++x) tiles.push(y+'_'+x);
  return tiles;
}

function catalogBoundaryIndex() {
  references.current ??= fetch(catalogBoundaryCoverage,{signal:AbortSignal.timeout(8_000)}).then(r=>{
    if(!r.ok) throw Error('APT_CATALOG_OUTLINES_UNAVAILABLE');
    return r.json() as Promise<Index>;
  }).catch(err=>{references.current=undefined;throw err;});
  return references.current;
}

export async function canonicalAptMapId(id: string): Promise<string> {
  const combined = mixedTenureOwnershipId(id);
  if (combined) return combined;
  if (!/^catalog-[a-f0-9]{24}$/.test(id)) return id;
  const canonical = (await catalogBoundaryIndex()).aliases?.[id] ?? id;
  return mixedTenureOwnershipId(canonical) ?? canonical;
}

/** Only exact K-apt links use a parcel-derived point instead of the original listing point. */
export async function canonicalAptMapPoints(): Promise<Record<string,[number,number]>> {
  return (await catalogBoundaryIndex()).aliasPoints ?? {};
}

export async function verifiedAptParcelCorrections(): Promise<Record<string,CorrectedAptParcel>> {
  return (await catalogBoundaryIndex()).correctedParcels ?? {};
}

export async function catalogBoundaries(bounds: CatalogBounds, exactId?: string): Promise<CatalogBoundary[]> {
  const keys = catalogBoundaryTileIds(bounds);
  if (!keys.length) return [];
  const index = await catalogBoundaryIndex();
  const descriptors=keys.flatMap(key=>[index.tiles[key],index.extra?.[key],index.precision?.[key],index.renumbered?.[key],index.officialCoordinates?.[key]].filter((t): t is Tile=>!!t));
  const parts = await Promise.all(descriptors.map(([pack,start,length])=>{
    const key=pack+'_'+start;
    let p=paths.get(key);
    if (!p) {
      const cachedPack=fullPacks.get(pack);
      const load=cachedPack ? Promise.resolve(cachedPack.slice(start,start+length)) :
        fetch('/apt-catalog-outlines/20261208/'+pack+'.pack',{
        headers:{Range:'bytes='+start+'-'+(start+length-1)},signal:AbortSignal.timeout(10_000),
      }).then(async r=>{
        if(!r.ok || !r.body) throw Error('APT_CATALOG_OUTLINE_TILE_UNAVAILABLE');
        const file=await r.arrayBuffer();
        // A local dev server or intermediate cache may return the full pack.
        if(r.status===206)return file;
        if(file.byteLength>=start+length)fullPacks.set(pack,file);
        return file.slice(start,start+length);
      });
      p=load.then(portion=>{
        if(portion.byteLength!==length)throw Error('APT_OUTLINE_TILE_PARTIAL');
        return new Response(new Blob([portion]).stream().pipeThrough(new DecompressionStream('gzip'))).json() as Promise<CatalogBoundary[]>;
      }).catch(err=>{paths.delete(key);throw err;});
      paths.set(key,p);
      if(paths.size>28) paths.delete(paths.keys().next().value!);
    }
    return p;
  }));
  const matching = parts.flat().filter(item => !index.withdrawn?.includes(item[0]) && boundaryInView(item[3],bounds)
    && (!exactId || (index.aliases?.[item[0]] ?? item[0]) === exactId));
  return [...new Map(matching.map(item => {
    const id=index.aliases?.[item[0]] ?? item[0];
    return [id, id === item[0] ? item : [id, ...item.slice(1)] as CatalogBoundary] as const;
  })).values()].filter(item=>!mixedTenureOwnershipId(item[0]))
    .sort((a,b)=>a[0].localeCompare(b[0])).slice(0,exactId ? 1 : 240);
}

/** Resolve just the clicked complex. Never substitute a neighbor's shape. */
export async function catalogBoundaryRecordForSelection(id: string, [lat,lng]: [number,number]): Promise<CatalogBoundary | undefined> {
  try {
    const canonical = await canonicalAptMapId(id);
    const index = await catalogBoundaryIndex();
    const correction = index.correctedParcels?.[canonical];
    if (correction?.[1] === null) return;
    const [y,x] = correction?.[1] ?? index.aliasPoints?.[canonical] ?? [lat,lng];
    const view: CatalogBounds = [y-.004,x-.004,y+.004,x+.004];
    const [row] = await catalogBoundaries(view, canonical);
    return row?.[4]?.length ? row : undefined;
  } catch { return undefined; }
}


/** Marker inventory is broader than the boundary inventory; never invent outlines for points. */
export async function aptCatalogMapMarkers(bounds:CatalogBounds): Promise<CatalogBoundary[]> {
  if (!catalogBoundaryTileIds(bounds).length) return [];
  const [boundaries,inventory]=await Promise.all([
    catalogBoundaries(bounds).catch(()=>[]),readVerifiedCatalogPoints().catch(()=>undefined),
  ]);
  const ids=new Set(boundaries.map(row=>row[0]));
  const [south,west,north,east]=bounds;
  const points:CatalogBoundary[]=[];
  const verified:Record<string,CatalogVerifiedPoint> = inventory?.points ?? {};
  for(const [id,[name,lat,lng,rental,,,outline,outlineSource]] of Object.entries(verified)) {
    if(ids.has(id) || lat<south || lat>north || lng<west || lng>east) continue;
    points.push([id,name,[lat,lng],[lat,lng,lat,lng],outline ?? [],outline?.length ? outlineSource ?? 'vworld' : undefined,rental]);
  }
  return [...boundaries,...points];
}
