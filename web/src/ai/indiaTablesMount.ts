import {sourceSignature} from './sourceIdentity';
import {buildExtraTableLines,buildYogaTableLines,buildTransitEventLines} from '../platform/india/indiaTableText';
import {buildIndiaTransitRequest,indiaTransitRequestKey} from '../platform/india/indiaTransit';
import {getIndiaTransitEntry,loadIndiaTransit} from '../platform/india/indiaTransitStore';
import {readIndiaTableSettings,resolveIndiaTransitSelection} from '../platform/india/indiaTableSettings';

type Data=Record<string,unknown>;
const asRec=(v:unknown):Data=>v&&typeof v==='object'&&!Array.isArray(v)?(v as Data):{};
export const INDIA_SNAPSHOT_MODULES=['indiachart','indiachart_current','vedic','nakshatra','dasha','indiazeri'];
export function indiaTableCalculationFingerprint(keys:readonly string[]){
  if(!keys.some(key=>INDIA_SNAPSHOT_MODULES.includes(key)))return null;
  return {...resolveIndiaTransitSelection(),tripataki:readIndiaTableSettings().indiaStageMode==='tripataki'};
}
export function indiaTablesFingerprint(params:Data,now=Date.now()):string{
  return JSON.stringify([indiaTransitRequestKey(buildIndiaTransitRequest(params,undefined,now)),indiaTableCalculationFingerprint(['indiachart'])]);
}
export function indiaTablesSnapshotMeta(source:Data,params:Data){
  return {sourceSignature:sourceSignature(source),indiaParams:params,indiaTablesFingerprint:indiaTablesFingerprint(params)};
}
export function indiaSnapshotFields(params:Data):Data{
  const fields:Data=Object.fromEntries(Object.entries(params).map(([key,value])=>[key,{value}]));
  fields.date={value:{format:()=>params.date}};
  fields.time={value:{format:()=>params.time}};
  fields.indiaDashaSystem={value:params.dashaSystem??params.indiaDashaSystem};
  fields.indiaDashaVariants={value:params.dashaVariants??params.indiaDashaVariants};
  return fields;
}

/** India calculation forces sidereal/India houses, while the reference's
 * duplicated generic information uses the original record's western fields. */
export function indiaReferenceSnapshotFields(params:Data,source:Data):Data{
  const srcParams=asRec(source?.params),srcSettings=asRec(source?.settings);
  const record={...asRec(srcParams.options),...srcParams,...srcSettings,...asRec(srcSettings.india)};
  return {...indiaSnapshotFields(params),hsys:{value:record.hsys??1},zodiacal:{value:record.zodiacal??0}};
}

/** Keep the vendored legacy builder intact and insert new 3.14 sections after Yogas. */
export function addIndiaTableSections(text:string,jyotish:Data):string{
  const sections=[['Yoga 判定表',buildYogaTableLines(jyotish?.yogaTable)],['印占补充表',buildExtraTableLines(jyotish?.extraTables)]] as const;
  const added=sections.filter(([title,lines])=>lines.length&&!text.includes(`[${title}]`)).map(([title,lines])=>`[${title}]\n${lines.join('\n')}`).join('\n\n');
  if(!added)return text;
  const anchor=text.indexOf('[瑜伽格局 Yogas]');
  const tail=anchor>=0?/\n\[[^\n]+\]\n/.exec(text.slice(anchor+1)):null;
  const afterYoga=tail?anchor+1+tail.index:-1;
  const beforeUpagraha=text.indexOf('[副星 Upagraha]');
  const at=afterYoga>=0?afterYoga:beforeUpagraha>=0?beforeUpagraha:text.length;
  return [text.slice(0,at).trimEnd(),added,text.slice(at).trimStart()].filter(Boolean).join('\n\n');
}
export function appendAvailableIndiaTransit(text:string,params:Data):string{
  const entry=getIndiaTransitEntry(buildIndiaTransitRequest(params));
  if(!entry||text.includes('[穿界时刻]'))return text;
  return `${text.trim()}\n\n[穿界时刻]\n${buildTransitEventLines(entry).join('\n')}`;
}
export async function appendIndiaTransitSnapshot(text:string,params:Data,options:{signal?:AbortSignal}={}):Promise<{content:string;complete:boolean}>{
  if(options.signal?.aborted)throw Error('计算已取消');
  const fingerprint=indiaTablesFingerprint(params);
  const unchanged=()=>{
    if(options.signal?.aborted)throw Error('计算已取消');
    if(indiaTablesFingerprint(params)!==fingerprint)throw Error('出生资料、设置或日期已变化，请重新计算');
  };
  try{
    await loadIndiaTransit(buildIndiaTransitRequest(params));
    unchanged();
    return {content:appendAvailableIndiaTransit(text,params),complete:true};
  }catch(error){
    unchanged();
    return {content:`${text.trim()}\n\n[穿界时刻未提供]\n穿界计算失败，请到行运页重试。`,complete:false};
  }
}
