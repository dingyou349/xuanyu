/** StarQue 3.13 AstroAgePoint.js snapshot builder, consuming native result. */
import * as AstroText from '../../../renderers/astroClassical/astroText.js';
import {buildPredictiveBirthHeaderLines,buildCurrentMomentLines,buildMethodNoteLines} from '../astro/astroAiSnapshot';
import {apAspectText,apSettingsLine,fmtAge,keyCrossings,normalizeApSettings,rowAspects} from '../../../direction/agePointOptions';
import {civilJdnOfYmd,gregJdnOfYmd} from '../../../platform/calendar/civilCalendar';
import {parseDateTimeMs} from '../../../platform/calendar/dateTimeParse';

function apName(id:any):string{return id===undefined||id===null||id===''?'-':(AstroText as any).AstroTxtMsg[id]||`${id}`;}
const eventTxt=(c:any)=>`${apAspectText(c.aspect!==undefined?c.aspect:c.aspectType,c.side)}${apName(c.aspectTo)}`;

// Match reference dateStrSafe.civilInstantMsOfStr: parse in the machine time
// zone, then shift pre-reform dates from proleptic Gregorian to the civil day.
function civilInstantMsOfStr(value:string):number{
 const ms=parseDateTimeMs(value),m=/^(-?\d{1,5})-(\d{1,2})-(\d{1,2})/.exec(value);
 if(!m||!Number.isFinite(ms))return ms;
 const [year,month,day]=m.slice(1).map(Number);
 return ms+(civilJdnOfYmd(year,month,day)-gregJdnOfYmd(year,month,day))*86400000;
}

export function buildAgePointSnapshotText(chartObj:any,agepoint:any,opts?:any):string{
 if(!chartObj)return '';
 const ap=agepoint||{},points=ap.points||[];
 if(!points.length)return '';
 const crossings=keyCrossings(ap,points),st=normalizeApSettings({...opts,...ap.settings});
 const lines:string[]=[];
 lines.push(...buildPredictiveBirthHeaderLines(chartObj));
 lines.push('[年龄推进点（Age Point / Huber）]');
 lines.push(`年龄点自上升点起逐宫顺行，每宫 6 年、72 年回到上升。${apSettingsLine(st)}。年龄点经过本命点或其相位点的岁数为人生关键节点。`);
 if(crossings.length){
  lines.push('');
  lines.push('关键岁数（精确穿越岁数）：'+crossings.map((c:any)=>`${fmtAge(c.age)}岁${eventTxt(c)}${c.date?`(${c.date})`:''}`).join('；'));
 }
 lines.push('');
 lines.push('| 年龄 | 日期 | 落座 | 宫 | 事件（穿越岁数） |');
 lines.push('| --- | --- | --- | --- | --- |');
 points.forEach((p:any)=>{
  const sign=`${apName(p.sign)}${p.signlon!==undefined&&p.signlon!==null?' '+p.signlon+'°':''}`;
  const asp=rowAspects(p).map(a=>`${eventTxt(a)}${Number.isFinite(Number(a.aspectAge))?`(${fmtAge(a.aspectAge)}岁)`:''}`).join('、');
  lines.push(`| ${p.age}岁 | ${p.date||'-'} | ${sign} | ${p.house}宫 | ${asp||'—'} |`);
 });
 const extraLines:string[]=[];
 const birthRaw=chartObj?.params?.birth?`${chartObj.params.birth}`.trim():'';
 const birthMs=birthRaw?civilInstantMsOfStr(birthRaw.replace(/\//g,'-').replace(' ','T')):NaN;
 if(Number.isFinite(birthMs)){
  const curAge=(Date.now()-birthMs)/(365.2425*24*3600*1000);
  let curPoint:any=null;
  points.forEach((p:any)=>{if(Number(p.age)<=curAge&&(!curPoint||Number(p.age)>Number(curPoint.age)))curPoint=p;});
  if(curPoint){
   const sign=`${apName(curPoint.sign)}${curPoint.signlon!==undefined&&curPoint.signlon!==null?' '+curPoint.signlon+'°':''}`;
   const asp=rowAspects(curPoint).map(a=>`${eventTxt(a)}${Number.isFinite(Number(a.aspectAge))?`(${fmtAge(a.aspectAge)}岁)`:''}`).join('、');
   extraLines.push(`当前年龄点：${curPoint.age}岁 落${sign}，第${curPoint.house}宫${asp?`，${asp}`:''}`);
  }
  const next=crossings.find((c:any)=>Number(c.age)>curAge);
  if(next)extraLines.push(`下一事件：${fmtAge(next.age)}岁${eventTxt(next)}${next.date?`（${next.date}）`:''}`);
 }
 const tail=[...buildCurrentMomentLines(chartObj,extraLines),...buildMethodNoteLines('agepoint')];
 if(tail.length)lines.push('',...tail);
 return lines.join('\n');
}
