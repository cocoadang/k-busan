import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Firestore, type DocumentSnapshot, type Transaction } from '@google-cloud/firestore';
import {
  aptMarketCanonicalId,aptMarketCatalogMonthKey,aptMarketHistoryCollection,aptMarketImportMaxJsonBytes,
  aptMarketImportSource,aptMarketMonthlyCollection,buildAptMarketArchivePlan,canonicalAptMarketArchive,projectAptMarketStoredRows,
} from '../src/housing/aptMarketImportPlan';
import type { Sale } from '../src/housing/aptBudgetSales';

const manifestPath='apt_search_v1/catalog_market_index';
const schema='apt-market-catalog-v1';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v && typeof v==='object'
  ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])) : v;
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(stable(v))).digest('hex');
const size=(v:unknown)=>Buffer.byteLength(JSON.stringify(v));
type ArchiveRow={name:string;address:string;homes:number;coordinates:[number,number];approvalDate?:string|null;
  officialSince:string;officialThrough:string;officialAptId?:string|null;outline?:unknown;rows:Sale[]};
const newIndex=()=>{
  const root='src/housing/apt-map-outlines';
  const parts=readdirSync(root).filter(p=>/^market-official-dec08-\d\d\.json$/.test(p)).sort();
  if(parts.length!==18)throw Error('APT_MARKET_SOURCE_SHARD_COUNT');
  const directory=new Map<string,ArchiveRow>();
  for(const part of parts) for(const [id,row]of Object.entries(read(resolve(root,part)) as Record<string,ArchiveRow>)){
    if(directory.has(id))throw Error('APT_MARKET_DUPLICATE_SOURCE_ID');
    if(!id.startsWith('catalog-') || !aptMarketCanonicalId.test(id) || typeof row.name!=='string' || !row.name ||
      typeof row.address!=='string' || !row.address || !Number.isSafeInteger(row.homes) || row.homes<=0 ||
      !Array.isArray(row.coordinates) || row.coordinates.length!==2 ||
      !row.coordinates.every(Number.isFinite) || row.coordinates[0]<33 || row.coordinates[0]>39 ||
      row.coordinates[1]<124 || row.coordinates[1]>132)throw Error('APT_MARKET_INVALID_CATALOG_METADATA');
    directory.set(id,row);
  }
  if(directory.size!==114)throw Error('APT_MARKET_SOURCE_DIRECTORY_COUNT');
  const supplemented=read('src/housing/aptIndeogwonTheFirstSales.json');
  if(supplemented.id!=='A43770703' || supplemented.source!==aptMarketImportSource)throw Error('APT_MARKET_INVALID_PRIMARY_SOURCE');
  const repairs=read('ops/data/apt-verified-two-molit-aliases-20261209.json').sources;
  if(!Array.isArray(repairs) || repairs.length!==2 ||
    repairs.map(r=>r.id).sort().join(',')!=='A42270608,A42375506')throw Error('APT_MARKET_UNVERIFIED_REPAIR_SCOPE');
  const sources=canonicalAptMarketArchive([
    ...[...directory].map(([id,row])=>({...row,id,source:aptMarketImportSource})),
    supplemented,...repairs,
  ],read('public/apt-catalog-outlines/20261208/index.json').aliases??{});
  const data=[...directory].map(([catalogId,row])=>({
    id:sources.aliasMap.get(catalogId)??catalogId,catalogId,name:row.name,address:row.address,
    homes:row.homes,coordinates:row.coordinates,approvalDate:row.approvalDate??null,
    // Geometry is already maintained and read through canonical map-boundary assets; keep this index small.
    marketOnly:true,grades:[],district:'',dong:'',region:'',
  }));
  return {sources,directory:data,sha256:sha([...sources.ids].map(([id,x])=>({
    id,sourceId:x.id,rows:x.rows,cancelledKeys:x.cancelledKeys,since:x.officialSince,through:x.officialThrough,
  })))};
};
const cli=process.argv.slice(2);
if(cli.some(x=>x!=='--preview-db' && !/^--apply=[a-f0-9]{64}$/.test(x)))throw Error('APT_MARKET_IMPORT_INVALID_ARGUMENT');
const apply=cli.find(x=>x.startsWith('--apply='))?.slice(8);
const preview=cli.includes('--preview-db');
if(cli.length>1)throw Error('APT_MARKET_IMPORT_EXCLUSIVE_MODE');
const archive=newIndex();

const monthKeysFromPlan = (history:ReturnType<typeof buildAptMarketArchivePlan>)=>[...history.months.keys()].sort();
function indexFor(plan:ReturnType<typeof buildAptMarketArchivePlan>) {
  return {status:'READY',schema,archiveSha256:archive.sha256,directoryJson:JSON.stringify(archive.directory),
    aliasesJson:JSON.stringify(Object.fromEntries(archive.sources.aliasMap)), identityCount:archive.directory.length,
    historyCount:plan.histories.size,monthCount:plan.months.size};
}
function checks(plan:ReturnType<typeof buildAptMarketArchivePlan>) {
  const index=indexFor(plan);
  const docs=[...plan.histories.values(),...plan.months.values(),index];
  const largestProjectedDocument=Math.max(...docs.map(size));
  if(largestProjectedDocument>aptMarketImportMaxJsonBytes)throw Error('APT_MARKET_DOC_TOO_LARGE');
  return {largestProjectedDocument,planSha256:sha({index,history:[...plan.histories],months:[...plan.months]})};
}
const report=(plan:ReturnType<typeof buildAptMarketArchivePlan>,mode:string,extra:Record<string,unknown>={})=>
  console.log(JSON.stringify({mode,archiveSha256:archive.sha256,...plan.stats,...checks(plan),...extra},null,2));

