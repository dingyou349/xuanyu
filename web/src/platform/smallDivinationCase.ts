import type { Chart } from '../types';
import type { TechniqueSnapshotRecord } from '../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../ai/sourceIdentity';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { liuyaoCoordinate } from './coordinateDegrees';
import { buildXiaoLiuRenSnapshotText } from '../ai/original/mantic/xiaoliurenSnapshot';
import { buildFeiGongSnapshotText } from '../ai/original/mantic/feigongSnapshot';
import { buildXiaoChengTuSnapshotText } from '../ai/original/mantic/xiaochengtuSnapshot';
import { MAIN_RING, DAO_RING } from '../ai/original/mantic/xiaoliuren/xiaoliurenConst.js';
import { buildXiaoChengTuView, klineOpt, trigramLines, GONG_LIST, QIGUA_FA_OPTIONS, DEFAULT_INPUT } from './xiaochengtu/adapter';

export const SMALL_DIVINATION_KEYS = ['xiaoliuren','xiaochengtu','feigong'] as const;
export type SmallDivinationKey = typeof SMALL_DIVINATION_KEYS[number];
const schema='small-divination-case-v1';
export interface SmallDivinationWorkspace { kind: SmallDivinationKey; params: Record<string,any>; state: Record<string,any>; snapshotText: string }
const object=(value:any):value is Record<string,any> => !!value&&typeof value==='object'&&!Array.isArray(value);
const same=(a:any,b:any)=>canonicalSourceValue(a)===canonicalSourceValue(b);
const integers=(value:any,length:number,min:number,max:number)=>Array.isArray(value)&&value.length===length&&value.every(n=>Number.isInteger(n)&&n>=min&&n<=max);
const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
export function smallDivinationCaseKey(chart:any):SmallDivinationKey|null {
 return chart?.recordType==='case'&&chart?.aiSource?.namespace!=='quick'&&SMALL_DIVINATION_KEYS.includes(chart.kind)?chart.kind:null;
}
export function smallDivinationSourceKey(chart:any):string {
 return canonicalSourceValue([sourceSignature(chart),chart?.id,chart?.calculatedAt,chart?.result]);
}
function matchesMoment(params:any,moment:any):boolean {
 if(!object(moment)||params.date!==moment.date||params.time!==moment.time||params.zone!==moment.zone)return false;
 for(const axis of ['latitude','longitude'] as const){const alias=axis==='latitude'?'lat':'lon';const a=liuyaoCoordinate(params[axis]??params[alias],axis),b=liuyaoCoordinate(moment[axis]??moment[alias],axis);if(a===undefined||b===undefined||Math.abs(a-b)>1e-8)return false;}
 return true;
}
export function smallDivinationTimeLines(state:Record<string,any>,lunar=false):string[]{
 const m=state.moment,lines=['时间:'+m.date+' '+m.time+' '+m.zone,'地点:'+(m.cityName||'未命名地点')+' '+String(m.longitude??'')+' '+String(m.latitude??'')];
 const c=state.course;
 if(lunar&&c?.key===JSON.stringify(m))lines.push('农历:'+c.lunarMonth+'月'+c.lunarDay+'日 · '+c.hourZhi+'时');
 return lines;
}
function validHex(hex:any):boolean {
 return object(hex)&&typeof hex.name==='string'&&!!hex.name&&integers(hex.lines,6,0,1)&&same(hex.lines,[...(trigramLines(hex.lo)||[]),...(trigramLines(hex.up)||[])]);
}
/** Format the frozen result only. No casting, PRNG or network call is performed. */
export function smallDivinationWorkspaceText(workspace:SmallDivinationWorkspace):string {
 const s=workspace.state;
 if(!object(s))throw Error('保存工作台缺失');
 if(workspace.kind==='xiaoliuren'){
  const k=s.ke,settings=s.settings;
  if(!object(k)||!object(settings)||!object(s.inputs)||!['main','dao'].includes(k.school)||k.school!==settings.school||typeof settings.showOneThree!=='boolean'||!integers(k.nums,3,1,100000)||!object(k.analysis)||!Array.isArray(k.chuan)||k.chuan.length!==3||k.chuan.some((n:any)=>!(k.school==='dao'?DAO_RING:MAIN_RING).includes(n))||!['time','manual'].includes(k.numsFrom)||!matchesMoment(workspace.params,s.moment))throw Error('小六壬保存课式不完整');
  if(k.numsFrom==='time'&&(k.momentKey!==JSON.stringify(s.moment)||!s.course||!same(k.nums,[s.course.lunarMonth,s.course.lunarDay,s.course.hourNum])))throw Error('小六壬占时三数与保存历法不一致');
  return buildXiaoLiuRenSnapshotText(k,s.inputs.askEvent,{timeLines:smallDivinationTimeLines(s,true),showOneThree:settings.showOneThree,numsFrom:k.numsFrom});
 }
 if(workspace.kind==='feigong'){
  const j=s.ju,f=s.form;
  if(!object(j)||!object(f)||!object(j.tianGan?.gongGan)||!object(j.tianGan?.ganGong)||!Array.isArray(j.tianGan?.zhongGong)||!object(j.baMen?.gongMen)||!object(j.baMen?.menGong)||!object(j.yuanShen)||!object(j.tianXing)||!Array.from('子丑寅卯辰巳午未申酉戌亥').includes(j.qiZhi)||!matchesMoment(workspace.params,s.moment)||s.castMoment!==JSON.stringify(s.moment)||!['hour','manualZhi','manualNum','yearZhi'].includes(f.qiMode)||!['zheng','yi'].includes(f.koujing)||!['male','female'].includes(f.gender)||!Number.isInteger(f.month)||f.month<1||f.month>12)throw Error('飞宫保存盘面不完整');
  return buildFeiGongSnapshotText(j,{askEvent:f.ask,mingAge:Number(f.age)||null,mingGender:f.gender,liuYueMonth:f.month,koujing:f.koujing,timeLines:smallDivinationTimeLines(s)});
 }
 const q=s.qi;
 if(s.moment&&!matchesMoment(workspace.params,s.moment))throw Error('小成图占问时地与保存资料不一致');
 if(!validHex(q?.ben)||!validHex(q?.zhi)||!QIGUA_FA_OPTIONS.some(v=>v.value===q.mode)||!GONG_LIST.includes(s.yongGong)||!['zheng','yiwen'].includes(s.koujing)||!object(s.kline)||!['','阳','阴','doji'].includes(s.kline.body)||typeof s.kline.upper!=='boolean'||typeof s.kline.lower!=='boolean')throw Error('小成图保存卦象不完整');
 const moving=q.dongYaos||[];
 if(!Array.isArray(moving)||new Set(moving).size!==moving.length||moving.some((n:any)=>!Number.isInteger(n)||n<1||n>6)||(q.mode!=='stock'&&!same(q.zhi.lines,q.ben.lines.map((n:number,i:number)=>moving.includes(i+1)?1-n:n))))throw Error('小成图保存动爻与之卦不一致');
 const kline={body:s.kline.body,upper:s.kline.upper,lower:s.kline.lower};
 const view=buildXiaoChengTuView({qi:q,yongGong:s.yongGong,piKoujing:s.koujing,askEvent:s.askEvent,kline});
 if(!view?.pan)throw Error('小成图保存盘面不可用');
 return buildXiaoChengTuSnapshotText(view.pan,q,{yongGong:view.yongGong,piKoujing:s.koujing,askEvent:s.askEvent,kline:klineOpt(kline),timeLines:s.moment?smallDivinationTimeLines(s):[]});
}
/** Metadata is tied to the exact visible workspace, including the frozen result. */
export function smallDivinationSnapshotMeta(chart:any,state:Record<string,any>,text:string):Record<string,unknown> {
 const params={...chart.params,...(state.moment||{}),...(chart.kind==='xiaochengtu'&&state.moment?{ad:state.moment.date.startsWith('-')?-1:1}:{})};
 const workspace:SmallDivinationWorkspace={kind:chart.kind,params,state:clone(state),snapshotText:text.trim()};
 return {sourceSignature:sourceSignature(chart),smallDivinationSourceKey:smallDivinationSourceKey(chart),smallDivinationWorkspace:workspace};
}
export function readSmallDivinationWorkspace(chart:any):SmallDivinationWorkspace|null {
 try{
  if(!SMALL_DIVINATION_KEYS.includes(chart?.kind)||!validPlace(placeFrom(chart?.params||{})))return null;
  let w=chart.result?.workspace as SmallDivinationWorkspace|undefined;
  if(chart.result?.schema!==schema){
   // Older XiaoChengTu cases already carry a frozen qi. Preserve this established format.
   const r=chart.result,o=r?.options||{},q=r?.qi;
   if(chart.kind!=='xiaochengtu'||!q)return null;
   const state={fa:q.mode,input:{...DEFAULT_INPUT,up:q.ben?.up,lo:q.ben?.lo,dongYaos:q.dongYaos||[],counts:q.counts||DEFAULT_INPUT.counts},qi:q,yongGong:Number(o.yongGong)||1,koujing:o.piKoujing==='yiwen'?'yiwen':'zheng',kline:o.kline||{body:'',upper:false,lower:false},askEvent:r.askEvent||'',tabKey:'tuidao'};
   w={kind:chart.kind,params:chart.params,state,snapshotText:''};w.snapshotText=smallDivinationWorkspaceText(w);
  }
  if(!w||w.kind!==chart.kind||!same(w.params,chart.params)||typeof w.snapshotText!=='string'||!w.snapshotText.trim()||w.snapshotText.length>512_000||smallDivinationWorkspaceText(w).trim()!==w.snapshotText.trim())return null;
  return w;
 }catch{return null;}
}
export function smallDivinationCaseForArchive(chart:Chart,record:TechniqueSnapshotRecord|null):Chart {
 if(!record||record.module!==chart.kind||record.invalidated||record.meta?.sourceSignature!==sourceSignature(chart)||record.meta?.smallDivinationSourceKey!==smallDivinationSourceKey(chart))throw Error('当前术数尚未成盘，请等待完整判读后保存。');
 const workspace=record.meta.smallDivinationWorkspace as SmallDivinationWorkspace|undefined;
 const saved={...chart,recordType:'case',params:workspace?.params,result:{schema,workspace}} as Chart;
 if(!readSmallDivinationWorkspace(saved)||workspace?.snapshotText.trim()!==record.content.trim())throw Error('保存盘面或判读与当前工作台不一致，请重新起盘。');
 return clone(saved);
}
export function buildSavedSmallDivinationContext(chart:any,key:SmallDivinationKey){
 const workspace=smallDivinationCaseKey(chart)===key?readSmallDivinationWorkspace(chart):null;
 return workspace?{status:'ready' as const,content:workspace.snapshotText.trim()}:{status:'missing' as const,content:'未提供：保存工作台缺失或与盘面不一致'};
}
