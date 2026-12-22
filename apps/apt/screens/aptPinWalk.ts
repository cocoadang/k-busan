import type { AptOutlineSource } from '../../../src/housing/aptComplexOutline';

export type MascotPoint = {x:number;y:number};
export type MascotPolygons = readonly (readonly (readonly MascotPoint[])[])[];
export const aptMascotBoundary = (source?: AptOutlineSource, storedOfficialIdentity = false) =>
  // Some canonical K-apt rows have a persisted displayed outline but no source label.
  // It may bound a decorative sprite, not supply factual geography or a walking route.
  (source===undefined && storedOfficialIdentity) || source === 'gov24' || source === 'vworld' ||
  source === 'seoul_kras' || source === 'gg_kras' || source === 'seoul_parcel' || source === 'gg_parcel' || source === 'osm';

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

function interiorPolygon(point:MascotPoint, polygons:MascotPolygons) {
  return polygons.find(([outer,...holes])=>outer?.length>=3 && inside(point,outer) && !holes.some(hole=>inside(point,hole)));
}

export const aptMascotPointContained = (point:MascotPoint, polygons:MascotPolygons) => !!interiorPolygon(point,polygons);

// Camera scales used by the map engines. Hide the entire overlay at neighborhood zoom.
export const aptMascotZoomVisible=(engine:'kakao'|'leaflet',level:number)=>
  engine==='kakao' ? level<=4 : level>=15;

// The 42×40 sprite plus gait and shadow occupies roughly x±25, y−47..+7
// relative to its feet. Test an enclosing disk centered 20px above its feet.
const MASCOT_CLEARANCE = 38;
const spriteCenter=({x,y}:MascotPoint)=>({x,y:y-20});

function aptMascotClearance(point:MascotPoint, polygons:MascotPolygons) {
  const polygon=interiorPolygon(point,polygons);
  if (!polygon) return 0;
  let distance=Infinity;
  for (const ring of polygon) for (let i=0;i<ring.length;i++) {
    const a=ring[i],b=ring[(i+1)%ring.length],dx=b.x-a.x,dy=b.y-a.y;
    const span=dx*dx+dy*dy;
    const t=span ? Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/span)) : 0;
    distance=Math.min(distance,Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy));
  }
  return distance;
}

export function aptMascotDisplay(anchor:MascotPoint, path:readonly MascotPoint[]|undefined,
  polygons:MascotPolygons|undefined, width:number, height:number):{point:MascotPoint;path?:readonly MascotPoint[];hidden?:boolean} {
  if(!polygons)return {point:anchor,path};
  const spriteOnScreen=({x,y}:MascotPoint)=>x>=25 && x<=width-25 && y>=47 && y<=height-7;
  const clearance=(p:MascotPoint)=>aptMascotClearance(spriteCenter(p),polygons);
  const fits=(p:MascotPoint)=>spriteOnScreen(p) && aptMascotPointContained(p,polygons) && clearance(p)>=MASCOT_CLEARANCE;
  const fitsRoute=(route:readonly MascotPoint[])=>{
    if(!route.every(fits) || !aptMascotPathContained(route,polygons))return false;
    // Adjacent samples are at most 4px apart. Boundary distance is
    // 1-Lipschitz, so the 2px extra margin protects intervening points.
    return route.slice(1).every((b,i)=>{
      const a=route[i],steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4));
      for(let j=0;j<=steps;j++){
        const t=j/steps,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
        if(clearance(p)<MASCOT_CLEARANCE+2)return false;
      }
      return true;
    });
  };
  if(path && fitsRoute(path))return {point:path[0],path};
  const candidates:{point:MascotPoint;clearance:number}[]=[];
  const consider=(p:MascotPoint)=>{
    if(fits(p))candidates.push({point:p,clearance:clearance(p)});
  };
  consider(anchor);
  for(const p of path??[])consider(p);
  for(const [outer] of polygons) {
    if(!outer?.length)continue;
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const {x,y} of outer){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    left=Math.max(25,left);right=Math.min(width-25,right);top=Math.max(47,top);bottom=Math.min(height-7,bottom);
    if(right<left||bottom<top)continue;
    for(let y=0;y<=10;y++)for(let x=0;x<=10;x++)consider({x:left+x*(right-left)/10,y:top+y*(bottom-top)/10});
  }
  candidates.sort((a,b)=>b.clearance-a.clearance);
  // Preserve an existing checked path when possible. Otherwise find a short
  // inset decorative movement with the same normalized phase, not a road/path claim.
  const directions=[[1,0],[0,1],[.707,.707],[-.707,.707]];
  for(const size of [28,18,12])for(const {point} of candidates.slice(0,24))for(const [dx,dy] of directions){
    const route=[{x:point.x-dx*size/2,y:point.y-dy*size/2},{x:point.x+dx*size/2,y:point.y+dy*size/2}];
    if(fitsRoute(route))return {point:route[0],path:route};
  }
  return candidates.length ? {point:candidates[0].point} : {point:anchor,hidden:true};
}

