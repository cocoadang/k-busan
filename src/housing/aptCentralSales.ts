import { molitErrorCode, confirmMolitReachability } from './molitTransport';
import additionalReferences from './central/marketReferences.json';
import type { Firestore } from '@google-cloud/firestore';
import { centralDistricts, centralStock, projectCentralSales } from './aptCentralCatalog';
import type { Sale } from './aptBudgetSales';
import { guardAptMonth } from './aptTradeRules';

type Snapshot=typeof import('./aptRegionalSnapshot').regionalSnapshot;
type Download=(key:string,district:string,month:string)=>Promise<Record<string,string>[]>;
const collection='apt_sales_district_month_v1';
const version='regional-20261230-v12';
// This is the closed import cohort, independent of the rolling chart period.
// A January refresh must still reconcile the previous January 2024 extract.
export const archiveCohort=Array.from({length:36},(_,i)=>String(2024+Math.floor(i/12))+String(i%12+1).padStart(2,'0'));
export function historicalImportMonths(recent:string[]){
  return archiveCohort.filter(month=>!recent.includes(month));
}
// These months only had a direct sale at the corrected tower. They
// are already first-party months so they will not be in the mirror queue.
const reviewedDirectMonths=new Set(['26230_202412','26320_202505']);
const path='apt_search_v1/'+version;
type Hold={month:string;district:string;id:string;reason:string;count:number};
type Verification={review?:Hold[];requested:number;verified:number;held:number;fromMirror:number;failure?:string;checkedAt:string};
type Counts={months:number;active:number;direct:number;cancelled:number;unlinked:number};
type Receipt={byDistrict?:Record<string,Counts>;official?:Verification;reused:number;refreshIssue?:string;written:number;expected:number;active:number;unlinked:number;cancelled:number;direct:number;through:string;complete:boolean};

// The city register spans two districts for one site. Its 103/104 towers
// appear under Dongnae but belong to the same K-apt complex in Yeonje.
// Require every independent identifier. The projector still suppresses
// duplicates and checks direct deals and withdrawals in the combined feed.
export function isAsiadCrossDistrict(r:Record<string,string>) {
  return r.sggCd?.trim()==='26260' && r.umdNm?.trim()==='거제동' && r.jibun?.trim()==='1528' &&
    r.aptNm?.replace(/\s/g,'')==='아시아드코오롱하늘채' && r.buildYear?.trim()==='2019' &&
    /^(?:제\s*)?0*10[34]\s*동?$/.test(r.aptDong?.trim()??'') &&
    [84.55,84.57].some(a=>Math.abs(a-Number(r.excluUseAr))<=0.005001);
}
// The register lists two adjacent 125 m² unit sizes for Munhyeon.
// Use the official area, never a made-up average or a global wider
// tolerance. The series is pre-scoped to a single matched complex.
export function reviewedArea(id:string,previous:Sale,current:Sale) {
  const [date,area,price,floor]=previous;
  if(id!=='A60878104' || date!==current[0] || price!==current[2] || floor!==current[3])return false;
  if(!['2026-06-29|93.11|38500|22','2026-06-18|125.04|50500|22','2026-06-11|125.04|45000|17'].includes(previous.join('|')))return false;
  return Math.abs(current[1]-area)<=0.010001;
}
class Mismatch extends Error {
  constructor(readonly review:Hold[]){super('MOLIT_UNRESOLVED_REPLACEMENT');}
}
// The public extracts round the area to two decimals. A pair can be
// reconciled across feeds only for the same complex, day, price and floor.
function verifyPriorSales(json:string,sales:Record<string,Sale[]>,direct:Record<string,Sale[]>,cancelled:Record<string,string[]>,
  raw:Record<string,string>[],district:string,month:string) {
  const review:Hold[]=[];
  const previous:Record<string,Sale[]>=JSON.parse(json);
  for(const [id,values] of Object.entries(previous)){
    const available=[...sales[id]??[],...direct[id]??[],...(cancelled[id]??[]).map(key=>{
      const [date,area,price,floor]=key.split('|');
      return [date,Number(area),Number(price),Number(floor)] as Sale;
    })];
    for(const [date,area,price,floor] of values){
      const match=available.findIndex(r=>r[0]===date && r[2]===price && r[3]===floor && Math.abs(r[1]-area)<=0.005001);
      if(match>=0){available.splice(match,1);continue;}
      const corrected=available.filter(row=>reviewedArea(id,[date,area,price,floor],row));
      if(corrected.length===1 && district==='26290' && month==='202606'){
        const exactUnit=raw.filter(r=>r.aptSeq?.trim()==='26290-88' && r.umdNm?.trim()==='문현동' &&
          r.jibun?.trim()==='383-1' && r.aptNm?.replace(/\s/g,'')==='문현삼성힐타워' &&
          Number(r.dealDay)===Number(date.slice(-2)) && Number(r.floor)===floor &&
          Number(String(r.dealAmount).replace(/,/g,''))===price && Number(r.excluUseAr)===corrected[0][1]);
        if(exactUnit.length===1){available.splice(available.indexOf(corrected[0]),1);continue;}
      }
      const day=raw.filter(r=>Number(r.dealDay)===Number(date.slice(-2)) && Number(r.floor)===floor);
      const amount=day.filter(r=>Number(String(r.dealAmount).replace(/,/g,''))===price);
      const exact=amount.filter(r=>Math.abs(Number(r.excluUseAr)-area)<=0.005001);
      const reason=exact.length ? exact.some(r=>r.cdealType?.trim()==='O'||r.cdealDay?.replace(/[-\s]/g,''))?'withdrawn-unlinked':
        exact.some(r=>!r.aptDong?.trim())?'no-building':'identity':
        amount.length?(id==='A60878104'?'compare-'+area+'-'+amount.slice(0,2).map(r=>Number(r.excluUseAr)).join('-'):'area-or-id'):day.some(r=>Math.abs(Number(r.excluUseAr)-area)<=0.005001)?'price-or-id':'missing';
      const group=review.find(r=>r.id===id && r.reason===reason);
      if(group)group.count++;else review.push({id,district,month,reason,count:1});
    }
  }
  if(review.length)throw new Mismatch(review);
}

