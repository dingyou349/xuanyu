import {invokeAstroPredictiveNative} from '../direction/astroPredictiveNativeRpc';
import {civilInputDateKey,civilInputMomentWallMs} from '../platform/calendar/civilCalendar';
import {convertLatToStr,convertLonToStr} from '../platform/horary/astroHelper.js';
import {buildVerifiedAstroRadix,zodiacalCode} from '../renderers/astroOriginalRadixParams';
import {CLASSICAL_PARAM_SPEC} from '../renderers/astroClassical/classicalParamSpec';
import {ayanamsaParamOf,canonicalAyanamsa} from '../renderers/astroSettings/astroCustomAyanamsa';
import {buildAstroSnapshotContent} from './original/astro/astroAiSnapshot';
import {derivedPointName, derivedSignPosition} from './original/astro/derivedAstroSpecialty';
import {astroChartObjectOf,matchingCoordinateLabel} from './original/astro/astroSnapshotPersist';
import {divisionalSettingsFingerprint} from './divisionalMountComputation';
import {canonicalSourceValue} from './sourceIdentity';
import {relocationSessionOverride} from './relocationSessionTarget';
import {appendRelocationExtras} from './relocationExtras';
import {relocationExtrasFingerprint} from './relocationSettings';

type Data=Record<string,any>;
type Options={signal?:AbortSignal;invoke?:(endpoint:string,payload:any)=>Promise<any>;displayCoordinates?:{lat?:unknown;lon?:unknown}};
const ANGLES=['Asc','MC','Desc','IC'];
const REQUIRED=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn',...ANGLES];
const SIGNS=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const CALCULATION_KEYS=[...CLASSICAL_PARAM_SPEC.map(spec=>[spec.key,spec.backendKey??spec.key] as const),
  ...['tradition','strongRecption','simpleAsp','virtualPointReceiveAsp','orbs','orbScale','customTermsDay','customTermsNight'].map(key=>[key,key] as const)];

function settingValue(source:Data|undefined,keys:readonly string[]):unknown {
  for(const part of [source,source?.options]) for(const key of keys) {
    const value=part?.[key];
    if(value!==undefined&&value!==null&&value!=='') return value;
  }
  return undefined;
}
function sameSetting(left:unknown,right:unknown):boolean {
  const normalized=(v:unknown)=>typeof v==='boolean'?Number(v):typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim())?Number(v):v;
  return canonicalSourceValue(normalized(left))===canonicalSourceValue(normalized(right));
}
function verifyCalculationSettings(natal:Data,actual:Data,raw:Data):void {
  for(const keys of CALCULATION_KEYS){
    const wanted=settingValue(raw,keys);
    if(wanted===undefined) continue;
    for(const source of [natal.params,actual]){
      const prior=settingValue(source,keys);
      if(prior!==undefined&&!sameSetting(prior,wanted)) throw Error(`本命${keys[0]}设置与来源不一致，需先重排本命盘`);
    }
  }
}

