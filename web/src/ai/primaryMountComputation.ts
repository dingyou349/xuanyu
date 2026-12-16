import {invokeAstroPredictiveNative} from '../direction/astroPredictiveNativeRpc';
import {normalizeOriginalPdSettings} from '../direction/pdOriginalSettings';
import {parsePdCustomTerms, readSavedPdCustomTerms} from '../direction/pdOriginalCustomTerms';
import {buildVerifiedAstroRadix} from '../renderers/astro/astroOriginalRadixParams';
import {natalChatObjFrom} from './original/predictive/panelAdapters';
import {buildPrimaryDirectMountSnapshotText} from './original/astro/primaryDirectMountSnapshot';
import {buildPrimaryDirChartMountSnapshotText} from './original/astro/primaryDirChartMountSnapshot';
import {normalizePdType,pdDisplayMethod} from './original/astro/primaryMountDirectionSync';
import {civilInputMomentWallMs} from '../platform/calendar/civilCalendar';
import {shiftAstroCivilTime} from '../renderers/astroSettings/astroCivilStep';
import {canonicalSourceValue} from './sourceIdentity';

type Data = Record<string, unknown>;
type Invoke = (endpoint:string, payload:{ method:string; params:Data }) => Promise<unknown>;
type Options = {signal?:AbortSignal; invoke?:Invoke; displayCoordinates?:{lat?:unknown;lon?:unknown}};
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

function settingsOf(raw:Data):Data {
  const s=normalizeOriginalPdSettings(raw);
  return {
    pdMethod:s.pdMethod,pdProjection:s.pdProjection,pdFrame:s.pdFrame,pdGeometry:s.pdGeometry,
    pdFramework:s.pdFramework,pdTimeKey:s.pdTimeKey,pdTimeKeyCustom:s.pdTimeKeyCustom,
    pdtype:normalizePdType(s.pdtype),pdDirect:s.pdDirect?1:0,pdConverse:s.pdConverse?1:0,
    pdYears:s.pdYears,pdAntiscia:s.pdAntiscia?1:0,pdTerms:s.pdTerms?1:0,
    pdParallel:s.pdParallel?1:0,pdRaptParallel:s.pdRaptParallel?1:0,
    pdSignificators:s.pdSignificators,pdPromissorTypes:s.pdPromissorTypes,termsVariant:s.termsVariant,
    pdAspectSide:s.pdAspectSide,pdTradConverse:s.pdTradConverse?1:0,pdPromAspectLat:s.pdPromAspectLat,
    ...Object.fromEntries(Object.entries(s.pdPointOptions).map(([key,value])=>[key,value?1:0])),
    pdYearDays:s.pdYearDays,pdSolarArcRegressive:s.pdSolarArcRegressive?1:0,
    showPdBounds:raw.showPdBounds===0||raw.showPdBounds==='0'||raw.showPdBounds===false?0:1,
  };
}
function customTerms(natal:Data, raw:Data, settings:Data):Data {
  if(settings.termsVariant!==4 || !(settings.pdTerms || settings.pdFramework==='bounds')) return {};
  const table=parsePdCustomTerms(readSavedPdCustomTerms(natal,raw));
  return {customTermsDay:table.day,customTermsNight:table.night};
}

