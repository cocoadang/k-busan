import type { AptOutlineSource } from '../../../src/housing/aptComplexOutline';

export type MascotPoint = {x:number;y:number};
export type MascotPolygons = readonly (readonly (readonly MascotPoint[])[])[];
export const aptMascotBoundary = (source?: AptOutlineSource, storedOfficialIdentity = false) =>
  // Some canonical K-apt rows have a persisted displayed outline but no source label.
  // It may bound a decorative sprite, not supply factual geography or a walking route.
  (source===undefined && storedOfficialIdentity) || source === 'gov24' || source === 'vworld' || source === 'seoul_kras' || source === 'osm';

function inside(p:MascotPoint,ring:readonly MascotPoint[]) {
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j];
    if ((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) hit=!hit;
  }
  return hit;
}
const orient=(a:MascotPoint,b:MascotPoint,c:MascotPoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function intersects(a:MascotPoint,b:MascotPoint,c:MascotPoint,d:MascotPoint) {
  if (Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.max(c.x,d.x)<Math.min(a.x,b.x) ||
      Math.max(a.y,b.y)<Math.min(c.y,d.y) || Math.max(c.y,d.y)<Math.min(a.y,b.y)) return false;
  return orient(a,b,c)*orient(a,b,d)<=0 && orient(c,d,a)*orient(c,d,b)<=0;
}

// This is decorative movement in screen pixels, never a pedestrian route.
// Each segment must stay in one polygon component and cannot touch a hole.
export function aptPinWalk(from:MascotPoint, polygons:MascotPolygons, width:number,height:number,interior?:MascotPoint) {
  const polygon=polygons.find(([outer,...holes])=>outer?.length>=3 && inside(from,outer) && !holes.some(hole=>inside(from,hole)));
  if(!polygon)return interior ? aptPinWalk(interior,polygons,width,height) : [];
  const [outer,...holes]=polygon;
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]];
  const valid=(a:MascotPoint,b:MascotPoint)=>b.x>17 && b.x<width-17 && b.y>25 && b.y<height-14 &&
    inside(b,outer) && !holes.some(hole=>inside(b,hole)) && polygon.every(ring=>ring.every((c,i)=>{
      const d=ring[(i+1)%ring.length];
      return (c.x===d.x&&c.y===d.y) || !intersects(a,b,c,d);
    }));
  for(const scale of [4.5,3.25,2.25,1.65,1]) for(const [dx,dy] of directions){
    const first={x:from.x+dx*17*scale,y:from.y+dy*17*scale};
    const second={x:first.x+(dx*14-dy*5)*scale,y:first.y+(dy*14+dx*5)*scale};
    if(valid(from,first)&&valid(first,second))return [from,first,second];
  }
  return interior ? aptPinWalk(interior,polygons,width,height) : [];
}

const WALK_PIXELS_PER_MS=.025;

// Linear out-and-back motion stays on the exact segments validated above.
export function aptMascotPosition(path:readonly MascotPoint[], elapsedMs:number):MascotPoint {
  const distances=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.y-path[i].y));
  const length=distances.reduce((a,b)=>a+b,0);
  if(!length)return path[0];
  const cycle=(Math.max(0,elapsedMs)*WALK_PIXELS_PER_MS)%(length*2);
  let remaining=cycle<=length?cycle:length*2-cycle;
  for(let i=0;i<distances.length;i++){
    const d=distances[i];
    if(d>0&&remaining<=d){
      const a=path[i],b=path[i+1],t=remaining/d;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    }
    remaining-=d;
  }
  return path[path.length-1];
}
