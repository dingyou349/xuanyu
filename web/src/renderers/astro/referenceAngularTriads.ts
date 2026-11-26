import {resolveTripletForSign} from '../../ai/original/astro/triplicityRulers';
// @ts-expect-error reference source is JavaScript
import {AstroMsg} from '../astroClassical/astroText';

export type AngularTriad={house:string;lon:number;rulers:string[];glyphs:string[]};

/** Use the real angular cusps and the same triplicity resolver as the reference. */
export function referenceAngularTriads(houses:any[],params:any,isDiurnal:boolean):AngularTriad[]{
 if(!Array.isArray(houses)||houses.length<12)return [];
 return ['House1','House10','House7','House4'].flatMap(house=>{
  const cusp=houses.find(h=>h?.id===house);
  if(cusp?.lon==null||!Number.isFinite(Number(cusp.lon)))return [];
  const rulers=(resolveTripletForSign(cusp.sign,params?.triplicity||'Dorothean',isDiurnal) as string[])
   .filter(id=>!!AstroMsg[id]);
  if(!rulers.length)return [];
  return [{house,lon:Number(cusp.lon),rulers,glyphs:rulers.map(id=>AstroMsg[id])}];
 });
}
