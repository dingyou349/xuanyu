import {classicalBackendOverrides,classicalGlobalValue} from '../../renderers/astroClassical/classicalChartGlobals';
import {mundaneCycleRequestFields,mundaneCycleTable} from './mundaneCycleText';
import {resolveMundaneCycleSettings,type MundaneCyclePreferences,type MundaneCycleYears} from './mundaneCycleSettings';
import {CLASSICAL_PLANETS,finite,integer,longitude,point,signIndex,tableCoordinate,tableSource,tableStamp,text,validTableDate,type TableData} from './tableValidation';
export type MundaneCycleRequest=TableData & {table:string};
export type MundaneCycleResult={table:string;variant:'improved'|'classic';targetYear:number;rows:TableData[];err?:unknown;anchor?:string|null;anchorLon?:number|null;date?:string|null;[key:string]:unknown};
export function buildMundaneCycleRequest(input:TableData,settings:Partial<MundaneCyclePreferences>={},years:MundaneCycleYears={}):MundaneCycleRequest{
  const opts=input.options&&typeof input.options==='object'&&!Array.isArray(input.options)?(input.options as TableData):{};
  const s=resolveMundaneCycleSettings(settings),def=mundaneCycleTable(s.cycleTable),p:TableData={...opts,...input};
  const fields=mundaneCycleRequestFields(s,years) as MundaneCycleRequest;
  if(!p.date&&!p.birth){
    if(def.chart||def.zone)throw Error('这张周期表需要当前事件盘');
    return {targetDate:validTableDate(p.targetDate),...fields};
  }
  const base=tableSource(p),request:MundaneCycleRequest={...base,targetDate:base.date,targetTime:base.time,...fields};
  for(const key of ['hsys','tradition','gpsLat','gpsLon','userAyanT0','userAyanDeg'])if(p[key]!=null)request[key]=p[key];
  Object.assign(request,classicalBackendOverrides((key:string)=>p[key]??classicalGlobalValue(key)));
  return request;
}
export function mundaneCycleRequestKey(request:MundaneCycleRequest):string{
  const normalized:TableData={...request};if(request.lat!=null)normalized.lat=tableCoordinate(request.lat,'lat');if(request.lon!=null)normalized.lon=tableCoordinate(request.lon,'lon');
  return JSON.stringify(Object.keys(normalized).sort().map(key=>[key,normalized[key]]));
}
const YEAR_PLANETS=['thousandLord','turnLord','quarterLord'];
const WORLD_PLANETS=['governor','governorNine','firdariaLord','firdariaMiddle','firdariaLesser','quarterLord'];
const WORLD_DEGREES=['dirYear','profYear','dirMillennium','dirCentury','dirDecade','profMillennium','profCentury','profDecade','firdariaLon','firdariaBig'];
const CONDITIONS=['SIGN','LAT_N','LAT_S','RETRO','STATION','SUB_RADIIS','MORNING','EVENING','ELONG'];
export function validateMundaneCycleResult(value:unknown,request?:MundaneCycleRequest):MundaneCycleResult{
  const r=value as MundaneCycleResult;
  if(!r||typeof r!=='object'||r.err||!text(r.table)||mundaneCycleTable(r.table).value!==r.table||!['improved','classic'].includes(r.variant)||!integer(r.targetYear)||r.targetYear===0||!Array.isArray(r.rows)||r.rows.length>100000)throw Error('世俗周期结果不完整');
  if(request&&(r.table!==request.table||r.variant!==(request.variant||'improved')))throw Error('周期表结果与当前选项不一致');
  const metadata:Record<string,[string,unknown]>={conjunctions:['kind',request?.conjKind],meanConjunctions:['meanTable',request?.meanTable],turns:['flood',request?.flood],firdaria:['level',request?.firdariaLevel],profections:['rate',request?.profRate],era:['eraKind',request?.eraKind],revolution:['ingressPoint',request?.ingressPoint],directions:['mpdKey',request?.mpdKey],weather:['weatherMonths',request?.weatherMonths]};
  const echo=metadata[r.table];if(echo&&(r[echo[0]]===undefined||echo[1]!==undefined&&r[echo[0]]!==echo[1]))throw Error('周期表口径缺失或不一致');
  if(r.anchor!=null&&(!tableStamp(r.anchor)||!longitude(r.anchorLon))||r.date!=null&&!tableStamp(r.date))throw Error('周期表锚点或回归时刻无效');
  const all=(row:TableData,keys:string[],check:(v:unknown)=>boolean)=>keys.every(key=>check(row[key]));
  let previous=-Infinity;
  for(const row of r.rows){
    if(!row||typeof row!=='object')throw Error('周期表含无效行');
    let ok=false;
    switch(r.table){
      case 'conjunctions':ok=tableStamp(row.date)&&longitude(row.lon)&&signIndex(row.sign)&&typeof row.shift==='boolean'&&typeof row.repeat==='boolean';break;
      case 'meanConjunctions':ok=tableStamp(row.date)&&integer(row.id)&&longitude(row.lon)&&signIndex(row.sign);break;
      case 'turns':ok=tableStamp(row.date)&&signIndex(row.sign)&&point(row.lord);break;
      case 'firdaria':ok=tableStamp(row.date)&&(row.lord?point(row.lord):signIndex(row.sign))&&finite(row.years)&&row.years>0;break;
      case 'profections':ok=tableStamp(row.date)&&signIndex(row.sign);break;
      case 'thousands':ok=integer(row.year)&&integer(row.floodYear)&&integer(row.quarterYear,0,89)&&all(row,YEAR_PLANETS,point)&&longitude(row.division)&&longitude(row.turn);break;
      case 'worldYears':ok=integer(row.year)&&integer(row.worldYear,-2000000,2000000)&&integer(row.greatYear,1,1461)&&all(row,WORLD_PLANETS,point)&&all(row,WORLD_DEGREES,longitude)&&finite(row.trepidation)&&integer(row.quarterYear,0,89);break;
      case 'dawr':ok=integer(row.year)&&signIndex(row.sign)&&point(row.lord)&&point(row.quarterLord)&&longitude(row.lon);break;
      case 'era':ok=integer(row.year)&&all(row,['asc','turn','conj','flood'],longitude);break;
      case 'parts':ok=text(row.formula)&&longitude(row.lon)&&signIndex(row.sign);break;
      case 'revolution':ok=typeof row.planet==='string'&&CLASSICAL_PLANETS.includes(row.planet)&&longitude(row.lon)&&signIndex(row.sign)&&typeof row.north==='boolean'&&typeof row.retrograde==='boolean'&&typeof row.relation==='string'&&['morning','evening','station','beams'].includes(row.relation);break;
      case 'lunations':ok=integer(row.relative,-2,2)&&all(row,['new','firstQuarter','full','lastQuarter'],tableStamp)&&finite(row.jd)&&longitude(row.sunLon)&&(row.gap==null||finite(row.gap));break;
      case 'directions':ok=tableStamp(row.date)&&point(row.promissor)&&point(row.significator)&&finite(row.arc)&&row.arc>=0&&row.arc<360&&finite(row.days)&&row.days>=previous&&row.days<=365.25&&finite(row.aspect)&&row.aspect>=0&&row.aspect<=180&&typeof row.side==='string'&&['N','S','D'].includes(row.side)&&typeof row.converse==='boolean';if(ok&&typeof row.days==='number')previous=row.days;break;
      case 'weather':{
        const l=row.lord&&typeof row.lord==='object'&&!Array.isArray(row.lord)?(row.lord as TableData):null;
        const season=row.season&&typeof row.season==='object'&&!Array.isArray(row.season)?(row.season as TableData):null;
        ok=tableStamp(row.date)&&finite(row.jd)&&typeof row.kind==='string'&&['new','full'].includes(row.kind)&&(row.kind==='new'?row.luminary===null:typeof row.luminary==='string'&&['Sun','Moon'].includes(row.luminary))&&longitude(row.lon)&&typeof row.angle==='string'&&['Asc','MC','IC','Desc'].includes(row.angle)&&longitude(row.angleLon)&&point(row.angleRuler)
          &&!!l&&point(l.planet)&&longitude(l.lon)&&finite(l.lat)&&signIndex(l.sign)&&integer(l.phase,1,16)&&text(l.phaseName)&&finite(l.elongation)&&Array.isArray(l.conditions)&&l.conditions.every((c:unknown)=>CONDITIONS.includes(String(c)))
          &&Array.isArray(row.stars)&&row.stars.every((s:unknown)=>{const st=s&&typeof s==='object'&&!Array.isArray(s)?(s as TableData):null;return !!st&&text(st.star)&&Array.isArray(st.natures)&&st.natures.length>0&&st.natures.every(point);})
          &&(row.season==null||!!season&&longitude(season.point)&&tableStamp(season.date));break;
      }
    }
    if(!ok)throw Error(`周期表「${r.table}」的行数据不完整`);
  }
  if(r.table==='lunations'&&r.rows.length!==5||r.table==='parts'&&![0,14].includes(r.rows.length)||r.table==='revolution'&&r.rows.length!==5)throw Error('周期表缺少必要行');
  return r;
}