/** Check the returned natal metadata as well as the source-side parameters. */
function verifiedNatal(natal:Data,raw:Data) {
  const verified=buildVerifiedAstroRadix(natal,raw);
  if(!verified.hasBirth) throw Error(verified.reason || '主限法缺少真实本命盘');
  const payload=asRec(natal.result ?? natal);
  const payloadParams=asRec(payload.params);
  if(!payload.params || !payload.chart) throw Error('主限法缺少真实本命盘来源');
  if(payloadParams.birth) {
    const birth=normalizedMoment(payloadParams.birth,payloadParams.ad??asRec(payloadParams.options).ad);
    const requested=normalizedMoment(`${verified.params.date} ${verified.params.time}`);
    if(!birth || birth!==requested) throw Error('本命出生时间与所选命盘不一致');
  }
  const echo=buildVerifiedAstroRadix({params:payloadParams,chart:payload.chart},verified.params);
  if(!echo.hasBirth) throw Error(echo.reason || '本命盘来源与所选命盘不一致');
  const chart=asRec(natalChatObjFrom(natal));
  const innerChart=asRec(chart.chart);
  const objects=innerChart.objects,houses=innerChart.houses;
  if(!Array.isArray(objects)||!Array.isArray(houses)||houses.length!==12 ||
     new Set(houses.map((h:unknown)=>asRec(h).id)).size!==12 ||
     houses.some((rawH:unknown)=>{const h=asRec(rawH);return !/^House(?:[1-9]|1[0-2])$/.test(String(h.id)) || h.lon==null || !Number.isFinite(Number(h.lon));}) ||
     !['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Asc','MC'].every(id=>objects.some((rawO:unknown)=>{
       const o=asRec(rawO);
       return o.id===id && o.lon!=null && Number.isFinite(Number(o.lon)) && o.sign && o.signlon!=null && Number.isFinite(Number(o.signlon));
     })))
    throw Error('主限法本命星体或宫位不完整');
  return {verified,chart};
}

const CORE_PD_OBJECTS=new Set(['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','Pars Fortuna','Asc','MC','Vertex']);
function baseDirectionObjectId(value:unknown):string {
  const parts=String(value||'').split('_');
  if(parts.length<3) return parts.length===2 && ['A','C'].includes(parts[0]!) ? parts[1]! : String(value||'').trim();
  return parts[0]==='T' ? parts[1]! : parts.slice(1,-1).join('_').trim();
}
function normalizedMoment(value:unknown,ad?:unknown):string|null {
  const raw=String(value??'').trim();
  const effective=raw && !raw.startsWith('-') && Number(ad)<0 ? `-${raw.replace(/^\+/,'')}` : raw;
  const match=/^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(effective);
  if(!match || !Number.isFinite(civilInputMomentWallMs(match[0]))) return null;
  const pad=(v:string)=>v.padStart(2,'0');
  const year=match[1]!.startsWith('-') ? `-${match[1]!.slice(1).padStart(4,'0')}` : match[1]!.padStart(4,'0');
  return `${year}-${pad(match[2]!)}-${pad(match[3]!)} ${pad(match[4]!)}:${match[5]}:${match[6]||'00'}`;
}
function primaryChartTarget(chart:Data,settings:Data,raw:Data,birth:Data):{datetime:string;dirZone:string} {
  if(raw.datetime!==undefined && raw.datetime!==null && String(raw.datetime).trim()) {
    const datetime=normalizedMoment(raw.datetime);
    if(!datetime) throw Error('主限法盘目标时间无效');
    return {datetime,dirZone:String(birth.zone)};
  }
  const predictives=asRec(chart.predictives);
  const rows=Array.isArray(predictives.primaryDirection)?predictives.primaryDirection:[];
  const core=pdDisplayMethod(settings.pdMethod,settings.pdProjection)==='core_alchabitius';
  for(const row of rows) {
    if(!Array.isArray(row)) continue;
    const ids=[String(row[1]||''),String(row[2]||'')];
    const isBounds=ids.some(id=>id.startsWith('T_'));
    if((!settings.showPdBounds && isBounds) || (core && (isBounds || ids.some(id=>/^[AC]_/.test(id) || !CORE_PD_OBJECTS.has(baseDirectionObjectId(id)))))) continue;
    const datetime=normalizedMoment(row[4]);
    if(datetime) return {datetime,dirZone:'+00:00'};
  }
  const next=shiftAstroCivilTime(String(birth.date),String(birth.time),'1d',1);
  return {datetime:`${next.date} ${next.time}`,dirZone:'+00:00'};
}
function coordinate(value:unknown,axis:'lat'|'lon'):number {
  const s=String(value??'').trim();
  const match=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  if(match){
    if(!(axis==='lat'?/^[ns]$/i:/^[ew]$/i).test(match[2]!) || Number(match[3])>=60 || Number(match[4]||0)>=60) return NaN;
    const n=Number(match[1])+Number(match[3])/60+Number(match[4]||0)/3600;
    return /[sw]/i.test(match[2]!)?-n:n;
  }
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;
}

