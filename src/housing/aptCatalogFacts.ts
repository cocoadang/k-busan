import { scoreAptLocation, type AptLocationGrade } from './aptLocationScores';

export type AptCatalogFacts = [
  name: string, address: string, region: string, district: string, dong: string,
  homes: number | null, approvalDate: string | null,
];
const cache = new Map<string, Promise<Record<string, AptCatalogFacts>>>();
export function fetchAptCatalogFacts(id: string): Promise<AptCatalogFacts | undefined> {
  const token = /^catalog-([a-f0-9]{24})$/.exec(id)?.[1];
  if (!token) return Promise.resolve(undefined);
  const key = token[0];
  let shard = cache.get(key);
  if (!shard) {
    shard = fetch('/apt-catalog-facts/20261208/' + key + '.json', { signal: AbortSignal.timeout(8000) })
      .then(response => {
        if (!response.ok) throw Error('APT_CATALOG_FACTS_UNAVAILABLE');
        return response.json() as Promise<Record<string, AptCatalogFacts>>;
      }).catch(error => { cache.delete(key); throw error; });
    cache.set(key, shard);
  }
  return shard.then(rows => rows[token]);
}

export function aptCatalogLocationGrades(homes: number | null, approvalDate: string | null, year: number, brand?: AptCatalogBrand): AptLocationGrade[] {
  const approvedYear = approvalDate && /^\d{4}-\d{2}-\d{2}$/.test(approvalDate)
    ? Number(approvalDate.slice(0, 4)) : null;
  const age = approvedYear && approvedYear <= year ? year - approvedYear : null;
  const validHomes = homes !== null && Number.isInteger(homes) && homes > 0;
  const unknown = (): AptLocationGrade => ({ grade: null, label: '확인 전' });
  const metrics = Array.from({ length: 6 }, unknown);
  if (brand) metrics[0] = { grade: 1, label: brand[0] + ' · ' + brand[1] + '위', source: 'K-apt · 2026년 시공능력평가' };
  const grades = scoreAptLocation(metrics, validHomes ? homes : 0, age);
  grades[2] = validHomes
    ? { grade: null, score: grades[2].score, label: homes.toLocaleString('ko-KR') + '세대', source: 'K-apt' }
    : { ...unknown(), score: null };
  if (age !== null) grades[3] = { grade: null, score: grades[3].score, label: approvalDate, source: 'K-apt' };
  return grades;
}

type AptCatalogBrand = [company: string, rank: number];
const brandCache = new Map<string, Promise<Record<string, AptCatalogBrand>>>();
export function fetchAptMapBrandGrade(id: string): Promise<AptLocationGrade | undefined> {
  const token = /^catalog-([a-f0-9]{24})$/.exec(id)?.[1];
  const key = token?.[0] ?? (/^A\d{8}$/.test(id) ? 'operating' : undefined);
  if (!key) return Promise.resolve(undefined);
  let shard=brandCache.get(key);
  if (!shard) {
    shard=fetch('/apt-catalog-brands/20261208/'+key+'.json',{signal:AbortSignal.timeout(8000)})
      .then(response=>{ if(!response.ok)throw Error('APT_CATALOG_BRAND_UNAVAILABLE'); return response.json() as Promise<Record<string,AptCatalogBrand>>; })
      .catch(error=>{brandCache.delete(key);throw error;});
    brandCache.set(key,shard);
  }
  return shard.then(rows => {
    const brand=rows[token ?? id];
    return brand ? aptCatalogLocationGrades(null,null,0,brand)[0] : undefined;
  });
}
