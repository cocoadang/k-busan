import type { Sale } from './aptBudgetSales';

export const aptMarketHistoryCollection='apt_market_history_v1';
export const aptMarketMonthlyCollection='apt_market_snapshot_month_v1';
export const aptMarketImportSource='https://rt.molit.go.kr/pt/xls/xls.do';
export const aptMarketImportMaxJsonBytes=850_000;
export const aptMarketCatalogMonthKey=(month:string)=>`catalog-v1_${month}`;
export const aptMarketCanonicalId=/^(?:A\d{8}|catalog-[a-f0-9]{24})$/;
const aId=/^A\d{8}$/;
type Source = {id:string; officialAptId?:string|null; officialSince:string; officialThrough:string; rows:Sale[]; cancelledKeys?:string[]; source:string};
type Stored = {salesJson?:unknown; cancelledKeys?:unknown; officialFrom?:unknown; officialTo?:unknown; historySource?:unknown; verifiedOfficialSources?:unknown; aptMarketCanonicalId?:unknown};
type Month = {month:string; salesJson?:unknown; cancelledJson?:unknown; importSchema?:unknown};
type AliasMap=Readonly<Record<string,string>>;

const date=(s:unknown):s is string=>typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s+'T00:00:00Z')) && new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const off=(s:unknown)=>{if(typeof s==='string' && !date(s))throw Error('APT_MARKET_INVALID_DATE');return typeof s==='string'?s:undefined;};
const defend=(p:unknown)=>{if(!Array.isArray(p) || p.length!==4 || !date(p[0]) ||
    typeof p[1]!=='number' || !Number.isFinite(p[1]) || p[1]<=0 ||
    !Number.isSafeInteger(p[2]) || p[2]<=0 || !Number.isSafeInteger(p[3]))throw Error('APT_MARKET_INVALID_SALE');return p as Sale;};
const arr=(v:unknown)=>v===undefined ? [] : (Array.isArray(v) ? v : (()=>{throw Error('APT_MARKET_INVALID_ARRAY')})());
const parse=(v:unknown)=>v===undefined ? undefined : (typeof v==='string' ? JSON.parse(v) : (()=>{throw Error('APT_MARKET_INVALID_JSON')})());
const rejectKey=(k:unknown)=>{
  if(typeof k!=='string')throw Error('APT_MARKET_INVALID_CANCEL_KEY');
  const fields=k.split('|');
  const key=defend([fields[0],...fields.slice(1).map(Number)]).join('|');
  if(fields.some(x=>!x.trim()))throw Error('APT_MARKET_INVALID_CANCEL_KEY');
  return key;
};
const safe=(body:unknown)=>{if(Buffer.byteLength(JSON.stringify(body))>aptMarketImportMaxJsonBytes)throw Error('APT_MARKET_DOC_TOO_LARGE');};
const match=(x:string)=>{if(!aptMarketCanonicalId.test(x))throw Error('APT_MARKET_INVALID_ID');};
const monthOf=(d:string)=>d.slice(0,7).replace('-','');
const fromArray=(x:unknown,validate:(i:unknown)=>Sale)=>arr(x).map(validate);
function monthMap<T>(raw:unknown,validate:(elem:unknown)=>T) {
  const value=parse(raw);
  if(value===undefined)return new Map<string,T[]>();
  if(!value || typeof value!=='object' || Array.isArray(value))throw Error('APT_MARKET_INVALID_MONTH');
  return new Map(Object.entries(value).map(([id,rows])=>{match(id);return [id,arr(rows).map(validate)];}));
}
const encode=<T>(map:Map<string,T[]>)=>JSON.stringify(Object.fromEntries([...map.entries()].sort(([a],[b])=>a.localeCompare(b))));
const byDate=(a:Sale,b:Sale)=>a[0].localeCompare(b[0])||a[1]-b[1]||a[2]-b[2]||a[3]-b[3];

export function canonicalAptMarketArchive(sources:Source[],aliases:AliasMap) {
  const ids=new Map<string,Source>();
  const aliasMap=new Map<string,string>();
  for(const source of sources){
    match(source.id);
    const alias=Object.hasOwn(aliases,source.id)?aliases[source.id]:undefined;
    if(alias && source.officialAptId && alias!==source.officialAptId)throw Error('APT_MARKET_ALIAS_CONFLICT');
    const id=alias ?? source.officialAptId ?? source.id;
    if(id!==source.id && (!source.id.startsWith('catalog-') || !aId.test(id)))throw Error('APT_MARKET_ALIAS_CONFLICT');
    if(ids.has(id))throw Error('APT_MARKET_SOURCE_ID_COLLISION');
    if(source.source!==aptMarketImportSource || !date(source.officialSince) || !date(source.officialThrough)
      || source.officialSince>source.officialThrough)throw Error('APT_MARKET_SOURCE_UNVERIFIED');
    const rows=fromArray(source.rows,defend);
    const cancellations=arr(source.cancelledKeys).map(rejectKey);
    if([...rows.map(row=>row[0]),...cancellations.map(key=>key.slice(0,10))].some(d=>d<source.officialSince||d>source.officialThrough))
      throw Error('APT_MARKET_SOURCE_OUTSIDE_COVERAGE');
    ids.set(id,{...source,rows,cancelledKeys:cancellations});
    if(id!==source.id)aliasMap.set(source.id,id);
  }
  return {ids,aliasMap};
}

