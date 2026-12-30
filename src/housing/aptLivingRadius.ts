export const aptLivingCrossDongRadius = 1000;
export const aptLivingLargeFringeRadius = 2000;
export const aptLivingLargeFringeHomes = 1000;

export function aptLivingDistance(a:[number,number],b:[number,number]) {
  const rad = Math.PI/180;
  const hav = Math.sin((a[0]-b[0])*rad/2)**2
    + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((a[1]-b[1])*rad/2)**2;
  return 12_742_000*Math.asin(Math.sqrt(Math.min(1,hav)));
}

export function aptLivingRadius(homes:number) {
  return homes >= aptLivingLargeFringeHomes ? aptLivingLargeFringeRadius : aptLivingCrossDongRadius;
}