/** Preserve an explicitly saved compass spelling only when it denotes the
 * very coordinates returned by the natal calculation. */
function withDisplayCoordinates(chart:Data, coordinates?:Options['displayCoordinates']):Data {
  if (!coordinates) return chart;
  const params={...asRec(chart.params)};
  for (const axis of ['lat','lon'] as const) {
    const input=coordinates[axis];
    const actual=params[axis] ?? params[axis==='lat'?'latitude':'longitude'];
    if (typeof input==='string' && /^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/i.test(input.trim()) &&
        Math.abs(coordinate(input,axis)-coordinate(actual,axis))<1e-8) params[axis]=input.trim();
  }
  return {...chart,params};
}

/** Rebuild the reference's natal and directed positions for the selected moment. */
export async function computePrimaryDirChartMount(natal:Data,raw:Data,options:Options={}):Promise<string> {
  if(options.signal?.aborted) throw Error('计算已取消');
  const checked=verifiedNatal(natal,raw);
  const {verified}=checked, chart=withDisplayCoordinates(checked.chart,options.displayCoordinates);
  const natalParams=asRec(natal.params);
  const settings=settingsOf({...asRec(chart.params),...asRec(natalParams.options),...natalParams,...raw});
  const {datetime,dirZone}=primaryChartTarget(chart,settings,raw,verified.params);
  const direction=raw.direction==null || raw.direction==='' ? 'direct' : String(raw.direction);
  if(!['direct','converse'].includes(direction)) throw Error('主限法盘方向无效');
  if(settings.pdTimeKey==='User' && raw.pdTimeKeyCustom!=null && raw.pdTimeKeyCustom!=='' && settings.pdTimeKeyCustom==null)
    throw Error('主限法盘自定义换算值无效');
  const lat=coordinate(verified.params.lat,'lat'),lon=coordinate(verified.params.lon,'lon');
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180) throw Error('主限法盘本命经纬度无效');
  const params={...verified.params,lat,lon,datetime,dirZone,direction,pdtype:0,
    pdMethod:settings.pdMethod,pdProjection:settings.pdProjection,pdGeometry:settings.pdGeometry,
    pdFrame:settings.pdFrame,pdTimeKey:settings.pdTimeKey,pdYearDays:settings.pdYearDays,
    pdSolarArcRegressive:settings.pdSolarArcRegressive,
    ...(settings.pdTimeKey==='User' && settings.pdTimeKeyCustom ? {pdTimeKeyCustom:settings.pdTimeKeyCustom} : {})};
  const invoke=options.invoke || invokeAstroPredictiveNative;
  const result=asRec(await invoke('astro_predictive_native',{method:'primary_directed_chart',params}));
  if(options.signal?.aborted) throw Error('计算已取消');
  const expectedTime=civilInputMomentWallMs(datetime),returnedTime=civilInputMomentWallMs(result.date);
  const resChart=asRec(result.chart), resPos=asRec(result.pos);
  const objects=resChart.objects,houses=resChart.houses;
  if(!Number.isFinite(returnedTime)||Math.abs(expectedTime-returnedTime)>1000 || result.arc==null || !Number.isFinite(Number(result.arc)) ||
     result.converse!==(direction==='converse') || resPos.lat==null || resPos.lon==null ||
     !Number.isFinite(Number(resPos.lat)) || !Number.isFinite(Number(resPos.lon)) ||
     Math.abs(Number(resPos.lat)-lat)>1e-6 || Math.abs(Number(resPos.lon)-lon)>1e-6 ||
     !Array.isArray(houses)||houses.length!==12||new Set(houses.map((h:unknown)=>asRec(h).id)).size!==12 ||
     houses.some((rawH:unknown)=>{const h=asRec(rawH);return !/^House(?:[1-9]|1[0-2])$/.test(String(h.id)) || h.lon==null || !Number.isFinite(Number(h.lon));}) ||
     !Array.isArray(objects)||!['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Asc','MC'].every(id=>objects.some((rawO:unknown)=>{
       const o=asRec(rawO);
       return o.id===id && o.lon!=null && Number.isFinite(Number(o.lon)) && o.sign && o.signlon!=null && Number.isFinite(Number(o.signlon));
     })))
    throw Error('主限法盘返回的时间、地点、方向或盘面不完整');
  const content=String(buildPrimaryDirChartMountSnapshotText(chart,datetime,Number(result.arc),result,{...settings,direction})||'').trim();
  if(!content.includes('[本命盘配置]')||!content.includes('[主限法盘配置]')||!content.includes('[主限法盘说明]'))
    throw Error('主限法盘快照缺少必要段落');
  return content;
}