export async function saveCentralMonth(db:Firestore, download:Download,key:string,district:string,month:string,snapshot?:Snapshot,onlyMirror=false) {
  if(!centralDistricts.includes(district))throw Error('APT_UNEXPECTED_DISTRICT');
  const ref=db.collection(collection).doc(district+'_'+month);
  const saved=snapshot?.(district,month);
  const fetchedAt=saved?.checkedAt??new Date().toISOString();
  let raw=saved ? [] : await download(key,district,month);
  if(!saved && district==='26470' && raw.length){
    const other=await download(key,'26260',month);
    const shared=other.filter(isAsiadCrossDistrict).map(row=>({...row,sggCd:district}));
    raw=raw.concat(shared);
  }
  const {sales,cancelled,directCounts,directReferences,audit}=saved?.projection??
    projectCentralSales(district,month,raw);
  const payload={lawd:district,month,fetchedAt,salesJson:JSON.stringify(sales),cancelledJson:JSON.stringify(cancelled),
    directJson:'{}',directCountsJson:JSON.stringify(directCounts),
    referenceDirectJson:JSON.stringify(directReferences),unresolved:[],audit,version,
    ...(saved?{snapshotSource:saved.source,snapshotHash:saved.sourceHash,cancellationsPrefiltered:true}:{})};
  return db.runTransaction(async tx=>{
    const old=await tx.get(ref);
    if(onlyMirror && !old.exists)throw Error('MOLIT_MISSING_IMPORT');
    if(old.exists&&(old.get('fetchedAt')>=fetchedAt || ((onlyMirror||saved) && !old.get('cancellationsPrefiltered')))){
      const existing=checkedArchive(old);
      if(!existing)throw Error('APT_INVALID_EXISTING_MONTH');
      return existing.audit;
    }
    // Never drop a row from a mirror unless this exact private sale was
    // explicitly withdrawn. The source and cancellation date are in the manifest.
    if(old.exists&&saved){
      for(const field of ['salesJson','referenceDirectJson'] as const){
        const previous:Record<string,Sale[]>=JSON.parse(old.get(field));
        const next:Record<string,Sale[]>=JSON.parse(payload[field]);
        for(const [id,rows] of Object.entries(previous)){
          const keep=new Set(next[id]?.map(r=>r.join('|')));
          if(rows.some(row=>!keep.has(row.join('|')) && !(saved.reviewed &&
              field==='referenceDirectJson' && district==='26410' && month==='202608' &&
              id==='A10021202' && row.join('|')==='2026-08-21|77.75|47990|8')))throw Error('APT_SNAPSHOT_REGRESSION');
        }
      }
    }
    if(!saved && old.exists && (old.get('cancellationsPrefiltered') || reviewedDirectMonths.has(district+'_'+month)) && audit.fetched){
      verifyPriorSales(old.get('salesJson'),sales,directReferences,cancelled,raw,district,month);
    }
    // No partial page or transient empty response can erase a valid archive.
    guardAptMonth(old, audit.fetched);
    tx.set(ref,payload);
    return audit;
  });
}