function coordinate(value:unknown,axis:'lat'|'lon'):number {
  const s=String(value??'').trim();
  const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  let n:number;
  if(m){
    if(!(axis==='lat'?/^[ns]$/i:/^[ew]$/i).test(m[2]!)||Number(m[3])>=60||Number(m[4]||0)>=60) return NaN;
    n=(Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600)*(/[sw]/i.test(m[2]!)?-1:1);
  } else n=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;
  return Number.isFinite(n)&&Math.abs(n)<=(axis==='lat'?90:180)?n:NaN;
}
function equalCoordinate(left:unknown,right:unknown,axis:'lat'|'lon'):boolean {
  const a=coordinate(left,axis),b=coordinate(right,axis);
  return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8;
}
function validZone(value:unknown):boolean {
  const match=/^([+-])(\d{2}):?(\d{2})$/.exec(String(value??'').trim());
  if(!match) return false;
  const hours=Number(match[2]),minutes=Number(match[3]);
  return hours<=14&&minutes<60&&(hours!==14||minutes===0);
}
function sameZone(left:unknown,right:unknown):boolean {
  return validZone(left)&&validZone(right)&&String(left).replace(':','')===String(right).replace(':','');
}
function moment(value:unknown,ad?:unknown):number {
  const parts=/^(\S+)[ T](\S+)$/.exec(String(value??'').trim());
  return parts?civilInputMomentWallMs(`${civilInputDateKey(parts[1],ad)} ${parts[2]}`):NaN;
}
function sameMoment(left:unknown,right:unknown,leftAd?:unknown,rightAd?:unknown):boolean {
  const a=moment(left,leftAd),b=moment(right,rightAd);
  return Number.isFinite(a)&&Number.isFinite(b)&&a===b;
}
function completeChart(chart:Data):boolean {
  const objects=chart?.objects,houses=chart?.houses;
  if(!Array.isArray(objects)||!Array.isArray(houses)||houses.length!==12||
    new Set(objects.map((o:Data)=>o?.id)).size!==objects.length||new Set(houses.map((h:Data)=>h?.id)).size!==12||
    houses.some((h:Data)=>!/^House(?:[1-9]|1[0-2])$/.test(String(h?.id))||typeof h.lon!=='number'||!Number.isFinite(h.lon))) return false;
  return REQUIRED.every(id=>{
    const o=objects.find((v:Data)=>v?.id===id);
    return o&&typeof o.lon==='number'&&Number.isFinite(o.lon)&&o.lon>=0&&o.lon<360&&
      o.sign===SIGNS[Math.floor(o.lon/30)]&&typeof o.signlon==='number'&&Number.isFinite(o.signlon)&&
      Math.abs(o.signlon-o.lon%30)<1e-7;
  });
}
function sourceOf(natal:Data,raw:Data):{request:Data;chart:Data} {
  const verified=buildVerifiedAstroRadix(natal,raw);
  if(!verified.hasBirth) throw Error(verified.reason||'重置盘缺少真实本命来源');
  const payload=natal?.result??natal,actual=payload?.params;
  if(!actual||!payload?.chart||actual.hsys==null||actual.hsys===''||zodiacalCode(actual.zodiacal??actual.options?.zodiacal)===null)
    throw Error('重置盘缺少本命来源参数');
  const echoed=buildVerifiedAstroRadix({params:actual,chart:payload.chart},verified.params);
  if(!echoed.hasBirth) throw Error(echoed.reason||'本命来源不一致');
  verifyCalculationSettings(natal,actual,raw);
  const expected=`${verified.params.date} ${verified.params.time}`;
  if((actual.birth&&!sameMoment(actual.birth,expected,actual.ad??actual.options?.ad,verified.params.ad??verified.params.options?.ad))||
    !Number.isFinite(moment(expected,verified.params.ad??verified.params.options?.ad))||
    !sameZone(actual.zone,verified.params.zone)||!equalCoordinate(actual.lat??actual.latitude,verified.params.lat,'lat')||
    !equalCoordinate(actual.lon??actual.longitude,verified.params.lon,'lon')||
    zodiacalCode(payload.chart.zodiacal)!==zodiacalCode(actual.zodiacal??actual.options?.zodiacal)||!completeChart(payload.chart))
    throw Error('重置盘本命来源或星体宫位不完整');
  const request={...(verified.params.options||{}),...verified.params,
    lat:actual.lat??actual.latitude,lon:actual.lon??actual.longitude,
    hsys:verified.params.hsys??actual.hsys,zodiacal:verified.params.zodiacal??zodiacalCode(actual.zodiacal),
    siderealAyanamsa:verified.params.siderealAyanamsa??actual.siderealAyanamsa??actual.options?.siderealAyanamsa};
  // A result can echo a non-default setting even when the editable source
  // omitted it; keep that calculated setting when constructing the request.
  for(const keys of CALCULATION_KEYS){
    const stored=settingValue(actual,keys);
    if(stored!==undefined&&settingValue(request,keys)===undefined) request[keys[1]]=stored;
  }
  return {request,chart:payload.chart};
}
function targetOf(raw:Data):{latitude:number;longitude:number;inputLat:string;inputLon:string;relocLat:string;relocLon:string} {
  const lat=coordinate(raw.relocLat,'lat'),lon=coordinate(raw.relocLon,'lon');
  if(!Number.isFinite(lat)||!Number.isFinite(lon)) throw Error('重置盘未提供完整有效目标地点经纬度');
  if(raw.relocZone!==undefined&&raw.relocZone!==null&&String(raw.relocZone).trim()&&!validZone(raw.relocZone))
    throw Error('重置盘目标时区无效');
  const latitude=Number(lat.toFixed(4)),longitude=Number(lon.toFixed(4));
  return {latitude,longitude,inputLat:String(raw.relocLat).trim(),inputLon:String(raw.relocLon).trim(),
    relocLat:convertLatToStr(latitude),relocLon:convertLonToStr(longitude)};
}
function verifyRelocated(result:Data,request:Data,target:ReturnType<typeof targetOf>):void {
  const derived=result?.chart,params=derived?.params;
  if(!params||!(params.relocation===true||params.relocation===1)||
    !sameMoment(params.birth,`${request.date} ${request.time}`,params.ad,request.ad)||!sameZone(params.zone,request.zone)||
    Number(params.hsys)!==Number(request.hsys)||zodiacalCode(params.zodiacal)!==zodiacalCode(request.zodiacal)||
    zodiacalCode(derived.chart?.zodiacal)!==zodiacalCode(request.zodiacal)||
    (zodiacalCode(request.zodiacal)===1&&canonicalAyanamsa(derived.chart?.siderealAyanamsa)!==canonicalAyanamsa(ayanamsaParamOf(request)??'lahiri'))||
    !equalCoordinate(result.natalLat,request.lat,'lat')||!equalCoordinate(result.natalLon,request.lon,'lon')||
    !equalCoordinate(params.natalLat,request.lat,'lat')||!equalCoordinate(params.natalLon,request.lon,'lon')||
    !equalCoordinate(result.relocLat,target.relocLat,'lat')||!equalCoordinate(result.relocLon,target.relocLon,'lon')||
    !equalCoordinate(params.lat,target.relocLat,'lat')||!equalCoordinate(params.lon,target.relocLon,'lon')||
    !completeChart(derived.chart)) throw Error('重置盘回包来源、目标或盘面不完整');
  try {verifyCalculationSettings({params:request},params,request);}
  catch {throw Error('重置盘回包设置与来源不一致');}
}
function angleLines(natal:Data,moved:Data,target:ReturnType<typeof targetOf>):string[] {
  const lines=['[重置盘]',`重置地点：纬 ${target.latitude} / 经 ${target.longitude}`];
  if(matchingCoordinateLabel(target.inputLat,target.relocLat,'lat')===undefined||
    matchingCoordinateLabel(target.inputLon,target.relocLon,'lon')===undefined)
    lines.push(`运算坐标（输入 → 度分）：纬 ${target.inputLat} → ${target.relocLat} / 经 ${target.inputLon} → ${target.relocLon}`);
  for(const id of ANGLES){
    const before=natal.objects.find((o:Data)=>o.id===id),after=moved.objects.find((o:Data)=>o.id===id);
    if(before||after) lines.push(`${derivedPointName(id)}：本命 ${derivedSignPosition(before)} → 重置后 ${derivedSignPosition(after)}`);
  }
  return lines;
}

