import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { aptVerifiedPointPath, catalogBoundaryCoverage, type CatalogBoundary,
  type CatalogBoundaryIndex, type CatalogVerifiedPoint } from './aptCatalogBoundaryTiles';
import type { AptCatalogFacts } from './aptCatalogFacts';
import type { AptCatalogMapExtras } from './aptCatalogMapDetails';
import type { AptHexAccess } from './aptHexAccess';
import type { AptOutline, AptOutlineSource } from './aptComplexOutline';
import { aptCatalogTerrainGrade, aptReviewedTerrainGrade } from './aptCatalogTerrain';
import { readAptLocationScore, type AptLocationGrade } from './aptLocationScores';
import { aptBrandNameGrade } from './aptBrandNameGrade';
import { aptMapRadar } from './aptMapRadar';
import { mixedTenureHouseholds, mixedTenureOwnershipId } from './aptMixedTenure';
import { aptCatalogMarketDirectory } from './aptOfficialTierMarket';
import { aptOfficialComplexFacts } from './aptOfficialComplexFacts';
import { aptRoadAddressFields } from './aptRoadAddressEvidence';
import { aptParcelCorrectionAddress } from './aptRoadAddress';
import { reviewedCatalogSchoolGrade } from './aptCatalogSchoolCoverage';
import { applyAptSchoolAssignmentReview } from './aptSchoolAssignmentReview';
import { applyAptSchoolCrossingReview } from './aptSchoolCrossingReview';
import { reviewedCatalogStationGrade } from './aptCatalogStationCoverage';
import { reviewedCatalogTerrainGrade } from './aptReviewedCatalogTerrain';
import addressCoverage from './aptCatalogAddressCoverage.json';
import tierAddressCoverage from './aptCatalogTierAddressCoverage.json';
import seoulAddressCoverage from './aptCatalogSeoulAddressCoverage.json';
import rechecked from './aptCatalogRecheckedAddressCoverage.json';
import parcelReview from './aptCatalogParcelAddressCoverage.json';

// The production container only ships dist. All of these files are from the
// same build as the browser tiles. No upstream requests run on the search path.
function asset(file: string) {
  return readFileSync(join(existsSync('public/apt-catalog-facts') ? 'public' : 'dist', file));
}
function data<T>(file: string): T {
  return JSON.parse(asset(file).toString('utf8'));
}
function shards<T>(directory: string): Record<string,T> {
  return Object.assign({}, ...Array.from('0123456789abcdef', key => data(directory+'/'+key+'.json')));
}

let terrain: Record<string,unknown> | undefined;
export function completeAptGrades(id: string, scores: AptLocationGrade[]): AptLocationGrade[] {
  const grades = scores.slice();
  const missing = (axis: number) => readAptLocationScore(grades[axis]) === null;
  if (missing(1)) grades[1] = reviewedCatalogStationGrade(id) ?? grades[1];
  if (missing(4)) {
    terrain ??= { ...data<Record<string,unknown>>('apt-catalog-terrain/seoul-survey-dec09-supplement.json'),
      ...data<Record<string,unknown>>('apt-catalog-terrain/seoul-survey-v1.json') };
    grades[4] = aptReviewedTerrainGrade(id) ?? aptCatalogTerrainGrade(terrain[id])
      ?? reviewedCatalogTerrainGrade(id) ?? grades[4];
  }
  if (missing(5)) grades[5] = reviewedCatalogSchoolGrade(id) ?? grades[5];
  // A newly located complex can be searched before terrain is surveyed.
  // Never assign it a zero or override a later measurement.
  if (missing(4) && Object.hasOwn(parcelReview, id)) {
    grades[4] = {grade:null, score:null, label:'평지 점수 산정 대기', pending:'평지 점수 산정 대기'};
  }
  const assigned = applyAptSchoolAssignmentReview(id, grades);
  return applyAptSchoolCrossingReview(id, assigned, grades[5]);
}

type Point = [number,number];
type InventoryRow = {coordinates: Point; rental: boolean};
type VerifiedAddress = {name:string; registeredBuilder?:string;
  locality?:{region:string; district:string; dong:string}; address:string; originalAddress:string; roadAddress?:string;
  coordinates:Point; source:string; addressSource?:string; homes:number; approvalDate:string; officialId?:string;
  outline?:AptOutline; outlineSource?:AptOutlineSource; outlineReference?:string; rental?:boolean; rentalHomes?:number};
const verified = {...addressCoverage,...tierAddressCoverage,...seoulAddressCoverage,...rechecked,...parcelReview} as unknown as Partial<Record<string,VerifiedAddress>>;