function segmentContained(a:MascotPoint,b:MascotPoint,polygon:MascotPolygons[number]) {
  const [outer,...holes]=polygon;
  return inside(b,outer) && !holes.some(hole=>inside(b,hole)) && polygon.every(ring=>ring.every((c,i)=>{
    const d=ring[(i+1)%ring.length];
    return (c.x===d.x&&c.y===d.y) || !intersects(a,b,c,d);
  }));
}

export function aptMascotPathContained(path:readonly MascotPoint[], polygons:MascotPolygons) {
  const polygon=path.length>=2 && interiorPolygon(path[0],polygons);
  return !!polygon && path.slice(1).every((p,i)=>segmentContained(path[i],p,polygon));
}

// This is decorative movement in screen pixels, never a pedestrian route.
// Each segment must stay in one polygon component and cannot touch a hole.
export function aptPinWalk(from:MascotPoint, polygons:MascotPolygons, width:number,height:number,interior?:MascotPoint) {
  const polygon=interiorPolygon(from,polygons);
  if(!polygon)return interior ? aptPinWalk(interior,polygons,width,height) : [];
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]];
  const valid=(a:MascotPoint,b:MascotPoint)=>b.x>17 && b.x<width-17 && b.y>25 && b.y<height-14 && segmentContained(a,b,polygon);
  for(const scale of [4.5,3.25,2.25,1.65,1]) for(const [dx,dy] of directions){
    const first={x:from.x+dx*17*scale,y:from.y+dy*17*scale};
    const second={x:first.x+(dx*14-dy*5)*scale,y:first.y+(dy*14+dx*5)*scale};
    if(valid(from,first)&&valid(first,second))return [from,first,second];
  }
  return interior ? aptPinWalk(interior,polygons,width,height) : [];
}

export type MascotGeoPoint = [latitude:number, longitude:number];
export type MascotProjection = {
  project(point:MascotGeoPoint): MascotPoint;
  unproject(point:MascotPoint): MascotGeoPoint;
};

const WALK_PIXELS_PER_MS=.025;
export const aptMascotSegmentLengths=(path:readonly MascotPoint[])=>path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.y-path[i].y));
export const aptMascotPathLength=(path:readonly MascotPoint[])=>aptMascotSegmentLengths(path).reduce((a,b)=>a+b,0);
export function aptMascotAdvance(phase:number, elapsedMs:number, length:number) {
  return length>0 ? (phase+Math.max(0,elapsedMs)*WALK_PIXELS_PER_MS/length)%2 : phase;
}

// The normalized outbound/return phase survives a scale change. Interpolation
// remains on the same mapped route, never between unrelated projected paths.
export function aptMascotPhasePosition(path:readonly MascotPoint[], phase:number, distances=aptMascotSegmentLengths(path)):MascotPoint {
  const length=distances.reduce((a,b)=>a+b,0);
  if(!length)return path[0];
  const cycle=(Math.max(0,phase)%2)*length;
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

export function aptMascotPosition(path:readonly MascotPoint[], elapsedMs:number):MascotPoint {
  return aptMascotPhasePosition(path,aptMascotAdvance(0,elapsedMs,aptMascotPathLength(path)));
}