type StoredMonth={get:(field:string)=>any;id:string};
const priorVersions=['sejong-daejeon-20261230-v2','sejong-daejeon-20261230-v3','sejong-daejeon-20261230-v4','regional-20261230-v5','regional-20261230-v6','regional-20261230-v7','regional-20261230-v8','regional-20261230-v9','regional-20261230-v10','regional-20261230-v11'];
// Recount the saved contracts themselves. A receipt alone, missing month,
// incorrect ID, rental sale or invalid aggregate cannot pass this check.
function checkedArchive(row:StoredMonth) {
  const audit=row.get('audit') as ReturnType<typeof projectCentralSales>['audit'];
  const district=row.get('lawd'), month=row.get('month');
  if(!audit || !centralDistricts.includes(district) || !/^20[0-9]{4}$/.test(month) || row.id!==district+'_'+month ||
    ![audit.fetched,audit.active,audit.cancelled,audit.direct,audit.unlinked].every(n=>Number.isSafeInteger(n)&&n>=0) ||
    audit.fetched<audit.active+audit.cancelled+audit.direct+audit.unlinked)return;
  if(row.get('version')!==version && !priorVersions.includes(row.get('version')))return;
  try {
    const sales:Record<string,Sale[]>=JSON.parse(row.get('salesJson'));
    let total=0;
    for(const [id,list]of Object.entries(sales)){
      if(!Object.hasOwn(centralStock,id)||centralStock[id].lawd!==district||centralStock[id].tenure==='임대'
        ||!Array.isArray(list)||new Set(list.map(r=>r.join('|'))).size!==list.length)return;
      for(const [date,area,amount,floor]of list){
        if(date.slice(0,7).replace('-','')!==month||new Date(date).toISOString().slice(0,10)!==date||
           !Number.isFinite(area)||area<=0||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(floor))return;
        total++;
      }
    }
    const counts:Record<string,number>=JSON.parse(row.get('directCountsJson'));
    if(total!==audit.active||Object.values(counts).reduce((n,v)=>n+v,0)!==audit.direct)return;
    // Only changed parcel aliases or months with private-only examples need
    // another supplier read. A later scheduled refresh also writes these fields.
    const refresh=row.get('version')===priorVersions[0] &&
      (['30140','30170'].includes(district) || Object.keys(counts).some(id=>
        Object.hasOwn(additionalReferences,id) && additionalReferences[id as keyof typeof additionalReferences].label==='아파트 직거래'));
    return {audit,refresh,mirror:row.get('cancellationsPrefiltered')===true,legacy:row.get('version')==='regional-20261230-v6'};
  }catch{return;}
}

