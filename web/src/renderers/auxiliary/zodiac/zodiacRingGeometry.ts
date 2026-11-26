import { normalizeLongitude } from "../labText";

/** Reference circleSpread algorithm: labels move, longitude ticks stay exact. */
export function spreadRingAngles(lons:number[],minSep:number):number[] {
  const order=lons.map((lon,index)=>({index,lon:normalizeLongitude(lon)})).sort((a,b)=>a.lon-b.lon);
  if (order.length<2) return lons.slice();
  const positions=order.map(row=>row.lon),n=positions.length;
  for (let round=0;round<200;round++) {
    let moved=false;
    for (let i=0;i<n;i++) {
      const j=(i+1)%n,gap=i===n-1 ? positions[0]+360-positions[i] : positions[j]-positions[i];
      if (gap<minSep-1e-6) {const push=(minSep-gap)/2;positions[i]-=push;positions[j]+=push;moved=true;}
    }
    if (!moved) break;
  }
  const output:number[]=[];order.forEach((row,index)=>{output[row.index]=positions[index];});return output;
}
export function zodiacRingPoint(origin:number,center:number,lon:number,radius:number):[number,number] {
  const angle=(180+normalizeLongitude(lon-origin))*Math.PI/180;
  return [center+radius*Math.cos(angle),center-radius*Math.sin(angle)];
}
export function zodiacBandPath(point:(lon:number,r:number)=>[number,number],start:number,length:number,inner:number,outer:number):string {
  const [x0,y0]=point(start,outer),[x1,y1]=point(start+length,outer),[x2,y2]=point(start+length,inner),[x3,y3]=point(start,inner);
  const large=length>180 ? 1 : 0;
  return `M${x0} ${y0}A${outer} ${outer} 0 ${large} 0 ${x1} ${y1}L${x2} ${y2}A${inner} ${inner} 0 ${large} 1 ${x3} ${y3}Z`;
}
