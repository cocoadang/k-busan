import type { Firestore } from '@google-cloud/firestore';
import type { Sale } from './aptBudgetSales';
import { aptMarketCanonicalId, aptMarketHistoryCollection } from './aptMarketImportPlan';

export type SavedCatalogEntry = {
  id:string; catalogId:string; name:string; address:string; homes:number;
  coordinates:[number,number]; approvalDate?:string|null; marketOnly:true; grades:[]; district:string; dong:string; region:string;
};
export type SavedCatalogIndex = {directory:SavedCatalogEntry[]; aliases:Record<string,string>};
const path='apt_search_v1/catalog_market_index';
const schema='apt-market-catalog-v1';
const legacyId=/^catalog-[a-f0-9]{24}$/;
const productionId=/^A\d{8}$/;
const cache=new WeakMap<Firestore,{until:number;promise:Promise<SavedCatalogIndex|null>}>();

// No migrated read until the importer has completed transactional readback.
export function parseReadyAptCatalogIndex(value:Record<string,unknown>|undefined):SavedCatalogIndex|null {
  if(!value || value.status!=='READY')return null;
  if(value.schema!==schema || typeof value.directoryJson!=='string' || typeof value.aliasesJson!=='string' ||
     typeof value.archiveSha256!=='string' || !/^[a-f0-9]{64}$/.test(value.archiveSha256))throw Error('APT_MARKET_INDEX_INVALID');
  const rows:unknown=JSON.parse(value.directoryJson);
  const aliases:unknown=JSON.parse(value.aliasesJson);
  if(!Array.isArray(rows) || !aliases || typeof aliases!=='object' || Array.isArray(aliases) ||
      rows.length<1 || rows.length!==value.identityCount || typeof value.historyCount!=='number' || !Number.isSafeInteger(value.historyCount) || rows.length>value.historyCount)throw Error('APT_MARKET_INDEX_INVALID');
  const known=new Set<string>();
  for(const row of rows){
    if(!row || typeof row.id!=='string' || !aptMarketCanonicalId.test(row.id) ||
        typeof row.catalogId!=='string' || !aptMarketCanonicalId.test(row.catalogId) ||
        typeof row.name!=='string' || !row.name.trim() || typeof row.address!=='string' || !row.address.trim() ||
        typeof row.homes!=='number' || !Number.isSafeInteger(row.homes) || row.homes<=0 ||
        !Array.isArray(row.coordinates) || row.coordinates.length!==2 || !row.coordinates.every(Number.isFinite) ||
        row.coordinates[0]<33 || row.coordinates[0]>39 || row.coordinates[1]<124 || row.coordinates[1]>132 ||
        row.marketOnly!==true || !Array.isArray(row.grades) || row.grades.length!==0 || known.has(row.id))
      throw Error('APT_MARKET_INDEX_ROW_INVALID');
    known.add(row.id);
  }
  for(const [from,to] of Object.entries(aliases)){
    if(!legacyId.test(from) || typeof to!=='string' || !productionId.test(to) || !known.has(to) ||
      !rows.some(row=>row.id===to && row.catalogId===from))throw Error('APT_MARKET_INDEX_ALIAS_INVALID');
  }
  if(rows.some(row=>row.id!==row.catalogId && (aliases as Record<string,string>)[row.catalogId]!==row.id))
    throw Error('APT_MARKET_INDEX_ALIAS_INVALID');
  return {directory:rows as SavedCatalogEntry[],aliases:aliases as Record<string,string>};
}
export function readReadyAptCatalogIndex(db:Firestore,now=Date.now()){
  let v=cache.get(db);
  if(!v||v.until<=now){
    const promise=db.doc(path).get().then(s=>parseReadyAptCatalogIndex(s.data()));
    v={until:now+60_000,promise}; cache.set(db,v);
    void promise.catch(()=>{if(cache.get(db)?.promise===promise)cache.delete(db);});
  }
  return v.promise;
}
export const canonicalSavedCatalogId=(index:SavedCatalogIndex|null,id:string)=>index?.aliases[id]??id;

export async function readSavedCatalogHistory(db:Firestore,id:string){
  const value=(await db.collection(aptMarketHistoryCollection).doc(id).get()).data();
  if(!value || value.aptMarketCanonicalId!==id || typeof value.salesJson!=='string' || !Array.isArray(value.cancelledKeys))
    throw Error('APT_MARKET_CATALOG_HISTORY_NOT_READY');
  const cancellations=new Set<string>(value.cancelledKeys);
  const rows:unknown=JSON.parse(value.salesJson);
  if(!Array.isArray(rows))throw Error('APT_MARKET_CATALOG_HISTORY_INVALID');
  const sales=new Map<string,Sale>();
  for(const row of rows){
    if(!Array.isArray(row) || row.length!==4 || !/^\d{4}-\d{2}-\d{2}$/.test(row[0]) ||
        !Number.isFinite(row[1]) || row[1]<=0 || !Number.isSafeInteger(row[2]) || row[2]<=0 || !Number.isSafeInteger(row[3]))
      throw Error('APT_MARKET_CATALOG_SALE_INVALID');
    const key=row.join('|');
    if(!cancellations.has(key))sales.set(key,row as Sale);
  }
  const asks:unknown=typeof value.asksJson==='string'?JSON.parse(value.asksJson):[];
  return {rows:[...sales.values()],completeMonths:[],asks:Array.isArray(asks)?asks:[],
    historySource:value.historySource??null,officialThrough:value.officialTo??null,officialSince:value.officialFrom??null};
}