// Single, opt-in data migration for the tagged candidate. No supplier call from a
// public route, no interval on Cloud Run, and no passwords passed to the deployer.
// The lease is shared between instances. A retry only fills uncommitted months.
export async function seedCentralArchive(db:Firestore,download:Download,key:string,months:string[],snapshot?:Snapshot,verify=false) {
  if(!key || months.length!==36)throw Error('APT_CENTRAL_SEED_CONFIGURATION');
  const ref=db.doc(path);
  const lease=Date.now();
  const won=await db.runTransaction(async tx=>{
    const state=await tx.get(ref);
    if(state.exists&&(state.get('complete')||Number(state.get('leaseUntil'))>lease))return false;
    tx.set(ref,{lease,leaseUntil:lease+660000,complete:false,expected:months.length*centralDistricts.length});
    return true;
  });
  if(!won)return;
  const jobs=months.slice().reverse().flatMap(month=>centralDistricts.map(district=>({month,district})));
  const refs=jobs.map(({month,district})=>db.collection(collection).doc(district+'_'+month));
  const previous=new Map<string,ReturnType<typeof checkedArchive>>();
  for(let i=0;i<refs.length;i+=80) {
    const records=await db.getAll(...refs.slice(i,i+80),{fieldMask:['audit','version','lawd','month','salesJson','directCountsJson','cancellationsPrefiltered']});
    for(const row of records)if(row.exists)previous.set(row.id,checkedArchive(row));
  }
  const receipt:Receipt={reused:0,written:0,expected:jobs.length,active:0,unlinked:0,direct:0,cancelled:0,through:months.at(-1)!,complete:false};
  const failed:typeof jobs=[];
  // Publish progress only for this lease. A failed migration never meets the
  // complete-month check and can be resumed without re-fetching valid data.
  async function persist(finished:boolean){
    await db.runTransaction(async tx=>{
      const state=await tx.get(ref);
      if(state.get('lease')===lease)tx.set(ref,{...receipt,lease,leaseUntil:finished?0:lease+660000,finished});
    });
  }
  async function pass(queue:typeof jobs){
    async function worker(){
      while(queue.length && Date.now()-lease<600000 && failed.length<8){
        const job=queue.shift();if(!job)return;
        const {district,month}=job;
        try {
          const old=previous.get(district+'_'+month);
          let a=old?.audit;
          const update=old?.mirror ? snapshot?.(district,month) : undefined;
          const corrected=update && (update.reviewed || (old?.legacy && update.corrected));
          if(verify && snapshot && old && !old.mirror && reviewedDirectMonths.has(district+'_'+month) && !receipt.official?.failure){
            try{a=await saveCentralMonth(db,download,key,district,month);}
            catch(error){receipt.refreshIssue??=molitErrorCode(error);}
          }else if(!old || corrected || (old.refresh && !receipt.refreshIssue && !snapshot)) {
            try { a=await saveCentralMonth(db,download,key,district,month,snapshot); }
            catch(error) {
              if(!old||corrected)throw error;
              receipt.refreshIssue=molitErrorCode(error);
            }
          }
          if(!a)throw Error('APT_MISSING_MONTH');
          if(a===old?.audit)receipt.reused++;
          const totals=receipt.byDistrict??={};
          const local=totals[district]??={months:0,active:0,direct:0,cancelled:0,unlinked:0};
          local.months++;
          for(const key of ['active','direct','cancelled','unlinked'] as const)local[key]+=a[key];
          receipt.written++;receipt.active+=a.active;receipt.unlinked+=a.unlinked;
          receipt.direct+=a.direct;receipt.cancelled+=a.cancelled;
          if(receipt.written%80===0)await persist(false).catch(()=>{});
        } catch(error) {failed.push(job); receipt.refreshIssue??=molitErrorCode(error);}
      }
    }
    await Promise.all([worker(),worker(),worker()]);
  }
  // One leased reconciliation of months still derived from public extracts.
  // Two independent district probes bound outages. Never delete valid data
  // on timeouts, authorization errors, an incomplete page or an identity gap.
  if(verify){
    const mirrors=jobs.filter(j=>previous.get(j.district+'_'+j.month)?.mirror)
      .sort((a,b)=>a.month.localeCompare(b.month));
    const progress:Verification={requested:0,verified:0,held:0,fromMirror:mirrors.length,checkedAt:new Date().toISOString()};
    receipt.official=progress;
    const first=mirrors[0],other=mirrors.find(j=>j.month===first.month&&j.district.slice(0,2)!==first.district.slice(0,2));
    if(first){
      const prefetched=new Map<string,Awaited<ReturnType<Download>>>();
      let skip='';
      try{
        const samples=await confirmMolitReachability(first.district,other?.district,lawd=>{
          progress.requested++;
          return download(key,lawd,first.month);
        });
        for(const sample of samples){
          if(sample.status==='available')prefetched.set(sample.district+'_'+first.month,sample.rows);
          else {skip=sample.district+'_'+first.month;progress.failure=sample.code;}
        }
        const queue=mirrors.filter(j=>j.district+'_'+j.month!==skip);
        let stopped=false;
        async function reconcile(){
          while(!stopped && queue.length && Date.now()-lease<495000){
            const {district,month}=queue.shift()!;
            const id=district+'_'+month;
            try{
              const audit=await saveCentralMonth(db,async (k,d,m)=>{
                const ready=prefetched.get(id);
                if(ready)return ready;
                if(d===district)progress.requested++;
                return download(k,d,m);
              },key,district,month,undefined,true);
              previous.set(id,{...previous.get(id)!,audit,mirror:false});
              progress.verified++;
            }catch(error){
              if(error instanceof Mismatch){
                const previous=progress.review??[];
                progress.review=previous.concat(error.review).slice(0,200);
              }
              const reason=molitErrorCode(error);
              if(reason==='MOLIT_UNRESOLVED_REPLACEMENT'||reason==='MOLIT_EMPTY_REPLACEMENT')progress.held++;
              else {stopped=true;progress.failure=reason;}
            }
            if((progress.verified+progress.held)%60===0)await persist(false).catch(()=>{});
          }
        }
        await Promise.all([reconcile(),reconcile()]);
      }catch(error){progress.failure=molitErrorCode(error);}
      progress.checkedAt=new Date().toISOString();
    }
  }
  // Reuse verified months first, including earlier reports which were
  // independently checked before this one-time coastal import.
  await pass(jobs);
  if(!jobs.length&&failed.length&&failed.length<8)await pass(failed.splice(0));
  receipt.reused-=receipt.official?.verified??0;
  receipt.complete=receipt.written===receipt.expected && receipt.active>0;
  await persist(true);
}
// An authenticated collection run also reconciles a bounded slice of older
// imports. No public request starts a download. Rotate held months so a bad
// match cannot starve the rest, and check the actual month again on write.
export async function resumeHistoricalImports(db:Firestore,download:Download,key:string,months:string[],now:number) {
  const state=db.doc('apt_search_v1/historical_molit_review');
  const limit=24;
  const lease=await db.runTransaction(async tx=>{
    const previous=await tx.get(state);
    if(previous.get('nextAttempt')>now || previous.get('done'))return;
    tx.set(state,{nextAttempt:now+3600_000,started:now},{merge:true});
    return {cursor:String(previous.get('cursor')??'')};
  });
  if(!lease)return;
  const pending=await db.collection(collection).where('cancellationsPrefiltered','==',true).select('month','lawd').get();
  const cohort=pending.docs.filter(d=>centralDistricts.includes(d.get('lawd')) && archiveCohort.includes(d.get('month')) &&
    d.id===d.get('lawd')+'_'+d.get('month'));
  const rows=cohort.filter(d=>months.includes(d.get('month'))).sort((a,b)=>a.id.localeCompare(b.id));
  const batch=[...rows.filter(x=>x.id>lease.cursor),...rows.filter(x=>x.id<=lease.cursor)].slice(0,limit);
  let cursor=lease.cursor,verified=0,issue='',held=0;
  const start=Date.now();
  for(const item of batch){
    if(Date.now()-start>55_000)break;
    try{
      const lawd=item.get('lawd'),month=item.get('month');
      await saveCentralMonth(db,download,key,lawd,month,undefined,true);
      verified++;
    }catch(error){
      const reason=molitErrorCode(error);
      if(reason==='MOLIT_UNRESOLVED_REPLACEMENT'||reason==='MOLIT_EMPTY_REPLACEMENT')held++;
      else {issue=reason;break;}
    }
    cursor=item.id;
  }
  const remaining=rows.length-verified;
  const remainingTotal=cohort.length-verified;
  await state.set({cursor,verified,held,remaining,remainingTotal,issue,done:remainingTotal===0,finishedAt:new Date().toISOString()},{merge:true});
  return {verified,held,remaining,issue};
}

