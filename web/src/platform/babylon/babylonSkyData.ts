import {CLASSICAL_PLANETS,finite,integer,longitude,tableCoordinate,tableSource,tableStamp,text,type TableData} from '../mundane/tableValidation';
import {BABYLON_PHENOMENON_CN} from './babylonSkyText';
export type BabylonSkyRequest={date:string;time:string;zone:string;lat:string|number;lon:string|number};
export type BabylonSkyResult={paths:TableData[];ziqpu:{ramc:number;rows:TableData[]}|null;goalYear:TableData[]|null;phenomena:TableData[]|null};
export const buildBabylonSkyRequest=(input:TableData)=>tableSource(input) as BabylonSkyRequest;
export const babylonSkyRequestKey=(r:BabylonSkyRequest)=>JSON.stringify([r.date,r.time,r.zone,tableCoordinate(r.lat,'lat'),tableCoordinate(r.lon,'lon')]);
const paths=['Anu','Enlil','Ea'];
const roster=(rows:TableData[],ids:string[])=>rows.length===ids.length&&ids.every(id=>rows.filter(row=>row?.id===id).length===1);
export function validateBabylonSkyResult(value:unknown):BabylonSkyResult{
  const r=value as BabylonSkyResult;
  if(!r||typeof r!=='object'||!Array.isArray(r.paths)||!roster(r.paths,CLASSICAL_PLANETS)||r.paths.some(p=>!finite(p.decl)||Math.abs(p.decl)>90||!paths.includes(p.path)||!finite(p.margin)||p.margin<0))throw Error('七曜三道结果不完整');
  const beru=(b:TableData)=>b&&integer(b.beru,0,12)&&integer(b.us,0,30)&&finite(b.minutes)&&b.minutes>=0&&b.minutes<=1440.01;
  if(r.ziqpu!==null){
    const z=r.ziqpu;if(!z||!longitude(z.ramc)||!Array.isArray(z.rows)||z.rows.length!==26||new Set(z.rows.map(row=>row?.no)).size!==26||z.rows.some(row=>!row||!integer(row.no,1,26)||!text(row.cun)||!text(row.name)||!text(row.star)||!longitude(row.ra)||!finite(row.decl)||Math.abs(row.decl)>90||!paths.includes(row.path)||!finite(row.iv)||!longitude(row.ha)||!beru(row.ago)||!beru(row.in)||!tableStamp(row.next)||!finite(row.civ)||row.state!=null&&!['now','next'].includes(row.state)))throw Error('ziqpu 星钟结果不完整');
  }
  if(r.goalYear!==null&&(!Array.isArray(r.goalYear)||r.goalYear.length!==8||r.goalYear.some(g=>!g||!CLASSICAL_PLANETS.includes(g.id)||g.years!==null&&!integer(g.years,1,1000)||!tableStamp(g.date)||!['lng0','lng','dl','el0','el','de','syn','sid'].every(k=>finite(g[k])))))throw Error('目标年取数不完整');
  if(r.phenomena!==null&&(!Array.isArray(r.phenomena)||!roster(r.phenomena,CLASSICAL_PLANETS.slice(2))||r.phenomena.some(p=>{
    if(typeof p.polar!=='boolean'||p.visible!==null&&typeof p.visible!=='boolean'||p.since!=null&&!tableStamp(p.since)||!integer(p.twilight,0,100)||typeof p.visibleByTwilight!=='boolean'||!Array.isArray(p.events)||p.events.length>100)return true;
    let jd=-Infinity;return p.events.some((e:TableData)=>{const bad=!e||!finite(e.jd)||e.jd<jd||!(BABYLON_PHENOMENON_CN as Record<string,string>)[e.kind]||!tableStamp(e.date)||!finite(e.days)||e.state!=null&&!['last','next'].includes(e.state)||e.delayed!=null&&typeof e.delayed!=='boolean';jd=e?.jd;return bad;});
  })))throw Error('周期现象结果不完整');
  return r;
}
