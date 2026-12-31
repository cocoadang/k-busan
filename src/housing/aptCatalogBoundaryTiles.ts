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
  }).then(inventory=>{
    if (!inventory?.points || typeof inventory.points !== 'object' || Array.isArray(inventory.points)) {
      throw Error('APT_VERIFIED_POINTS_INVALID');
    }
    return inventory;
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
type Index = CatalogBoundaryIndex & {packSizes:Map<number,number>};
const paths = new Map<string, Promise<CatalogBoundary[]>>();
const decodedKeys = new Set<string>();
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
    return r.json() as Promise<CatalogBoundaryIndex>;
  }).then(index=>{
    if (!index?.tiles || typeof index.tiles !== 'object' || Array.isArray(index.tiles)) throw Error('APT_CATALOG_INDEX_INVALID');
    const packSizes=new Map<number,number>();
    for (const layer of [index.tiles,index.extra,index.precision,index.renumbered,index.officialCoordinates]) {
      for (const [pack,start,length] of Object.values(layer ?? {})) {
        packSizes.set(pack,Math.max(packSizes.get(pack) ?? 0,start+length));
      }
    }
    return {...index,packSizes};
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

type PackRange = {pack:number; start:number; end:number; skipped:number; tiles:Tile[]};
const tileKey = ([pack,start,length]:Tile) => `${pack}_${start}_${length}`;

/** End offsets are exclusive. Only small supplemental packs may bridge short gaps. */
function missingRanges(tiles:Tile[], packSizes:Map<number,number>):PackRange[] {
  const missing=new Map<string,Tile>();
  for(const tile of tiles) {
    const key=tileKey(tile);
    if(!paths.has(key)) missing.set(key,tile);
  }
  const ranges:PackRange[]=[];
  for(const tile of [...missing.values()].sort((a,b)=>a[0]-b[0] || a[1]-b[1])) {
    const [pack,start,length]=tile;
    const end=start+length;
    const last=ranges.at(-1);
    const budget=(packSizes.get(pack) ?? Infinity)<=48*1024 ? 5*1024 : 0;
    if(last && last.pack===pack && start>=last.end && end-last.start<=128*1024 &&
        last.skipped+start-last.end<=budget) {
      last.skipped+=start-last.end;
      last.end=end;
      last.tiles.push(tile);
    } else ranges.push({pack,start,end,skipped:0,tiles:[tile]});
  }
  return ranges;
}

async function readRange({pack,start,end}:PackRange, packSize:number):Promise<Uint8Array> {
  const cached=fullPacks.get(pack);
  if(cached) return new Uint8Array(cached,start,end-start);
  const response=await fetch('/apt-catalog-outlines/20261208/'+pack+'.pack',{
    headers:{Range:`bytes=${start}-${end-1}`},signal:AbortSignal.timeout(10_000),
  });
  if(!response.body || (response.status!==206 && response.status!==200)) throw Error('APT_CATALOG_OUTLINE_TILE_UNAVAILABLE');
  const file=await response.arrayBuffer();
  if(response.status===206) {
    const header=response.headers.get('Content-Range');
    const match=header?.match(/^bytes (\d+)-(\d+)\/(\d+|\*)$/i);
    if(file.byteLength!==end-start || (header!==null && (!match || Number(match[1])!==start ||
        Number(match[2])!==end-1 || (match[3]!=='*' && Number(match[3])<packSize)))) throw Error('APT_OUTLINE_TILE_PARTIAL');
    return new Uint8Array(file);
  }
  // Some dev servers and intermediate caches ignore Range and send the entire pack.
  if(file.byteLength<packSize) throw Error('APT_OUTLINE_TILE_PARTIAL');
  fullPacks.set(pack,file);
  return new Uint8Array(file,start,end-start);
}

function loadTiles(tiles:Tile[], packSizes:Map<number,number>) {
  for(const range of missingRanges(tiles,packSizes)) {
    const load=readRange(range,packSizes.get(range.pack)!);
    for(const tile of range.tiles) {
      const [pack,start,length]=tile;
      const key=tileKey(tile);
      const result=load.then(async bytes=>{
        const offset=start-range.start;
        const portion=bytes.slice(offset,offset+length);
        if(portion.length!==length) throw Error('APT_OUTLINE_TILE_PARTIAL');
        try {
          const stream=new Blob([portion]).stream().pipeThrough(new DecompressionStream('gzip'));
          return await new Response(stream).json() as CatalogBoundary[];
        } catch (error) {
          if(fullPacks.get(pack)===bytes.buffer) fullPacks.delete(pack);
          throw error;
        }
      }).then(rows=>{
        // Keep pending requests shared even when rapid pans exceed the decoded cache limit.
        decodedKeys.add(key);
        if(decodedKeys.size>28) {
          const oldest=decodedKeys.values().next().value!;
          decodedKeys.delete(oldest);
          paths.delete(oldest);
        }
        return rows;
      }).catch(error=>{paths.delete(key);throw error;});
      paths.set(key,result);
    }
  }
  // Preserve layer precedence regardless of download order.
  return Promise.all(tiles.map(tile=>paths.get(tileKey(tile))!));
}

export async function catalogBoundaries(bounds: CatalogBounds, exactId?: string): Promise<CatalogBoundary[]> {
  const keys = catalogBoundaryTileIds(bounds);
  if (!keys.length) return [];
  const index = await catalogBoundaryIndex();
  const descriptors=keys.flatMap(key=>[index.tiles[key],index.extra?.[key],index.precision?.[key],index.renumbered?.[key],index.officialCoordinates?.[key]].filter((t): t is Tile=>!!t));
  const parts=await loadTiles(descriptors,index.packSizes);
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
export async function aptCatalogMapMarkers(bounds:CatalogBounds, onIncomplete?: () => void): Promise<CatalogBoundary[]> {
  if (!catalogBoundaryTileIds(bounds).length) return [];
  // Keep usable layers. Repeating this lookup only fetches failed resources:
  // successful points, the index and decoded tile ranges are cached separately.
  const [outlines,inventory]=await Promise.allSettled([catalogBoundaries(bounds),readVerifiedCatalogPoints()]);
  if (outlines.status==='rejected' || inventory.status==='rejected') onIncomplete?.();
  const boundaries=outlines.status==='fulfilled' ? outlines.value : [];
  const ids=new Set(boundaries.map(row=>row[0]));
  const [south,west,north,east]=bounds;
  const points:CatalogBoundary[]=[];
  const verified:Record<string,CatalogVerifiedPoint> = inventory.status==='fulfilled' ? inventory.value.points : {};
  for(const [id,[name,lat,lng,rental,,,outline,outlineSource]] of Object.entries(verified)) {
    if(ids.has(id) || lat<south || lat>north || lng<west || lng>east) continue;
    points.push([id,name,[lat,lng],[lat,lng,lat,lng],outline ?? [],outline?.length ? outlineSource ?? 'vworld' : undefined,rental]);
  }
  return [...boundaries,...points];
}
