import additionalReferences from './central/marketReferences.json';
import type { Firestore } from '@google-cloud/firestore';
import { centralDistricts, centralStock, projectCentralSales } from './aptCentralCatalog';
import type { Sale } from './aptBudgetSales';

type Download=(key:string,district:string,month:string)=>Promise<Record<string,string>[]>;
const collection='apt_sales_district_month_v1';
const version='sejong-daejeon-20261230-v3';
const path='apt_search_v1/'+version;
type Receipt={written:number;expected:number;active:number;unlinked:number;cancelled:number;direct:number;through:string;complete:boolean};

export async function saveCentralMonth(db:Firestore, download:Download,key:string,district:string,month:string) {
  if(!centralDistricts.includes(district))throw Error('APT_UNEXPECTED_DISTRICT');
  const ref=db.collection(collection).doc(district+'_'+month);
  const fetchedAt=new Date().toISOString();
  const rows=await download(key,district,month);
  const {sales,cancelled,directCounts,directReferences,audit}=projectCentralSales(district,month,rows);
  const payload={lawd:district,month,fetchedAt,salesJson:JSON.stringify(sales),cancelledJson:JSON.stringify(cancelled),
    directJson:'{}',directCountsJson:JSON.stringify(directCounts),
    referenceDirectJson:JSON.stringify(directReferences),unresolved:[],audit,version};
  await db.runTransaction(async tx=>{
    const old=await tx.get(ref);
    if(old.exists&&old.get('fetchedAt')>=fetchedAt)return;
    // No partial page or transient empty response can erase a valid archive.
    if(!rows.length&&old.exists&&old.get('audit')?.fetched>0)throw Error('MOLIT_EMPTY_REPLACEMENT');
    tx.set(ref,payload);
  });
  return audit;
}

// Single, opt-in data migration for the tagged candidate. No supplier call from a
// public route, no interval on Cloud Run, and no passwords passed to the deployer.
// The lease is shared between instances. A retry only fills uncommitted months.
export async function seedCentralArchive(db:Firestore,download:Download,key:string,months:string[]) {
  if(!key || months.length!==36)throw Error('APT_CENTRAL_SEED_CONFIGURATION');
  const ref=db.doc(path);
  const lease=Date.now();
  const won=await db.runTransaction(async tx=>{
    const state=await tx.get(ref);
    if(state.exists&&(state.get('complete')||Number(state.get('leaseUntil'))>lease))return false;
    tx.set(ref,{lease,leaseUntil:lease+360000,complete:false});
    return true;
  });
  if(!won)return;
  const jobs=months.slice().reverse().flatMap(month=>centralDistricts.map(district=>({month,district})));
  const refs=jobs.map(({month,district})=>db.collection(collection).doc(district+'_'+month));
  const previous=new Map<string,ReturnType<typeof projectCentralSales>['audit']>();
  for(let i=0;i<refs.length;i+=80) {
    const records=await db.getAll(...refs.slice(i,i+80),{fieldMask:['audit','version']});
    for(const row of records)if(row.exists&&row.get('version')===version && row.get('audit'))previous.set(row.id,row.get('audit'));
  }
  const receipt:Receipt={written:0,expected:jobs.length,active:0,unlinked:0,direct:0,cancelled:0,through:months.at(-1)!,complete:false};
  const failed:typeof jobs=[];
  async function pass(queue:typeof jobs){
    async function worker(){
      while(queue.length && Date.now()-lease<300000 && failed.length<8){
        const job=queue.shift();if(!job)return;
        const {district,month}=job;
        try {
          const a=previous.get(district+'_'+month) ?? await saveCentralMonth(db,download,key,district,month);
          receipt.written++;receipt.active+=a.active;receipt.unlinked+=a.unlinked;
          receipt.direct+=a.direct;receipt.cancelled+=a.cancelled;
        } catch {failed.push(job);}
      }
    }
    await Promise.all([worker(),worker(),worker()]);
  }
  await pass(jobs);
  if(!jobs.length&&failed.length&&failed.length<8)await pass(failed.splice(0));
  receipt.complete=receipt.written===receipt.expected && receipt.active>0;
  await db.runTransaction(async tx=>{
    const state=await tx.get(ref);
    if(state.get('lease')===lease)tx.set(ref,{...receipt,leaseUntil:0});
  });
}
export async function centralReceipt(db:Firestore) {
  const doc=await db.doc(path).get();
  const {written=0,expected=216,active=0,direct=0,cancelled=0,unlinked=0,through,complete=false}=doc.data()??{};
  return {written,expected,active,direct,cancelled,unlinked,through,complete};
}
export async function centralHistory(db:Firestore,id:string,months:string[]) {
  const entry=centralStock[id];
  const rows:Sale[]=[],referenceDirect:Sale[]=[],completeMonths:string[]=[];
  let excludedDirect=0,excludedCancelled=0;
  if(entry.tenure!=='임대'){
    const docs=await db.getAll(...months.map(month=>db.collection(collection).doc(entry.lawd+'_'+month)));
    for(const doc of docs){
      if(!doc.exists)continue;
      const list:Sale[]=JSON.parse(doc.get('salesJson')??'{}')[id]??[];
      const count=Number(JSON.parse(doc.get('directCountsJson')??'{}')[id]??0);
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
  const reference= !canShowReference ? undefined : referenceDirect.length ? {
    label:'아파트 직거래',source:historySource,
    examples:referenceDirect.sort((a,b)=>b[0].localeCompare(a[0])||b[1]-a[1]||b[3]-a[3]||b[2]-a[2])
      .slice(0,3).map(row=>[...row,'직거래'])
  } : Object.hasOwn(additionalReferences,id) ? additionalReferences[id as keyof typeof additionalReferences] : undefined;
  return {rows,completeMonths,excludedDirect,excludedCancelled,asks:[],historySource,reference,
    centralStatus:entry.tenure==='임대'?'rental':!rows.length?'no-brokered-sale':undefined,
    officialSince:rows.at(-1)?.[0],officialThrough:rows[0]?.[0]??null,
    historyNote:entry.tenure==='임대'?'임대 전용 단지입니다.':(rows.length?'국토부 중개 매매 기준 · 해제·직거래 제외':'조회 기간에 확인된 아파트 중개 매매가 없습니다.'+(reason?' '+reason+' 제외':''))+basis+
    (completeMonths.length<months.length?' 일부 기간 수집 중입니다.':'')};
}
