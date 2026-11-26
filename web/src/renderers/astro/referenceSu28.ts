import {splitReferenceDegree} from './astroConstants';

/** Reference text uses the point's RA relative to the named mansion's RA. */
export function referenceSu28Text(point:any,fixedStars:any):{degree:string;name:string;minute:string}|null{
 if(typeof point?.su28!=='string'||!point.su28||typeof point?.ra!=='number'||!Number.isFinite(point.ra)||!Array.isArray(fixedStars))return null;
 const star=fixedStars.find(s=>s?.name===point.su28);
 if(typeof star?.ra!=='number'||!Number.isFinite(star.ra))return null;
 const distance=((point.ra-star.ra+360)%360+360)%360;
 const [degree,minute]=splitReferenceDegree(distance);
 return {degree:`${degree}º`,name:point.su28,minute:`${minute}'`};
}
