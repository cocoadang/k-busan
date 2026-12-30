import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {archives} from './central/contracts';
import provenance from './central/contracts/manifest.json';
import type {Sale} from './aptBudgetSales';
import {centralStock, type projectCentralSales} from './aptCentralCatalog';

type Projection=ReturnType<typeof projectCentralSales>;
type Stored=[Projection['audit'],Record<string,Sale[]>,Record<string,Sale[]>];
const cache=new Map<string,Record<string,Stored>>();
const checkedAt='2026-12-30T05:46:00.000Z';

// Only public transaction fields are retained. These prefiltered, monthly
// projections bootstrap empty months during the supplier outage. A valid
// Firestore month always wins. Scheduled updates still use the upstream API.
export function regionalSnapshot(district:string,month:string) {
  if(!Object.hasOwn(archives,district)||month<'202401'||month>'202612')return;
  let data=cache.get(district);
  if(!data){
    const packed=archives[district];
    const bytes=Buffer.from(packed.base64,'base64');
    if(createHash('sha256').update(bytes).digest('hex')!==packed.sha256)throw Error('APT_ARCHIVE_DIGEST');
    const block:Record<string,Stored>=JSON.parse(gunzipSync(bytes,{maxOutputLength:4*1024*1024}).toString());
    if(Object.keys(block).length!==36)throw Error('APT_ARCHIVE_LENGTH');
    cache.set(district,block);
    data=block;
  }
  const [audit,sales,directReferences]=data[month];
  const source=provenance.details[district as keyof typeof provenance.details];
  const totals=source.months[month as keyof typeof source.months];
  if(!totals||audit.fetched!==totals.rows||audit.direct>totals.direct||audit.active>totals.rows-totals.direct||
      audit.cancelled!==0||audit.active+audit.direct+audit.unlinked>audit.fetched)throw Error('APT_ARCHIVE_TOTAL');
  function check(rows:Record<string,Sale[]>,expected:number){
    let total=0;
    for(const [id,list] of Object.entries(rows)){
      const x=centralStock[id];
      if(!x||x.lawd!==district||x.tenure==='임대'||!list.length||
          new Set(list.map(row=>row.join('|'))).size!==list.length)throw Error('APT_ARCHIVE_IDENTITY');
      for(const [date,area,amount,floor]of list){
        if(date.slice(0,7).replace('-','')!==month||new Date(date).toISOString().slice(0,10)!==date||
            !Number.isFinite(area)||area<=0||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(floor)||!floor)
          throw Error('APT_ARCHIVE_TRANSACTION');
        total++;
      }
    }
    if(total!==expected)throw Error('APT_ARCHIVE_COUNT');
  }
  check(sales,audit.active);
  check(directReferences,audit.direct);
  const directCounts=Object.fromEntries(Object.entries(directReferences).map(([key,rows])=>[key,rows.length]));
  const projection:Projection={sales,directReferences,directCounts,audit,cancelled:{},direct:{},unresolved:[]};
  const corrected=Object.hasOwn(provenance.late.months,district+'_'+month);
  const reviewed=Object.hasOwn(provenance.review.updated,district+'_'+month);
  return {projection,checkedAt:reviewed?'2026-12-30T06:49:00.000Z':corrected?'2026-12-30T06:21:00.000Z':checkedAt,corrected,reviewed,
    source:provenance.mirror,sourceHash:reviewed||corrected?totals.processedSHA256:source.sourceSHA256};
}

export function clearRegionalSnapshot(){cache.clear();}
