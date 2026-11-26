/** StarQue 3.13 AstroDistributions snapshot builder, using the native result. */
import * as AstroText from '../../../renderers/astroClassical/astroText.js';
import {buildPredictiveBirthHeaderLines,buildCurrentMomentLines,buildMethodNoteLines} from '../astro/astroAiSnapshot';
import {distSettingsLine,fmtDistYears,normalizeDistSettings,partnerAspectText} from '../../../direction/distributionsOptions';
import {civilJdnOfYmd,gregJdnOfYmd} from '../../../platform/calendar/civilCalendar';
import {parseDateTimeMs} from '../../../platform/calendar/dateTimeParse';

function distName(id:any):string{return id===undefined||id===null||id===''?'-':(AstroText as any).AstroTxtMsg[id]||`${id}`;}
const partnerTxt=(p:any)=>`${distName(p.planet)}${partnerAspectText(p.aspect,p.side)}`;
function civilInstant(value:string):number{
 const ms=parseDateTimeMs(value),m=/^(-?\d{1,5})-(\d{1,2})-(\d{1,2})/.exec(value);
 if(!m||!Number.isFinite(ms))return ms;
 const [year,month,day]=m.slice(1).map(Number);
 return ms+(civilJdnOfYmd(year,month,day)-gregJdnOfYmd(year,month,day))*86400000;
}
export function distributionRowAt<T extends {startDate?:string;endDate?:string}>(rows:T[],ms:number):T|undefined{
 return (rows||[]).find(row=>{
  const s=civilInstant(`${row.startDate||''}`.replace(/\//g,'-'));
  const e=civilInstant(`${row.endDate||''}`.replace(/\//g,'-'));
  return Number.isFinite(s)&&Number.isFinite(e)&&ms>=s&&ms<e;
 });
}
export function buildDistributionsSnapshotText(chartObj:any,result:any,opts?:any):string{
 if(!chartObj)return '';
 const r=Array.isArray(result)?{dist:result}:result||{},rows:any[]=r.dist||[];
 if(!rows.length)return '';
 const partners:any[]=r.distPartners||[],st=normalizeDistSettings({...opts,...r.distSettings});
 const releaserLon=r.distSettings&&Number.isFinite(Number(r.distSettings.releaserLon))?`（黄经 ${Number(r.distSettings.releaserLon).toFixed(2)}°）`:'';
 const lines:string[]=[];
 lines.push(...buildPredictiveBirthHeaderLines(chartObj));
 lines.push('[界推运（分配法 / Distributions）]');
 lines.push(`发放点随周日运动顺黄道依次经过其后各界（界表用当前全局界系设置）。${distSettingsLine(st)}${releaserLon}。分配星 = 所在界的界主；伙伴星 = 发放点最近经过的行星本体或相位点（左右 60° / 90° / 120° 与 180°），各管到下一点为止。`);
 lines.push('','| 分配星 | 界(座) | 起始岁 | 时长(年) | 起 | 止 | 期内伙伴星 |',
  '| --- | --- | --- | --- | --- | --- | --- |');
 rows.forEach((row:any)=>{
  const detail=Array.isArray(row.partnerDetail)&&row.partnerDetail.length?row.partnerDetail.map(partnerTxt).join('、')
   :((row.participants&&row.participants.length)?row.participants.map(distName).join('、'):'—');
  lines.push(`| ${distName(row.distributor)} | ${distName(row.sign)} | ${fmtDistYears(row.startYears)} | ${fmtDistYears(row.years)} | ${row.startDate||'-'} | ${row.endDate||'-'} | ${detail} |`);
 });
 if(partners.length){
  lines.push('','[伙伴星期]','| 伙伴星 | 相位点 | 起始岁 | 时长(年) | 起 | 止 |','| --- | --- | --- | --- | --- | --- |');
  partners.forEach((p:any)=>lines.push(`| ${distName(p.planet)} | ${partnerAspectText(p.aspect,p.side)}（${Number(p.lon).toFixed(2)}°） | ${fmtDistYears(p.startYears)} | ${fmtDistYears(p.years)} | ${p.startDate||'-'} | ${p.endDate||'-'} |`));
 }
 const extraLines:string[]=[],now=Date.now(),cur=distributionRowAt(rows,now),curP=distributionRowAt(partners,now);
 if(cur)extraLines.push(`当前分配星：${distName(cur.distributor)}（${distName(cur.sign)} 界，${cur.startDate||'-'} ~ ${cur.endDate||'-'}）`);
 if(curP)extraLines.push(`当前伙伴星：${partnerTxt(curP)}（${curP.startDate||'-'} ~ ${curP.endDate||'-'}）`);
 const tail=[...buildCurrentMomentLines(chartObj,extraLines),...buildMethodNoteLines('distributions')];
 if(tail.length)lines.push('',...tail);
 return lines.join('\n');
}
