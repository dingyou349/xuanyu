// @ts-expect-error reference source is JavaScript
import {AstroMsgCN} from '../astroClassical/astroText';

export type CenterExtra={key:'hours'|'ramc';text:string};

/** Reference single-wheel center lines. Double wheels deliberately omit them. */
export function referenceCenterExtras(chart:any,params:any,showHours:boolean,showRamc:boolean):CenterExtra[]{
 const lines:CenterExtra[]=[];
 if(showHours&&(chart?.timerStar||chart?.dayerStar)){
  const name=(id:any)=>AstroMsgCN[id]||id||'—';
  lines.push({key:'hours',text:`时主 ${name(chart.timerStar)} · 日主 ${name(chart.dayerStar)}`});
 }
 if(showRamc){
  const zodiac=String(params?.zodiacal??'');
  if(zodiac!=='Sidereal'&&zodiac!=='1'){
   const house=Array.isArray(chart?.houses)?chart.houses.find((h:any)=>h?.id==='House10'):null;
   let ra=house?.ra!=null&&Number.isFinite(Number(house.ra))?Number(house.ra):NaN;
   if(!Number.isFinite(ra)){
    const mc=Array.isArray(chart?.objects)?chart.objects.find((o:any)=>o?.id==='MC'):null;
    const lon=mc?.lon!=null?Number(mc.lon):NaN;
    if(Number.isFinite(lon)){
     const rad=Math.PI/180;
     ra=Math.atan2(Math.sin(lon*rad)*Math.cos(23.4367*rad),Math.cos(lon*rad))/rad;
    }
   }
   if(Number.isFinite(ra)){
    ra=((ra%360)+360)%360;
    let degrees=Math.floor(ra),minutes=Math.round((ra-degrees)*60);
    if(minutes===60){degrees=(degrees+1)%360;minutes=0;}
    lines.push({key:'ramc',text:`RAMC ${degrees}˚${String(minutes).padStart(2,'0')}′`});
   }
  }
 }
 return lines;
}
