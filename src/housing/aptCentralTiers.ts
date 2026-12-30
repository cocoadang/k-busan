import { aptLivingDistance, aptLivingRadius } from './aptLivingRadius';
import {centralStock} from './aptCentralCatalog';
import type {Sale} from './aptBudgetSales';
import type {AptRecommendationTiers} from './aptWorkplaceRanking';

type Parameters = {
  minimumArea:number; minimumHouseholds:number; limit:number;
  ranks:(areas:{name:string;price:number}[])=>Map<string,{rank:number;priceBandRank:number}>;
  median:(rows:{coordinates:[number,number]}[])=>[number,number]|undefined;
};

// Preserve Seoul/Gyeonggi's reference and bands. Each city uses its own
// independent rank anchor and its legal neighborhoods, without cross-city peers.
export function centralLivingPrices(reports:Iterable<{sales:Record<string,Sale[]>}>, rules:Parameters){
  const trades = new Map<string,Sale[]>();
  for (const {sales} of reports) for (const [id,rows] of Object.entries(sales)) {
    if (!Object.hasOwn(centralStock,id) || centralStock[id].tenure==='임대') continue;
    const found=trades.get(id)??[];
    found.push(...rows.filter(([,area,amount,floor])=>area>=rules.minimumArea && amount>0 && floor>0));
    trades.set(id,found);
  }
  const groups=new Map<string,string[]>();
  for (const [id,x] of Object.entries(centralStock)) {
    if(x.tenure==='임대')continue;
    const key=x.lawd+'/'+x.dong;
    const ids=groups.get(key)??[];
    ids.push(id);
    groups.set(key,ids);
  }
  const tiers:Record<string,AptRecommendationTiers[string]>={};
  const rows=['세종','대전'].flatMap(region=>{
    const areas=[...groups.values()].flatMap(ids=>{
      const x=centralStock[ids[0]];
      if ((region==='세종')!==(x.lawd==='36110'))return [];
      const top=ids.flatMap(id=>{
        const {name,homes,coordinates}=centralStock[id], observed=trades.get(id);
        if(!observed?.length || homes<rules.minimumHouseholds)return [];
        const unit=Math.max(...observed.map(([,area,amount])=>amount/area*59));
        return [{id,name,homes,coordinates,unit,sales:observed.length}];
      }).sort((a,b)=>b.unit-a.unit || b.homes-a.homes || a.id.localeCompare(b.id)).slice(0,rules.limit);
      if (!top.length)return [];
      const total=top.reduce((sum,t)=>sum+t.homes,0);
      const price=Math.round(top.reduce((sum,t)=>sum+t.unit*t.homes/total,0));
      const rankedComparisons=top.map(({unit,...t})=>({...t,weight:t.homes/total,price:Math.round(unit)}));
      const name=[region,region==='대전'?x.district:'',x.dong].filter(Boolean).join(' ');
      return [{name,region,withinCity:true,ids,district:x.district,dongs:[x.dong],includedDongs:[x.dong],
        price,rankedComparisons,anchor:rules.median(rankedComparisons),deals:top.reduce((n,t)=>n+t.sales,0)}];
    });
    const ranked=rules.ranks(areas);
    return areas.flatMap(({ids,...item})=>{
      const band=ranked.get(item.name);
      if(!band)return [];
      for(const id of ids)tiers[id]={name:item.name,...band};
      return [{...item,score:band.rank}];
    }).sort((a,b)=>b.price-a.price);
  });
  // This second pass never adds a representative, changes a band or
  // propagates a match via a previously assigned neighboring complex.
  for (const [id,x] of Object.entries(centralStock)) {
    if(x.tenure==='임대' || tiers[id])continue;
    const region=x.lawd==='36110'?'세종':'대전';
    const radius=aptLivingRadius(x.homes);
    const nearest=rows.flatMap(row=>{
      if(row.region!==region || !row.anchor)return [];
      const distance=aptLivingDistance(x.coordinates,row.anchor);
      return distance<=radius ? [{row,distance}] : [];
    }).sort((a,b)=>a.distance-b.distance || a.row.name.localeCompare(b.row.name,'ko'))[0];
    if(!nearest)continue;
    const basis=tiers[nearest.row.rankedComparisons[0].id];
    if(basis)tiers[id]={...basis,nearbyMetres:Math.round(nearest.distance)};
  }
  return {centralRows:rows,centralTiers:tiers};
}