/** Same UT means the signs are unchanged. House/location predictions stay local. */
export function withNatalPlanetSign(relocated:Data,natal:Data):Data {
  const signs=natal?.result?.predict?.PlanetSign??natal?.predict?.PlanetSign;
  if(relocated?.predict?.PlanetSign||!signs)return relocated;
  return {...relocated,predict:{...relocated.predict,PlanetSign:signs}};
}

/** Target must be explicitly supplied; birth time and zone stay unchanged. */
export async function loadRelocationChart(natal:Data,raw:Data,options:Options={}){
  if(options.signal?.aborted) throw Error('计算已取消');
  const target=targetOf(raw),{request,chart}=sourceOf(natal,raw);
  delete request.relocZone;
  request.relocLat=target.relocLat;request.relocLon=target.relocLon;
  const result:Data=await (options.invoke||invokeAstroPredictiveNative)('astro_predictive_native',{method:'relocation',params:request});
  if(options.signal?.aborted) throw Error('计算已取消');
  verifyRelocated(result,request,target);
  const display={...request};
  for(const axis of ['lat','lon'] as const){
    const input=options.displayCoordinates?.[axis];
    if(typeof input==='string'&&/^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/i.test(input.trim())&&
      equalCoordinate(input,request[axis],axis)) display[axis]=input.trim();
  }
  const fields=Object.fromEntries(Object.entries(display).map(([key,value])=>[key,{value}]));
  const relocated=withNatalPlanetSign(result.chart,natal);
  const buildContent=()=>{
    const base=String(buildAstroSnapshotContent(astroChartObjectOf({result:relocated}),fields)||'').trim();
    if(!base.includes('[起盘信息]')||!base.includes('[宫位宫头]')||!base.includes('[星与虚点]')||!base.includes('[行星]'))
      throw Error('重置盘快照缺少必要段落');
    return [base,angleLines(chart,result.chart.chart,target).join('\n')].join('\n\n');
  };
  const extrasParams:Data={...request,lat:target.relocLat,lon:target.relocLon};
  delete extrasParams.relocLat;delete extrasParams.relocLon;
  return {result:{...result,chart:relocated},params:extrasParams,content:buildContent(),buildContent};
}

/** Geometric/base snapshot also used before optional page sections settle. */
export async function computeRelocationMount(natal:Data,raw:Data,options:Options={}):Promise<string>{
  return (await loadRelocationChart(natal,raw,options)).content;
}

/** Full AI/export result: keep successful sections and expose partial status. */
export async function computeRelocationMountResult(natal:Data,raw:Data,options:Options={}){
  const loaded=await loadRelocationChart(natal,raw,options);
  return appendRelocationExtras(loaded.content,loaded.params,options.signal);
}

/** Include explicit target and formatter globals; combine with normal natal identity. */
export function relocationMountSettingsFingerprint(source:Data|null,keys?:readonly string[]):string|null {
  if(!source||(keys&&!keys.includes('relocation'))) return null;
  const raw={...source.result?.params?.options,...source.result?.params,...source.params?.options,...source.params,
    ...source.settings,...source.settings?.relocation};
  const override=relocationSessionOverride(source);
  const target=override.active ? {lat:override.target?.relocLat??null,lon:override.target?.relocLon??null,zone:null}
    : {lat:raw.relocLat??null,lon:raw.relocLon??null,zone:raw.relocZone??null};
  return canonicalSourceValue({target,
    formatter:divisionalSettingsFingerprint(['hellenastro']),extras:relocationExtrasFingerprint(raw)});
}