// Read-only projector for already stored legacy snapshots/district reports. Only exact IDs.
export function projectAptMarketStoredRows(reports:Iterable<Pick<Month,'salesJson'|'cancelledJson'>>,ids:ReadonlySet<string>) {
  const existingRows=new Map<string,Sale[]>();
  const existingCancel=new Map<string,string[]>();
  for(const report of reports) {
    for(const [id,rows]of monthMap(report.salesJson,defend))if(ids.has(id))
      existingRows.set(id,[...(existingRows.get(id)??[]),...rows]);
    for(const [id,cancels]of monthMap(report.cancelledJson,rejectKey))if(ids.has(id))
      existingCancel.set(id,[...(existingCancel.get(id)??[]),...cancels]);
  }
  return new Map([...ids].map(id=>[id,{
    salesJson:JSON.stringify(existingRows.get(id)??[]),cancelledKeys:existingCancel.get(id)??[],
  }]));
}

export function buildAptMarketArchivePlan(
  input:ReturnType<typeof canonicalAptMarketArchive>,
  current:Map<string,Stored>,
  existingMonths:Map<string,Month>,
  preservedReports:Map<string,Stored>=new Map(),
) {
  const histories=new Map<string,Record<string,unknown>>();
  const groups=new Map<string,{sales:Map<string,Sale[]>;cancelled:Map<string,string[]>}>();
  const group=(key:string)=>{
    let entry=groups.get(key);
    if(!entry){
      const stored=existingMonths.get(key);
      if(stored && (stored.month!==key || stored.importSchema!=='apt-market-catalog-v1'))throw Error('APT_MARKET_MONTH_COLLISION');
      entry={sales:monthMap(stored?.salesJson,defend),cancelled:monthMap(stored?.cancelledJson,rejectKey)};
      groups.set(key,entry);
    }
    return entry;
  };
  let existingRows=0,added=0,duplicate=0,withheld=0;
  for(const [id,source]of input.ids) {
    const old=current.get(id);
    if(old?.aptMarketCanonicalId!==undefined && old.aptMarketCanonicalId!==id)throw Error('APT_MARKET_DB_IDENTITY_CONFLICT');
    const legacy=source.id===id?undefined:current.get(source.id);
    if(legacy)throw Error('APT_MARKET_LIVE_ALIAS_COLLISION');
    const storedReports=preservedReports.get(id);
    const oldSales=[...fromArray(parse(old?.salesJson),defend),...fromArray(parse(storedReports?.salesJson),defend)];
    const oldCancel=[...arr(old?.cancelledKeys),...arr(storedReports?.cancelledKeys)].map(rejectKey);
    const allCancel=new Set([...oldCancel,...(source.cancelledKeys??[])]);
    const keys=new Map(oldSales.map(row=>[row.join('|'),row]));
    existingRows+=oldSales.length;
    for(const row of source.rows){
      const key=row.join('|');
      if(allCancel.has(key)){withheld++;continue;}
      if(keys.has(key)){duplicate++;continue;}
      keys.set(key,row);added++;
    }
    const rows=[...keys.values()].filter(row=>!allCancel.has(row.join('|'))).sort(byDate);
    const cancel=[...allCancel].sort();
    const history={
      aptMarketCanonicalId:id, salesJson:JSON.stringify(rows),cancelledKeys:cancel,
      officialFrom:[off(old?.officialFrom),source.officialSince].filter(Boolean).sort()[0],
      officialTo:[off(old?.officialTo),source.officialThrough].filter(Boolean).sort().at(-1),
      historySource:typeof old?.historySource==='string'&&old.historySource?old.historySource:source.source,
      verifiedOfficialSources:[...new Set([...arr(old?.verifiedOfficialSources).map(value=>{
        if(typeof value!=='string')throw Error('APT_MARKET_INVALID_PROVENANCE');return value;
      }),source.source])].sort(),
    };
    safe(history);
    histories.set(id,history);
    const forId=new Map<string,{sales:Sale[];cancelled:string[]}>();
    const piece=(d:string)=>{const month=monthOf(d);const p=forId.get(month)??{sales:[],cancelled:[]};forId.set(month,p);return p;};
    for(const row of rows)piece(row[0]).sales.push(row);
    for(const key of cancel)piece(key).cancelled.push(key);
    // Preserve unrelated IDs in an existing monthly shard; update only targeted canonical series.
    for(const [month,values]of forId) {
      const index=group(month);
      const oldMonthRows=index.sales.get(id) ?? [];
      const oldMonthCancelled=index.cancelled.get(id) ?? [];
      const canceled=new Set([...values.cancelled,...oldMonthCancelled]);
      index.sales.set(id,[...new Map([...oldMonthRows,...values.sales].map(row=>[row.join('|'),row])).values()]
        .filter(row=>!canceled.has(row.join('|'))).sort(byDate));
      index.cancelled.set(id,[...canceled].sort());
    }
  }
  const months=new Map([...groups.entries()].map(([month,body])=>{
    const doc={month,salesJson:encode(body.sales),cancelledJson:encode(body.cancelled),importSchema:'apt-market-catalog-v1'};
    safe(doc);
    return [month,doc] as const;
  }));
  return {histories,months,stats:{identities:histories.size,aliases:input.aliasMap.size,months:months.size,existingRows,added,duplicate,withheld}};
}