async function main() {
  if(!preview && !apply) {
    report(buildAptMarketArchivePlan(archive.sources,new Map(),new Map()),'offline-dry-run');
    return;
  }
  const project=process.env.APT_FIRESTORE_PROJECT||'busan-redevelopment';
  const database=process.env.APT_FIRESTORE_DATABASE||'apt-data';
  if(database!=='apt-data')throw Error('APT_MARKET_WRONG_DATABASE');
  const db=new Firestore({projectId:project,databaseId:database});
  const historyRef=(id:string)=>db.collection(aptMarketHistoryCollection).doc(id);
  const monthRef=(month:string)=>db.collection(aptMarketMonthlyCollection).doc(aptMarketCatalogMonthKey(month));
  const manifest=db.doc(manifestPath);
  const ids=[...new Set([...archive.sources.ids.keys(),...archive.sources.aliasMap.keys()])].sort();
  const readPlan=async(tx:Transaction)=>{
    const snaps=await tx.getAll(...ids.map(historyRef));
    const existingHistory=new Map(snaps.filter(x=>x.exists).map(x=>[x.id,x.data()!]));
    const base=buildAptMarketArchivePlan(archive.sources,existingHistory,new Map());
    const sourceMonths=monthKeysFromPlan(base);
    const districts=['11650','11680','41430']; // Exact canonical aliases and 인덕원더퍼스트.
    const stored=await tx.getAll(...sourceMonths.flatMap(month=>[
      db.collection(aptMarketMonthlyCollection).doc(month),
      ...districts.map(district=>db.collection('apt_sales_district_month_v1').doc(district+'_'+month)),
    ]));
    const activeIds = new Set(archive.sources.ids.keys());
    const preserved = projectAptMarketStoredRows(stored.flatMap(doc=>doc.exists?[doc.data()!]:[]),activeIds);
    const combined=buildAptMarketArchivePlan(archive.sources,existingHistory,new Map(),preserved);
    const monthKeys=monthKeysFromPlan(combined);
    const oldMonths=await tx.getAll(...monthKeys.map(monthRef));
    const existingMonths=new Map(oldMonths.flatMap((doc,i)=>doc.exists?[[monthKeys[i],doc.data()! as {month:string;salesJson?:unknown;cancelledJson?:unknown;importSchema?:unknown}] as const]:[]));
    const fullPreserved=projectAptMarketStoredRows([
      ...stored.flatMap(doc=>doc.exists?[doc.data()!]:[]),...existingMonths.values(),
    ],activeIds);
    const plan=buildAptMarketArchivePlan(archive.sources,existingHistory,existingMonths,fullPreserved);
    if(JSON.stringify(monthKeysFromPlan(plan))!==JSON.stringify(monthKeys))
      throw Error('APT_MARKET_INDEX_MONTH_MISMATCH');
    const targets=[...plan.histories].map(([id,body])=>({ref:historyRef(id),existing:existingHistory.get(id),body}))
      .concat([...plan.months].map(([month,body])=>({ref:monthRef(month),existing:existingMonths.get(month),body})));
    return {plan,targets,monthKeys};
  };
  const matching=(document:DocumentSnapshot,body:Record<string,unknown>) =>
    document.exists && sha(Object.fromEntries(Object.keys(body).map(key=>[key,document.get(key)])))===sha(body);
  try {
    if(preview) {
      const {plan}=await db.runTransaction(readPlan,{readOnly:true});
      report(plan,'db-preview',{project,database});
      return;
    }
    const approved=await db.runTransaction(async tx=>{
      const {plan,targets}=await readPlan(tx);
      if(checks(plan).planSha256!==apply)throw Error('APT_MARKET_PREVIEW_CHANGED');
      for(const {ref,existing,body}of targets) {
        const joined={...existing,...body};
        // Old asks and other schema data are neither overwritten nor included in the release index.
        if(size(joined)>aptMarketImportMaxJsonBytes)throw Error('APT_MARKET_DOC_TOO_LARGE');
        if(!existing || sha(joined)!==sha(existing))tx.set(ref,body,{merge:true});
      }
      return plan;
    });
    await db.runTransaction(async tx=>{
      const targets=[...approved.histories].map(([id,body])=>({ref:historyRef(id),body}))
        .concat([...approved.months].map(([month,body])=>({ref:monthRef(month),body})));
      const actual=await tx.getAll(...targets.map(x=>x.ref),manifest);
      if(targets.some((item,i)=>!matching(actual[i],item.body)))throw Error('APT_MARKET_READBACK_MISMATCH');
      const index=indexFor(approved);
      if(!matching(actual.at(-1)!,index))tx.set(manifest,index,{merge:true});
    });
    report(approved,'applied-and-verified',{project,database});
  } finally { await db.terminate(); }
}

main().catch(error=>{console.error(error instanceof Error?error.message:'APT_MARKET_IMPORT_FAILED');process.exitCode=1;});