export async function centralReceipt(db:Firestore) {
  const [doc,history]=await Promise.all([db.doc(path).get(),db.doc('apt_search_v1/historical_molit_review').get()]);
  const recovery=history.get('finishedAt') ? {remaining:history.get('remaining'),remainingTotal:history.get('remainingTotal'),held:history.get('held'),
    verified:history.get('verified'),finishedAt:history.get('finishedAt'),issue:history.get('issue')} : undefined;
  const {finished=false,reused=0,refreshIssue,official,byDistrict,written=0,expected=36*centralDistricts.length,active=0,direct=0,cancelled=0,unlinked=0,through,complete=false}=doc.data()??{};
  return {finished,official,byDistrict,recovery,written,expected,active,direct,cancelled,unlinked,through,complete,reused,refreshIssue};
}
export async function centralHistory(db:Firestore,id:string,months:string[]) {
  const entry=centralStock[id];
  const rows:Sale[]=[],referenceDirect:Sale[]=[],completeMonths:string[]=[];
  const countedMonths=new Map<string,number>();
  let excludedDirect=0,excludedCancelled=0;
  if(entry.tenure!=='임대'){
    const docs=await db.getAll(...months.map(month=>db.collection(collection).doc(entry.lawd+'_'+month)));
    for(const doc of docs){
      if(!doc.exists)continue;
      const list:Sale[]=JSON.parse(doc.get('salesJson')??'{}')[id]??[];
      const count=Number(JSON.parse(doc.get('directCountsJson')??'{}')[id]??0);
      if(count && doc.get('version')===priorVersions[0])countedMonths.set(doc.get('month'),count);
      if(count)referenceDirect.push(...(JSON.parse(doc.get('referenceDirectJson')??'{}')[id]??[]));
      excludedDirect+=count;
      excludedCancelled+=(JSON.parse(doc.get('cancelledJson')??'{}')[id]??[]).length;
      rows.push(...list);completeMonths.push(doc.get('month'));
    }
    rows.sort((a,b)=>b[0].localeCompare(a[0]));
  }
  const basis=entry.sharedContract?' · 같은 지번에서 동 번호가 확인된 거래만 반영':'';
  const reason=[excludedDirect&&'직거래 '+excludedDirect+'건',excludedCancelled&&'해제 '+excludedCancelled+'건'].filter(Boolean).join('·');
  const historySource='https://www.data.go.kr/data/15126468/openapi.do';
  const canShowReference=entry.tenure!=='임대' && !rows.length && completeMonths.length===months.length;
  // Never pass other title types, leases, old sales or direct deals to the
  // maps, peak calculations, sales chart, asking-price gaps or ranking feed.
  const example=Object.hasOwn(additionalReferences,id) ? additionalReferences[id as keyof typeof additionalReferences] : undefined;
  // Display only dated independent examples with a matching MOLIT month,
  // never a static private deal after a refresh has removed the report.
  const dated=example?.label==='아파트 직거래' ? {...example,examples:example.examples.filter(([date])=>{
    const month=String(date).slice(0,7).replace('-','');
    const count=countedMonths.get(month)??0;
    if(!count)return false;
    countedMonths.set(month,count-1);
    return true;
  })} : example;
  const reference= !canShowReference ? undefined : referenceDirect.length ? {
    label:'아파트 직거래',source:historySource,
    examples:referenceDirect.sort((a,b)=>b[0].localeCompare(a[0])||b[1]-a[1]||b[3]-a[3]||b[2]-a[2])
      .slice(0,3).map(row=>[...row,'직거래'])
  } : dated?.examples.length ? dated : undefined;
  completeMonths.sort();
  return {rows,completeMonths,excludedDirect,excludedCancelled,asks:[],historySource,reference,
    coverageSinceMonth:completeMonths[0],coverageThroughMonth:completeMonths.at(-1),lastContractDate:rows[0]?.[0]??null,
    centralStatus:entry.tenure==='임대'?'rental':!rows.length?'no-brokered-sale':undefined,
    officialSince:rows.at(-1)?.[0],officialThrough:rows[0]?.[0]??null,
    historyNote:entry.tenure==='임대'?'임대 전용 단지입니다.':(rows.length?'국토부 중개 매매 기준 · 해제·직거래 제외':'조회 기간에 확인된 아파트 중개 매매가 없습니다.'+(reason?' '+reason+' 제외':''))+basis+
    (completeMonths.length<months.length?' 일부 기간 수집 중입니다.':'')};
}