// Start from the actually visible map inventory, not every historical K-apt
// fact. Aliases, withdrawn geometries and separate rental entries must not
// create duplicate homes or attach another site's transactions.
function mapInventory(index: CatalogBoundaryIndex) {
  const rows = new Map<string,InventoryRow>();
  const withdrawn = new Set(index.withdrawn);
  function add(raw: string, point: Point, rental: boolean) {
    if (withdrawn.has(raw)) return;
    const id = index.aliases?.[raw] ?? raw;
    if (!id.startsWith('catalog-') || mixedTenureOwnershipId(id) || withdrawn.has(id)) return;
    const coordinates = index.correctedParcels?.[id]?.[1] ?? index.aliasPoints?.[id] ?? point;
    rows.set(id, {coordinates,rental});
  }
  const points = data<{points:Record<string,CatalogVerifiedPoint>}>(aptVerifiedPointPath).points;
  for (const [id,[,lat,lng,rental]] of Object.entries(points)) add(id,[lat,lng],rental);
  const packs = new Map<number,Buffer>();
  for (const layer of [index.tiles,index.extra,index.precision,index.renumbered,index.officialCoordinates]) {
    if (!layer) continue;
    for (const [number,start,length] of Object.values(layer)) {
      let pack = packs.get(number);
      if (!pack) {
        pack = asset(catalogBoundaryCoverage.replace('index.json',number+'.pack'));
        packs.set(number,pack);
      }
      const tile: CatalogBoundary[] = JSON.parse(gunzipSync(pack.subarray(start,start+length)).toString('utf8'));
      for (const [id,,coordinates,,,,rental] of tile) add(id,coordinates,!!rental);
    }
  }
  for (const [id,row] of Object.entries(verified)) {
    if (row && !mixedTenureOwnershipId(id)) rows.set(id,{coordinates:row.coordinates,rental:!!row.rental});
  }
  return rows;
}

function buildCatalog(now: Date, year: number) {
  const index = data<CatalogBoundaryIndex>(catalogBoundaryCoverage);
  const locations = mapInventory(index);
  const facts = shards<AptCatalogFacts>('apt-catalog-facts/20261208');
  const extras = shards<AptCatalogMapExtras>('apt-catalog-map-details/20261208');
  const base = 'apt-hex-access/20261209';
  const access = shards<AptHexAccess>(base);
  const vacant = data<Record<string,AptHexAccess>>(base+'/vacant-axis-fill.json');
  const parcel = data<Record<string,AptHexAccess>>(base+'/parcel-reviewed-fill.json');
  const market = aptCatalogMarketDirectory(now);
  for (const row of market) locations.delete(row.id);
  const catalog = Array.from(locations, ([id,point]) => {
    const record = facts[id.slice(8)];
    if (!record) throw Error('Missing current complex facts for '+id);
    const [name,address,region,district,dong,homes,approvalDate] = record;
    const addition = verified[id];
    const corrected = index.correctedParcels?.[id]?.[0];
    const mixed = mixedTenureHouseholds(id);
    const count = mixed?.homes ?? addition?.homes ?? homes ?? 0;
    const official = aptOfficialComplexFacts(addition?.officialId ?? id);
    const rentalHomes = mixed?.rentalHomes ?? addition?.rentalHomes;
    const rentalShare = rentalHomes !== undefined ? 100*rentalHomes/count : point.rental ? 100 : official.rentalShare;
    const identity = {id,name:addition?.name ?? name,address,homes:count};
    const original = {...identity,...aptRoadAddressFields(identity)};
    return {
      ...original,region,district,dong,...addition?.locality,coordinates:point.coordinates,marketOnly:true,
      approvalDate:addition?.approvalDate ?? approvalDate, grades:[] as AptLocationGrade[],
      ...(rentalShare !== undefined ? {details:{...official,rentalShare}} : {}),
      ...(corrected ? {...aptParcelCorrectionAddress(original,corrected),originalAddress:address} : {}),
      ...(addition ? {
        address:addition.address,originalAddress:addition.originalAddress,
        ...(addition.roadAddress ? {roadAddress:addition.roadAddress,roadAddressSource:addition.addressSource ?? addition.source} : {}),
        ...(addition.outline?.length ? {outline:addition.outline,outlineSource:addition.outlineSource,
          outlineReference:addition.outlineReference} : {}),
      } : {catalogTile:true}),
    };
  });
  return [...market,...catalog].map(row => {
    const token = row.id.slice(8);
    const raw = facts[token];
    const current: AptCatalogFacts | undefined = verified[row.id] && raw
      ? [row.name,row.address,raw[2],raw[3],raw[4],row.homes,row.approvalDate] : raw;
    const scores = aptMapRadar(row, year, {facts:current, school:extras[token]?.[1], asOf:now,
      access:{...parcel[token],...vacant[token],...access[token]}});
    const builder = verified[row.id]?.registeredBuilder;
    if (builder) scores[0] = aptBrandNameGrade(row.name, builder, row.id, row.approvalDate);
    return {...row, unifiedGrades:true, grades:completeAptGrades(row.id,scores)};
  });
}

let cached: {day:string; rows:ReturnType<typeof buildCatalog>} | undefined;
export function aptUnifiedCatalogDirectory(now = new Date()) {
  const day = new Date(now.getTime()+9*3_600_000).toISOString().slice(0,10);
  if (!cached || cached.day !== day) cached = {day,rows:buildCatalog(now,Number(day.slice(0,4)))};
  return cached.rows;
}
