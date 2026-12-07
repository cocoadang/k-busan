import { createHash } from 'node:crypto';
import { load } from 'cheerio';
import { parseKstDate } from './associationCollector';
import type { RawCollectedItem, RedevelopmentProject } from '../types/redevelopment';

export const GWACHEON_NOTICE_LIST = 'https://www.gccity.go.kr/portal/saeol/gosi/list.do?mId=0301040000';
export function parseGwacheonNoticeList(html: string) {
  const $=load(html), entries: Array<{title:string;url:string;publishedAt:string}>=[];
  if (!$('table.bod_list.gosi').length) throw new Error('GWACHEON_LIST_UNVERIFIED');
  $('table.bod_list.gosi tbody tr').each((_,el)=>{
    const row=$(el), a=row.find('a[data-action]').first();
    if(!a.length) { if(!/없|존재하지/.test(row.text()))throw new Error('GWACHEON_ROW_UNVERIFIED'); return; }
    const title=a.text().replace(/\s+/g,' ').trim(), publishedAt=parseKstDate(row.find('.list_date').text());
    const u=new URL(a.attr('data-action')!,GWACHEON_NOTICE_LIST);
    if(!title || !publishedAt || u.hostname!=='www.gccity.go.kr' || u.pathname!=='/portal/saeol/gosi/view.do' || !/^\d+$/.test(u.searchParams.get('notAncmtMgtNo')||''))throw new Error('GWACHEON_ROW_UNVERIFIED');
    entries.push({title,url:u.toString(),publishedAt});
  });
  const current=Number($('#list input[name="page"]').val());
  if(!Number.isInteger(current)||current<1)throw new Error('GWACHEON_PAGE_UNVERIFIED');
  const pages=$('.bod_page a').map((_,el)=>Number(($(el).attr('onclick')||'').match(/goPage\((\d+)\)/)?.[1]||0)).get();
  return {entries,current,hasNext:pages.some(n=>n>current)};
}
export function parseGwacheonNoticeDetail(html:string,url:string) {
  const $=load(html), board=$('.bod_view').first();
  const title=board.children('h4').text().replace(/\s+/g,' ').trim();
  const publishedAt=parseKstDate(board.find('.view_date').text());
  const content=board.find('.view_cont').text().replace(/\s+/g,' ').trim();
  if(!title||!publishedAt||content.length<10)throw new Error('GWACHEON_DETAIL_UNVERIFIED');
  const attachments:string[]=[];
  board.find('.view_file a').each((_,el)=>{
    const call=($(el).attr('onclick')||'').match(/goDownload\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*\)/);
    if(call){const u=new URL('https://eminwon.gccity.go.kr/emwp/jsp/ofr/FileDown.jsp');u.searchParams.set('user_file_nm',call[1]);u.searchParams.set('sys_file_nm',call[2]);u.searchParams.set('file_path',call[3]);attachments.push(u.toString());}
  });
  return {title,publishedAt,content,attachments:[...new Set(attachments)],noticeNumber:board.find('.view_write').text().replace(/\s+/g,' ').trim()};
}
export class GwacheonCityNoticeCollector {
  constructor(private fetcher:typeof fetch=fetch,private clock:()=>Date=()=>new Date()){}
  async fetchForProjects(projects:readonly RedevelopmentProject[],options:{timeoutMs?:number;maxPages?:number}={}) {
    const targets=projects.filter(p=>p.city==='과천시'&&p.isActiveMonitoring);
    const items:RawCollectedItem[]=[],errors:string[]=[],now=this.clock();let pagesRead=0;
    if(!targets.length)return {items,pagesRead,error:undefined};
    let accessStopped=false;
    const read=async(url:string)=>{
      const started=Date.now(), timeoutMs=options.timeoutMs||15000;
      // One deadline covers redirects, body consumption and the single delayed retry.
      const signal=AbortSignal.timeout(timeoutMs);
      for(let attempt=0;attempt<2;attempt++){
      let phase='headers';
      try {
      signal.throwIfAborted();
      if(accessStopped)throw new Error('GWACHEON_ACCESS_STOPPED');
      let target=url;
      for(let hop=0;hop<4;hop++){
        const u=new URL(target);if(u.protocol!=='https:'||!['www.gccity.go.kr','new.gccity.go.kr'].includes(u.hostname)||!/^\/portal\/saeol\/gosi\/(list|view)\.do$/.test(u.pathname))throw new Error('GWACHEON_REDIRECT_REJECTED');
        const r=await this.fetcher(u.toString(),{signal,redirect:'manual'});
        if([301,302,303,307,308].includes(r.status)){const next=r.headers.get('location');if(!next)throw new Error('GWACHEON_REDIRECT_MISSING');await r.body?.cancel();target=new URL(next,target).toString();continue;}
        if(!r.ok){
          if(r.status===403||r.status===429)accessStopped=true;
          await r.body?.cancel();
          throw new Error(`GWACHEON_HTTP_${r.status}`);
        }
        phase='body';
        // Await inside try: stream failures must retain their code and bounded retry.
        return await r.text();
      }throw new Error('GWACHEON_REDIRECT_LIMIT');
      }catch(e:any){
        const rawCode=e?.cause?.code||(typeof e?.code==='string'?e.code:undefined)||e?.name||'UNKNOWN';
        const code=/^[A-Za-z0-9_]+$/.test(String(rawCode))?String(rawCode):'UNKNOWN';
        const transient=['UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','ECONNRESET','ECONNREFUSED','EAI_AGAIN','ETIMEDOUT'].includes(code);
        if(attempt===0&&transient&&!signal.aborted&&Date.now()-started+500<timeoutMs){
          await new Promise(resolve=>setTimeout(resolve,500));continue;
        }
        const u=new URL(url);
        // Only allowlisted public identifiers; never include arbitrary errors/headers.
        const page=['page','seCode','notAncmtMgtNo'].map(k=>`${k}=${/^\d+$/.test(u.searchParams.get(k)||'')?u.searchParams.get(k):'-'}`).join(' ');
        const reason=/^GWACHEON_[A-Z0-9_]+$/.test(e?.message||'')?e.message:'GWACHEON_FETCH_FAILED';
        throw new Error(`${reason} [${code}] phase=${phase} attempts=${attempt+1} ${page} elapsedMs=${Date.now()-started}`);
      }
      }throw new Error('GWACHEON_FETCH_FAILED');
    };
    const matches=(text:string,p:RedevelopmentProject)=>p.aliases.filter(a=>text.replace(/[\sㆍ∙‧,]/g,'').includes(a.replace(/[\sㆍ∙‧,]/g,'')));
    const seen=new Set<string>(), cutoff=72*3600000;
    for(const seCode of ['01','02']){
      if(accessStopped)break;
      let complete=false;
      try{
        for(let page=1;page<=(options.maxPages||10);page++){
          if(accessStopped)break;
          const u=new URL(GWACHEON_NOTICE_LIST);u.searchParams.set('page',String(page));u.searchParams.set('seCode',seCode);
          const parsed=parseGwacheonNoticeList(await read(u.toString()));pagesRead++;
          if(parsed.current!==page)throw new Error('GWACHEON_PAGINATION_UNVERIFIED');
          for(const entry of parsed.entries){
            if(accessStopped)break;
            const age=now.getTime()-Date.parse(entry.publishedAt);if(age<0||age>cutoff||seen.has(entry.url))continue;
            const matched=targets.filter(p=>matches(entry.title,p).length);if(!matched.length)continue;seen.add(entry.url);
            let detail;try{detail=parseGwacheonNoticeDetail(await read(entry.url),entry.url);}catch(e){errors.push(`과천 고시 상세 확인 실패: ${(e as Error).message}`);continue;}
            if(detail.title!==entry.title||detail.publishedAt!==entry.publishedAt){errors.push('GWACHEON_DETAIL_MISMATCH');continue;}
            for(const p of matched){const fingerprint=`gwacheon:${p.id}:${new URL(entry.url).searchParams.get('notAncmtMgtNo')}`;
              items.push({id:createHash('sha256').update(fingerprint).digest('hex'),projectId:p.id,title:detail.title,content:detail.content,publishedAt:detail.publishedAt,collectedAt:now.toISOString(),sourceUrl:entry.url,sourceTier:'official',sourceType:'official-web',sourceName:'과천시 고시·공고',rawFingerprint:fingerprint,matchedKeywords:matches(entry.title,p),actorType:'official',detailVerified:true,attachmentUrls:detail.attachments});}
          }
          if(!parsed.hasNext||!parsed.entries.length||parsed.entries.every(e=>now.getTime()-Date.parse(e.publishedAt)>cutoff)){complete=true;break;}
        }
        if(!complete)errors.push('GWACHEON_PAGINATION_LIMIT');
      }catch(e){errors.push(`과천시 고시 수집 실패: ${(e as Error).message}`);}
    }
    return {items,pagesRead,error:errors.length?errors.join('; '):undefined};
  }
}