/** Effective source-specific settings plus the export minute and optional custom bounds. */
export function primaryMountSettingsFingerprint(source:Data|null, keys?:readonly string[]):string|null {
  if(!source || (keys && !keys.some(key=>key==='primarydirect'||key==='primarydirchart'))) return null;
  const selected=keys || ['primarydirect','primarydirchart'];
  const resParams=asRec(asRec(source.result).params);
  const srcParams=asRec(source.params);
  const srcSettings=asRec(source.settings);
  const base={...asRec(resParams.options),...resParams,...asRec(srcParams.options),...srcParams,...srcSettings};
  const result:Data={};
  for(const key of ['primarydirect','primarydirchart']) if(selected.includes(key)) {
    const raw={...base,...asRec(srcSettings[key])};
    const settings=settingsOf(raw);
    let custom:unknown=null;
    try {custom=customTerms(source,raw,settings);} catch {custom='invalid';}
    result[key]={settings,custom,...(key==='primarydirect'?{minute:Math.floor(Date.now()/60000)}:
      {datetime:raw.datetime??null,direction:raw.direction??'direct'})};
  }
  return canonicalSourceValue(result);
}

/** Recalculate the complete primary-direction table for this natal chart. */
export async function computePrimaryDirectMount(natal:Data, raw:Data, options:Options={}):Promise<string> {
  if(options.signal?.aborted) throw Error('计算已取消');
  const checked=verifiedNatal(natal,raw);
  const {verified}=checked, chart=withDisplayCoordinates(checked.chart,options.displayCoordinates);
  const natalParams=asRec(natal.params);
  const chartParams=asRec(chart.params);
  const input={...chartParams,...asRec(natalParams.options),...natalParams,...raw};
  const settings=settingsOf(input);
  const terms=customTerms(natal,input,settings);
  const params={...verified.params,...settings,...terms};
  const invoke=options.invoke || invokeAstroPredictiveNative;
  const result=asRec(await invoke('astro_predictive_native',{method:'primary_direction',params}));
  if(options.signal?.aborted) throw Error('计算已取消');
  const rows=Array.isArray(result.pd)?result.pd:result.pdlist;
  if(!Array.isArray(rows) || rows.some((row:unknown)=>!Array.isArray(row)||row.length<5 ||
    row[0]===null||row[0]===''||!Number.isFinite(Number(row[0])) ||
    typeof row[1]!=='string'||!row[1]||typeof row[2]!=='string'||!row[2]||typeof row[4]!=='string'))
    throw Error('主限法未返回完整的真实事件表');
  const birth=chartParams.birth || `${verified.params.date.replace(/\//g,'-')} ${verified.params.time}`;
  const content=String(buildPrimaryDirectMountSnapshotText({...chart,
    params:{...chartParams,birth,...settings},predictives:{...asRec(chart.predictives),primaryDirection:rows}})||'').trim();
  if(!content.includes('[主限法设置]')||!content.includes('[主限法表格]')||!content.includes('[方法说明]'))
    throw Error('主限法快照缺少必要段落');
  return content;
}
