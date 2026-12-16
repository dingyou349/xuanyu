import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { civilInputDateToSlash,parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { pcOperation } from '../api';
import pcRegistry from '../../../pc-contract/operations.v1.json';
import { validateNatalMount } from './natalMountValidation';
import type { DirectedFigureKey } from '../direction/directedFigureSettings';
import {normalizeTimeLordSettings,readTimeLordSettings,requestFields} from '../direction/timeLordOptions';
import {buildTimeLordSnapshot,validTimeLordResult} from './timeLordSnapshot';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
function flag(value:unknown):boolean { return value===true||value===1||value==='1'; }
function number(value:unknown,fallback:number,min:number,max:number):number {
 const n=Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:fallback;
}
function choice(value:unknown,fallback:number,choices:number[]):number {
 const n=Number(value);return choices.includes(n)?n:fallback;
}

// The reference obtains a natal chart before formatting the directed figure.
// An archive can contain only birth inputs, or an old unrelated result, so a
// validated chart is required for the birth header and current-age section.
async function directedNatal(source:Data,params:Data,raw:Data,signal?:AbortSignal):Promise<Data> {
 const cached=asRec(source.result??source);
 try { validateNatalMount(cached,params,'astrology');return source; } catch { /* Recalculate for this source. */ }
 const fields=pcRegistry.operations['astro.chart'].fields;
 const chartInput=Object.fromEntries(Object.entries({...params,
  lat:String(raw.latitude??raw.lat??params.lat),lon:String(raw.longitude??raw.lon??params.lon),
 }).filter(([key,value])=>Object.hasOwn(fields,key)&&value!==undefined));
 const {response}=await pcOperation({version:1,operation:'astro.chart',params:chartInput},signal);
 if(response?.ResultCode!=null&&Number(response.ResultCode)!==0)throw Error('本命星盘计算失败');
 const result=response?.Result||response;
 if(!result||typeof result!=='object'||Array.isArray(result))throw Error('本命星盘返回结果不完整');
 validateNatalMount(result as Data,params,'astrology');
 return {...source,result};
}

/** Real native result, scoped to the caller's chart; does not write global snapshots. */
export async function computeDirectedFigureSnapshot(
 source:Data, input:Data, key:DirectedFigureKey, signal?:AbortSignal,
):Promise<string> {
 if(signal?.aborted)throw Error('计算已取消');
 const scope=asRec(asRec(source.settings)[key]);
 const srcParams=asRec(source.params);
 const raw={...asRec(srcParams.options),...srcParams,...asRec(source.settings),...scope};
 // A missing house system means Alcabitius for the reference natal chart;
 // retain an explicitly selected whole-sign system (0).
 const params:Data={...input,hsys:raw.hsys??1,date:civilInputDateToSlash(input.date)};
 if(!String(params.date).startsWith('-')&&Number(params.ad??asRec(params.options).ad)<0)params.date=`-${params.date}`;
 const now=chartZoneCurrentCivil(new Date(),String(params.zone));
 const date=String(scope.targetDate||now.date),time=String(scope.targetTime||'12:00:00');
 if(!parseCivilInputDate(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time))throw Error('推运目标日期或时间无效');
 const natal=await directedNatal(source,params,raw,signal);
 if(signal?.aborted)throw Error('计算已取消');
 let options:Data, valid:(value:unknown)=>boolean, format:(value:unknown)=>string;
 if(key==='timelords'){
  const requested={...readTimeLordSettings(),...scope};
  if(scope.method==='moving'&&scope.yearType!==undefined&&scope.movingYear===undefined)requested.movingYear=scope.yearType;
  const settings=normalizeTimeLordSettings(requested);
  options=requestFields(settings);
  valid=value=>validTimeLordResult(value,settings.method);
  format=value=>buildTimeLordSnapshot(natal,value as Parameters<typeof buildTimeLordSnapshot>[1],settings);
 }else if(key==='michon'){
  const {readMichonSettings,validMichonResult,michonSnapshot}=await import('../direction/AstroMichonPanel');
  const s=readMichonSettings();
  options={orb:choice(scope.michonOrb??scope.orb??params.michonOrb,s.michonOrb,[.5,1,1.5,2]),
   mzSwap:flag(scope.michonSwap??scope.swap??params.michonSwap??s.michonSwap)?1:0,
   mzEqual:flag(scope.michonEqual??scope.equal??params.michonEqual??s.michonEqual)?1:0};
  valid=validMichonResult as (value:unknown)=>boolean;format=value=>michonSnapshot(natal,value as Parameters<typeof michonSnapshot>[1]);
 }else{
  const {readDirectedFigureSettings,validDirectedFigureResult,directedFigureSnapshot}=await import('../direction/AstroDirectedFiguresPanel');
  const s=readDirectedFigureSettings();
  options=key==='neroman'?{
   nerK:number(scope.nerK??scope.k??params.nerK,s.nerK,1,5000),nerT0:number(scope.nerT0??scope.t0??params.nerT0,s.nerT0,.01,10),
   nerKeepDec:flag(scope.nerKeepDec??scope.keepDec??params.nerKeepDec??s.nerKeepDec)?1:0,
   orb:choice(scope.nerOrb??scope.orb??params.nerOrb,s.nerOrb,[.5,1,2,3]),
  }:key==='bezzafigure'?{orb:choice(scope.bezzaOrb??scope.orb??params.bezzaOrb,s.bezzaOrb,[.5,1,2,3,5])}
   :{jayFrom:choice(scope.jayFrom??scope.from??params.jayFrom,s.jayFrom,[-1,...Array.from({length:11},(_,i)=>i*12)])};
  valid=value=>validDirectedFigureResult(key,value,false);format=value=>directedFigureSnapshot(key,natal,value as Parameters<typeof directedFigureSnapshot>[2]);
 }
 if(signal?.aborted)throw Error('计算已取消');
 const result=await invokeAstroPredictiveNative('astro_predictive_native',{
  method:key,params:{...params,...options,targetDate:civilInputDateToSlash(date),targetTime:time,withChart:0},
 });
 if(signal?.aborted)throw Error('计算已取消');
 if(!valid(result))throw Error('原生计算返回结果不完整');
 const text=format(result).trim();
 if(!text||/\bundefined\b|\bNaN\b/.test(text))throw Error('未取得可用的完整快照');
 return text;
}
