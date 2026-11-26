import {ZH_NAMES} from './astroDeckConstants';
// @ts-expect-error shared reference star-name dictionary has no declarations
import {AstroMsg} from '../astroClassical/astroText';
import {tieSort} from '../../platform/relative/stableOrder.js';
import type {Variant,LunarMethod,MidpointCoord,MundoSystem} from './astroChartDetailSettings';
export type ChainRow={planet:string;chain:string[];end:'self'|'loop'};
export type EminenceRow={id:number;test:string;lord:string;hit:boolean};
export type AnatomyRow={point:string;sign:number;region:string;organs:string;house:number};
export type BindhuRow={point:string;lon:number;sign:number;degree:number;a60:number[];a90:number[];a120:number[];a180:number[]};
export type CuspRow={planet:string;house:number;aspect:0|60|90|120|180;orb:number;applying:boolean|null};
export type StarRow={planet:string;star:string;aspect:0|60|90|120|180;orb:number;starLon:number};
export type SectRow={planet:string;east:boolean;horizon:boolean;sign:boolean;quadrant:boolean;hayz:boolean;ex:boolean;almugea:boolean;dustoria:boolean;triplicity:string[]};
export type Hellenistic={predominator:string;triplicity:string[];oversight:string;domicile:string;nextMoon:string;sectTerm:string};
export type SlaveryRow={id:number;test:string;planets:string[]};
export type ConsiderationRow={id:number;test:string;hit:boolean};
export type PersianRow={planet:string;ruler:number;exalt:number;term:number;triplicity:number;face:number;place:number;sum:number};
export type AccidentalRow={planet:string;house:number;speed:number;retro:number;orient:number;sun:number;besieged:number;partile:number;stars:number;moonlight:number;essential:number;sum:number;peregrine:boolean};
export type Temperament={type:1|2|3|4;name:string;votes:[number,number][];warm:number;moist:number};
export type SunPhaseRow={planet:string;phase:number;phaseName:string;elongation:number;hours:number;ratio:number;grade:'heart'|'combust'|'beams'|'free';east:boolean;motion:'direct'|'retrograde'|'station';sacred:'sacred'|'profane'|null;beams:'emerges'|'enters'|null;cardan:number|null;currens:'currens'|'recurrens'|null;nextStation:string|null;nextTurn:'direct'|'retrograde'|null};
export type PlanetDetail={planet:string;lon:number;lat:number;speed:number;accelerating:boolean;speedPct:number;speedMeanPct:number;ra:number;decl:number;phaseAngle:number;phase:number;elongation:number;diameter:number;magnitude:number;azimuth:number;altitude:number;apparentAltitude:number};
export type CrisisRow={step:number;arc:number;jd:number;moonLon:number;critical:boolean;days:number;datetime:string};
export type Crisis={moon:number;rows:CrisisRow[]};
export type FertilityRow={jd:number;moonLon:number;moonSign:number;male:boolean;datetime:string};
export type Fertility={elongation:number;rows:FertilityRow[]};
export type LunarDay={day:number;start:string;end:string;hours:number;current:boolean;phase?:'朔'|'盈'|'望'|'亏'};
export type LunarDays={method:LunarMethod;rows:LunarDay[];newMoon?:string|null;note?:'polar'};
export type HylegRow={school:string;label:string;hyleg:'Sun'|'Moon'|'Asc'|'Syzygy'|'Pars Fortuna'|null;at:number|null;alcocoden:string|null};
export type PerfectionRow={a:string;b:string;aspect:0|60|90|120|180;gap:number;applying:boolean;jd:number;datetime:string};
export type DyneAspect=0|30|45|60|90|120|135|150|180|'parallel'|'contraparallel';
export type AstroDynes={rows:{planet:string;house:number;aspectPower:number;housePower:number;power:number;aspectHarmony:number;dignity:number;harmony:number}[];
 aspects:{a:string;b:string;aspect:DyneAspect;orb:number;power:number;harmony:number}[];
 houses:{house:number;power:number;harmony:number}[];signs:{sign:number;power:number;harmony:number}[]};
export type ReceptionRow={type:number;name:string;a:string;b:string};
export type RelationRow={id:number;name:string;items:(string|[string,string])[]};
export type TopicRow={id:number;topic:string;scores:Record<string,number>;winners:string[]};
export type PatternRow={name:string;corners:string[][]};
export type DegreeQuality={sex:'masculine'|'feminine';lightA:'smoky'|'dark'|'bright'|'void';lightB:'smoky'|'dark'|'bright'|'void'|null;
 wells:number;fortune:number;lame:boolean;deep:boolean;school?:'lilly';lon:number};
export type DegreePoint=DegreeQuality&{point:string};
export type DegreeCusp=DegreeQuality&{house:number;term:string;face:string;duodecimal:number;novenaria:number;mansion:number};
export type MidpointRow={a:string;b:string;midpoint:number;sum:number;house?:number};
export type HourBody={id:string;hourAngle:number;dec:number;hour:number};
export type HourPair={a:string;b:string;gap:number;aspect:0|60|90|120|180|null;orb:number|null};
export type HourAspects={variant:Variant;bodies:HourBody[];pairs:HourPair[]};
export type MundoPosition={point:string;position:number;house:number;inHouse:number};
export type MundoAspect={a:string;b:string;distance:number;aspect:0|60|90|120|180;orb:number};
export type Mundo={system:MundoSystem;positions:MundoPosition[];aspects:MundoAspect[];missing:string[]};
export type Stats=Record<string,Record<string,string[]>>;
export type Details={dispositors:{rows:ChainRow[];final:string|null};eminence:EminenceRow[];
 anatomy:{rows:AnatomyRow[];sixthCusp:{sign:number;region:string};signs:{sign:number;region:string}[]};bindhu:BindhuRow[];stats:Stats;cuspAspects:CuspRow[];starAspects:StarRow[];degrees:{points:DegreePoint[];cusps:DegreeCusp[]};midpoints:{coord:MidpointCoord;rows:MidpointRow[]};hourAspects:HourAspects;inMundo:Mundo;accidental:{rows:AccidentalRow[];geniture:string};temperament:Temperament;sunPhases:SunPhaseRow[];planetDetails:PlanetDetail[];astrodynes:AstroDynes;crisis:Crisis;fertility:Fertility;lunarDays:LunarDays;hyleg:HylegRow[];sect:SectRow[];hellenistic:Hellenistic;slavery:SlaveryRow[];considerations:ConsiderationRow[];persian:PersianRow[];receptions:ReceptionRow[];relations:RelationRow[];topics:TopicRow[];patterns:PatternRow[]};
export const signs=['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
export const aspectNames={0:'合',60:'六合',90:'刑',120:'拱',180:'冲'};
export const dyneAspectNames:Record<DyneAspect,string>={...aspectNames,30:'半六合',45:'半刑',135:'补八分',150:'梅花',parallel:'平行',contraparallel:'反平行'};
export const point=(name:string)=>ZH_NAMES[name]||name;
export const starNames:Record<string,string>={Achernar:'水委一',Alcyone:'昴宿六',Aldebaran:'毕宿五',Algol:'大陵五',Algorab:'轸宿三',Alphecca:'贯索四',Altair:'河鼓二',Antares:'心宿二',Arcturus:'大角',Betelgeuse:'参宿四',Bungula:'南门二',Canopus:'老人',Capella:'五车二',Castor:'北河二',Deneb:'天津四','Deneb Algedi':'垒壁阵四',Denebola:'五帝座一',Fomalhaut:'北落师门',Pollux:'北河三',Procyon:'南河三',Regulus:'轩辕十四',Rigel:'参宿七',Sirius:'天狼',Spica:'角宿一',Vega:'织女一'};
export const starName=(name:string)=>(AstroMsg as Record<string,string>)[name]||starNames[name]||name;
export const seven=new Set(['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn']);
export const hylegSchools=[['ptolemy','托勒密'],['paulus','保罗'],['dorotheus','多罗修斯'],['hermes','赫尔墨斯'],['zoroaster','琐罗亚斯德'],['valens','瓦伦斯'],['ezra','以斯拉'],['lilly','利利'],['hay','哈里'],['omar','奥马尔'],['bonatti','博纳提']];
export const sevenOrder=[...seven];
export const solarPlanets=['Mercury','Venus','Mars','Jupiter','Saturn'];
export const detailPlanets=[...sevenOrder,'Uranus','Neptune','Pluto'];
export const planetDetailNumbers=['lon','lat','speed','speedPct','speedMeanPct','ra','decl','phaseAngle','phase','elongation','diameter','magnitude','azimuth','altitude','apparentAltitude'];
export const motionNames={direct:'顺行',retrograde:'逆行',station:'留'} as const;
export const sacredNames={sacred:'神圣',profane:'亵渎'} as const;
export const beamsNames={emerges:'将出光束',enters:'将入光束'} as const;
export const receptionNames=['守护互容','擢升互容','三分互容','界互容','面互容','陷互容','落互容','同主','同光','同升'];
export const relationNames=['喜乐之位','前进(甲说)','后退(甲说)','前进(乙说)','后退(乙说)','推进本性','推进力量','相位互容','整座互容','慷慨'];
export const topicNames=['灵魂','全盘(加宫位与日时主)','主导星','子女','旅行','职业','朋友','仇敌','手足','母亲','姻缘','水星','上升','月亮','全盘','灵魂(全盘)','财产','事业','各星自身'];
export const patternNames=new Set(['三星聚','四星聚','五星聚','T 三角','大三角','上帝手指','雷神之锤','学习三角甲','学习三角乙','楔形','扇形',
 '大十字','风筝','神秘矩形','硬矩形','聚焦手指','玫瑰结','海伦','双手指','方钥','五分风筝','摇篮','楔形加 T 三角','五芒星','五六形','梯形加轴','六芒星','领结','多组成对']);
export const patternPoints=new Set([...sevenOrder,'Uranus','Neptune','Pluto','North Node','South Node','Asc','MC','Pars Fortuna']);
export const midpointPoints=[...sevenOrder,'Uranus','Neptune','Pluto','North Node','Asc','MC'];
export const midpointPairs=midpointPoints.flatMap((a,i)=>midpointPoints.slice(i+1).map(b=>[a,b]));
export const hourPoints=midpointPoints.slice(0,11);
export const hourPairs=hourPoints.flatMap((a,i)=>hourPoints.slice(i+1).map(b=>[a,b]));
export const mundoPoints=[...sevenOrder,'Uranus','Neptune','Pluto','North Node','South Node','Asc','MC','Pars Fortuna'];
export const lightNames={smoky:'烟',dark:'暗',bright:'明',void:'空'} as const;
export const lonLabel=(lon:number)=>`${signs[Math.floor(lon/30)]} ${(lon%30).toFixed(2)}°`;
export const signed=(value:number)=>value>0?`+${value}`:String(value);
export const signedFixed=(value:number)=>`${value>0?'+':''}${value.toFixed(2)}`;
export const degreeHeaders=(variant:Variant)=>variant==='classic'?['阴阳','明暗甲','明暗乙','井度','增运','残缺','深陷']:['阴阳','明暗','深陷(井)','残缺','增运'];
export function degreeValues(row:DegreeQuality,variant:Variant):string[] {
 const sex=row.sex==='masculine'?'阳':'阴';
 const yes=(flag:boolean)=>flag?'是':'';
 return variant==='classic'?[sex,lightNames[row.lightA],row.lightB?lightNames[row.lightB]:'',row.wells?`${row.wells} 派`:'',row.fortune?`${row.fortune} 派`:'',yes(row.lame),yes(row.deep)]
  :[sex,lightNames[row.lightA],yes(row.deep),yes(row.lame),yes(row.fortune>0)];
}
export const sectColumns:[keyof Pick<SectRow,'east'|'horizon'|'sign'|'quadrant'|'hayz'|'ex'|'almugea'|'dustoria'>,string][]=[
 ['east','东出'],['horizon','地平'],['sign','座'],['quadrant','象限'],['hayz','喜乐'],['ex','失位'],['almugea','对望'],['dustoria','夜守']
];
export const persianColumns:[keyof Pick<PersianRow,'ruler'|'exalt'|'term'|'triplicity'|'face'|'place'|'sum'>,string][]=[
 ['ruler','守'],['exalt','旺'],['term','界'],['triplicity','三分'],['face','面'],['place','宫'],['sum','合计']
];
export const accidentalColumns:[keyof Pick<AccidentalRow,'house'|'speed'|'retro'|'orient'|'sun'|'besieged'|'partile'|'stars'|'moonlight'|'essential'|'sum'>,string][]=[
 ['house','宫'],['speed','速'],['retro','行'],['orient','东西'],['sun','日'],['besieged','围'],['partile','度'],['stars','恒星'],['moonlight','月光'],['essential','本质'],['sum','合计']
];
export const validSign=(n:unknown)=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<12;
export const statGroups:[string,string,[string,string][]][]=[
 ['element','元素',[['fire','火'],['earth','土'],['air','风'],['water','水']]],
 ['mode','模式',[['cardinal','本位'],['fixed','固定'],['mutable','变动']]],
 ['polarity','阴阳',[['masculine','阳'],['feminine','阴']]],
 ['houseType','宫类',[['angular','角宫'],['succedent','续宫'],['cadent','果宫']]],
 ['quadrant','象限',[['1','第一象限'],['2','第二象限'],['3','第三象限'],['4','第四象限']]],
 ['hemisphereNS','南北半球',[['above','地平上'],['below','地平下']]],
 ['hemisphereEW','东西半球',[['east','东'],['west','西']]],
 ['dignity','尊贵',[['ruler','守'],['exalt','旺'],['detriment','陷'],['fall','落']]],
];
export function validStats(stats:any,rows:BindhuRow[]):stats is Stats {
 const all=new Set(rows.map(row=>row.point));
 if(all.size!==15)return false;
 return statGroups.every(([group,,items])=>{
  const values=stats?.[group];
  if(!values||typeof values!=='object'||Array.isArray(values))return false;
  const lists=items.map(([key])=>values[key]??[]);
  if(!lists.every(list=>Array.isArray(list)&&list.every(name=>typeof name==='string'&&all.has(name))))return false;
  if(group==='dignity')return items.every(([key])=>Array.isArray(values[key]));
  const actual=lists.flat();
  const expected=group==='element'||group==='mode'||group==='polarity'?all:new Set([...all].filter(name=>name!=='Asc'&&name!=='MC'));
  return actual.length===expected.size&&new Set(actual).size===expected.size&&actual.every(name=>expected.has(name));
 });
}
export function validDegreeQuality(row:any,variant:Variant):boolean {
 const lights=['smoky','dark','bright','void'];
 return !!row&&['masculine','feminine'].includes(row.sex)&&lights.includes(row.lightA)
  &&Number.isFinite(row.lon)&&row.lon>=0&&row.lon<360&&Number.isInteger(row.wells)&&row.wells>=0&&row.wells<=(variant==='classic'?2:1)
  &&Number.isInteger(row.fortune)&&row.fortune>=0&&row.fortune<=(variant==='classic'?2:1)
  &&typeof row.lame==='boolean'&&typeof row.deep==='boolean'
  &&(variant==='classic'?lights.includes(row.lightB)&&row.school===undefined:row.lightB===null&&row.school==='lilly'&&row.wells===Number(row.deep));
}
export function validMundo(data:any,system:MundoSystem):data is Mundo {
 if(data?.system!==system||!Array.isArray(data.positions)||!Array.isArray(data.missing)||!Array.isArray(data.aspects))return false;
 const present=data.positions.map((r:any)=>r?.point);
 const missing=data.missing;
 if(present.length+missing.length!==mundoPoints.length||new Set([...present,...missing]).size!==mundoPoints.length
  ||[...present,...missing].some(p=>!mundoPoints.includes(p)))return false;
 if(!data.positions.every((r:any,i:number)=>mundoPoints.indexOf(r.point)>(i?mundoPoints.indexOf(present[i-1]):-1)
  &&Number.isFinite(r.position)&&r.position>=0&&r.position<=360&&r.house===Math.floor(r.position/30)%12+1
  &&Number.isFinite(r.inHouse)&&r.inHouse>=0&&r.inHouse<30&&Math.abs(r.inHouse-r.position%30)<1e-6))return false;
 if(!missing.every((name:string,i:number)=>i===0||mundoPoints.indexOf(name)>mundoPoints.indexOf(missing[i-1])))return false;
 const aspects: MundoAspect[] = data.aspects;
 if(!aspects.every(r=>present.includes(r?.a)&&present.includes(r?.b)
  &&mundoPoints.indexOf(r.a)<mundoPoints.indexOf(r.b)&&[0,60,90,120,180].includes(r.aspect)
  &&Number.isFinite(r.distance)&&r.distance>=0&&r.distance<=180&&Number.isFinite(r.orb)&&r.orb>=0
  &&Math.abs(r.orb-Math.abs(r.distance-r.aspect))<1e-6))return false;
 return tieSort(aspects, (row: MundoAspect) => row.orb).every((row: MundoAspect, index: number) => row === aspects[index]);
}
export function validTemperament(data:any,variant:Variant):data is Temperament {
 if(!data||!Array.isArray(data.votes)||data.votes.length!==5||!data.votes.every((vote:unknown)=>
  Array.isArray(vote)&&vote.length===2&&vote.every(value=>value===1||value===-1))
  ||!Number.isInteger(data.warm)||!Number.isInteger(data.moist))return false;
 const warm=data.votes.filter((vote:number[])=>vote[0]>0).length, wet=data.votes.filter((vote:number[])=>vote[1]>0).length;
 const cold=5-warm,dry=5-wet;
 const type=warm>cold?(variant==='classic'?warm>=dry:wet>dry)?1:2:(variant==='classic'?wet>=cold:wet>dry)?3:4;
 return data.type===type&&data.name===['多血','胆汁','粘液','忧郁'][type-1];
}
export function validCrisis(data:any):data is Crisis {
 if(!data||!Number.isFinite(data.moon)||data.moon<0||data.moon>=360||!Array.isArray(data.rows)||data.rows.length!==8)return false;
 return data.rows.every((r:any,i:number)=>r?.step===i+1&&r.arc===45*(i+1)&&r.critical===((i+1)%2===0)
  &&Number.isFinite(r.jd)&&Number.isFinite(r.days)&&r.days>0&&Number.isFinite(r.moonLon)&&r.moonLon>=0&&r.moonLon<360
  &&Math.abs(r.moonLon-(data.moon+r.arc)%360)<1e-6&&typeof r.datetime==='string'&&r.datetime.length>0
  &&(i===0||(r.jd>data.rows[i-1].jd&&r.days>data.rows[i-1].days)));
}
export function validFertility(data:any):data is Fertility {
 if(!data||!Number.isFinite(data.elongation)||data.elongation<0||data.elongation>=360
  ||!Array.isArray(data.rows)||data.rows.length<12||data.rows.length>13)return false;
 return data.rows.every((r:any,i:number)=>Number.isFinite(r?.jd)&&Number.isFinite(r.moonLon)&&r.moonLon>=0&&r.moonLon<360
  &&r.moonSign===Math.floor(r.moonLon/30)&&r.male===(r.moonSign%2===0)
  &&typeof r.datetime==='string'&&r.datetime.length>0&&(i===0||r.jd>data.rows[i-1].jd));
}
export function validLunarDays(data:any,method:LunarMethod):data is LunarDays {
 if(!data||data.method!==method||!Array.isArray(data.rows))return false;
 if(data.note==='polar')return method==='traditional'&&data.rows.length===0;
 if(data.note!==undefined||data.rows.length<1||data.rows.length>32
  ||(method!=='traditional'&&data.rows.length!==30)
  ||(method==='centered'?data.newMoon!==null:typeof data.newMoon!=='string'||!data.newMoon))return false;
 return data.rows.filter((r:any)=>r.current===true).length===1&&data.rows.every((r:any,i:number)=>
  r?.day===i+1&&typeof r.start==='string'&&r.start.length>0&&typeof r.end==='string'&&r.end.length>0
  &&Number.isFinite(r.hours)&&r.hours>0&&typeof r.current==='boolean'&&(i===0||r.start===data.rows[i-1].end)
  &&(method!=='centered'||r.phase===(i===0?'朔':i<15?'盈':i===15?'望':'亏')));
}
export function validHyleg(rows:any):rows is HylegRow[] {
 return Array.isArray(rows)&&rows.length===hylegSchools.length&&rows.every((r:any,i:number)=>
  r?.school===hylegSchools[i][0]&&r.label===hylegSchools[i][1]&&
  (r.hyleg===null?r.at===null&&r.alcocoden===null:
   ['Sun','Moon','Asc','Syzygy','Pars Fortuna'].includes(r.hyleg)&&Number.isFinite(r.at)&&r.at>=0&&r.at<360&&seven.has(r.alcocoden)));
}
export function validPerfections(value:any):value is {perfections:PerfectionRow[]} {
 const names=[...detailPlanets,'North Node'];
 const rows=value?.perfections;
 return Array.isArray(rows)&&rows.every((r:any,i:number)=>r&&names.includes(r.a)&&[...names,'Asc','MC'].includes(r.b)
  &&r.a!==r.b&&[0,60,90,120,180].includes(r.aspect)&&Number.isFinite(r.gap)&&r.gap>=0&&r.gap<=13.5
  &&typeof r.applying==='boolean'&&Number.isFinite(r.jd)&&typeof r.datetime==='string'
  &&/^-?\d{4,}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.datetime)&&(i===0||r.jd>=rows[i-1].jd))
  &&new Set(rows.map((r:PerfectionRow)=>`${r.a}:${r.b}`)).size===rows.length;
}
export function validAstroDynes(value:any):value is AstroDynes {
 const names=[...detailPlanets,'Asc','MC'];
 const numeric=(r:any,fields:string[])=>fields.every(key=>Number.isFinite(r?.[key]));
 return !!value&&Array.isArray(value.rows)&&value.rows.length===10&&value.rows.every((r:any,i:number)=>
  r?.planet===detailPlanets[i]&&Number.isInteger(r.house)&&r.house>=1&&r.house<=12
  &&numeric(r,['aspectPower','housePower','power','aspectHarmony','dignity','harmony']))
  &&Array.isArray(value.houses)&&value.houses.length===12&&value.houses.every((r:any,i:number)=>r?.house===i+1&&numeric(r,['power','harmony']))
  &&Array.isArray(value.signs)&&value.signs.length===12&&value.signs.every((r:any,i:number)=>r?.sign===i&&numeric(r,['power','harmony']))
  &&Array.isArray(value.aspects)&&value.aspects.every((r:any)=>names.includes(r?.a)&&names.includes(r?.b)
   &&names.indexOf(r.a)<names.indexOf(r.b)&&Object.prototype.hasOwnProperty.call(dyneAspectNames,r.aspect)
   &&numeric(r,['orb','power','harmony'])&&r.orb>=0&&r.power>=0);
}
export function validDetails(value:any,variant:Variant,coord:MidpointCoord,mundoSystem:MundoSystem,lunarMethod:LunarMethod):value is Details {
 return !!value&&Array.isArray(value.dispositors?.rows)&&value.dispositors.rows.length===7
  &&value.dispositors.rows.every((r:any)=>typeof r?.planet==='string'&&Array.isArray(r.chain)&&r.chain.length>0&&r.chain.every((p:unknown)=>typeof p==='string')&&['self','loop'].includes(r.end))
  &&(value.dispositors.final===null||typeof value.dispositors.final==='string')
  &&Array.isArray(value.eminence)&&value.eminence.length===20&&value.eminence.every((r:any)=>Number.isInteger(r?.id)&&typeof r.test==='string'&&typeof r.lord==='string'&&typeof r.hit==='boolean')
  &&Array.isArray(value.anatomy?.rows)&&value.anatomy.rows.length===8&&value.anatomy.rows.every((r:any)=>typeof r?.point==='string'&&validSign(r.sign)&&typeof r.region==='string'&&typeof r.organs==='string'&&Number.isInteger(r.house)&&r.house>=1&&r.house<=12)
  &&validSign(value.anatomy.sixthCusp?.sign)&&typeof value.anatomy.sixthCusp?.region==='string'
  &&Array.isArray(value.anatomy.signs)&&value.anatomy.signs.length===12&&value.anatomy.signs.every((r:any)=>validSign(r?.sign)&&typeof r.region==='string')
  &&Array.isArray(value.bindhu)&&value.bindhu.length===15&&value.bindhu.every((r:any)=>typeof r?.point==='string'&&Number.isFinite(r.lon)&&r.lon>=0&&r.lon<360
   &&validSign(r.sign)&&Number.isInteger(r.degree)&&r.degree>=1&&r.degree<=30
   &&[r.a60,r.a90,r.a120].every((a:any)=>Array.isArray(a)&&a.length===2&&a.every(validSign))
   &&Array.isArray(r.a180)&&r.a180.length===1&&r.a180.every(validSign))
  &&validStats(value.stats,value.bindhu)
  &&Array.isArray(value.cuspAspects)&&value.cuspAspects.every((r:any)=>typeof r?.planet==='string'
   &&Number.isInteger(r.house)&&r.house>=1&&r.house<=12&&[0,60,90,120,180].includes(r.aspect)
   &&Number.isFinite(r.orb)&&r.orb>=0&&r.orb<=10&&(r.applying===null||typeof r.applying==='boolean'))
  &&Array.isArray(value.starAspects)&&value.starAspects.every((r:any)=>patternPoints.has(r?.planet)&&typeof r.star==='string'&&Object.prototype.hasOwnProperty.call(starNames,r.star)
   &&[0,60,90,120,180].includes(r.aspect)&&Number.isFinite(r.orb)&&r.orb>=0&&r.orb<=1
   &&Number.isFinite(r.starLon)&&r.starLon>=0&&r.starLon<360)
  &&Array.isArray(value.degrees?.points)&&value.degrees.points.length===15
  &&new Set(value.degrees.points.map((r:any)=>r?.point)).size===15
  &&value.degrees.points.every((r:any)=>patternPoints.has(r?.point)&&validDegreeQuality(r,variant))
  &&Array.isArray(value.degrees?.cusps)&&value.degrees.cusps.length===12
  &&value.degrees.cusps.every((r:any,i:number)=>r?.house===i+1&&validDegreeQuality(r,variant)&&seven.has(r.term)&&seven.has(r.face)
   &&validSign(r.duodecimal)&&validSign(r.novenaria)&&Number.isInteger(r.mansion)&&r.mansion>=1&&r.mansion<=28)
  &&value.midpoints?.coord===coord&&Array.isArray(value.midpoints.rows)&&value.midpoints.rows.length===midpointPairs.length
  &&value.midpoints.rows.every((r:any,i:number)=>r?.a===midpointPairs[i][0]&&r.b===midpointPairs[i][1]
   &&Number.isFinite(r.midpoint)&&Number.isFinite(r.sum)
   &&(coord==='mundane'?Number.isInteger(r.house)&&r.house===Math.floor(r.midpoint/30)+1:r.house===undefined))
  &&value.hourAspects?.variant===variant&&Array.isArray(value.hourAspects.bodies)&&value.hourAspects.bodies.length===hourPoints.length
  &&value.hourAspects.bodies.every((r:any,i:number)=>r?.id===hourPoints[i]&&Number.isFinite(r.hourAngle)&&r.hourAngle>=-180&&r.hourAngle<180
   &&Number.isFinite(r.dec)&&r.dec>=-90&&r.dec<=90&&Number.isFinite(r.hour)&&r.hour>=0&&r.hour<24)
  &&Array.isArray(value.hourAspects.pairs)&&value.hourAspects.pairs.length===hourPairs.length
  &&value.hourAspects.pairs.every((r:any,i:number)=>r?.a===hourPairs[i][0]&&r.b===hourPairs[i][1]&&Number.isFinite(r.gap)&&r.gap>=0&&r.gap<=12
   &&(r.aspect===null?r.orb===null:[0,60,90,120,180].includes(r.aspect)&&Number.isFinite(r.orb)&&r.orb>=0&&r.orb<1))
  &&validMundo(value.inMundo,mundoSystem)
  &&Array.isArray(value.accidental?.rows)&&value.accidental.rows.length===sevenOrder.length
  &&value.accidental.rows.every((r:any,i:number)=>r?.planet===sevenOrder[i]&&typeof r.peregrine==='boolean'
   &&accidentalColumns.every(([key])=>Number.isInteger(r[key]))
   &&r.sum===accidentalColumns.slice(0,-1).reduce((sum,[key])=>sum+r[key],0))
  &&value.accidental.geniture===value.accidental.rows.reduce((best:any,row:any)=>row.sum>best.sum?row:best).planet
  &&validTemperament(value.temperament,variant)
  &&Array.isArray(value.sunPhases)&&value.sunPhases.length===solarPlanets.length
  &&value.sunPhases.every((r:any,i:number)=>r?.planet===solarPlanets[i]&&Number.isInteger(r.phase)&&r.phase>=1&&r.phase<=16
   &&typeof r.phaseName==='string'&&r.phaseName.length>0&&Number.isFinite(r.elongation)&&r.elongation>=-180&&r.elongation<180
   &&Number.isFinite(r.hours)&&r.hours>=0&&r.hours<=12&&Number.isFinite(r.ratio)&&typeof r.east==='boolean'
   &&['heart','combust','beams','free'].includes(r.grade)&&['direct','retrograde','station'].includes(r.motion)
   &&(r.sacred===null||['sacred','profane'].includes(r.sacred))&&(r.beams===null||['emerges','enters'].includes(r.beams))
   &&(i<2?r.cardan===null&&r.currens===null:Number.isInteger(r.cardan)&&r.cardan>=1&&r.cardan<=6&&['currens','recurrens'].includes(r.currens))
   &&(r.nextStation===null?r.nextTurn===null:typeof r.nextStation==='string'&&r.nextStation.length>0&&['direct','retrograde'].includes(r.nextTurn)))
  &&Array.isArray(value.planetDetails)&&value.planetDetails.length===detailPlanets.length
  &&value.planetDetails.every((r:any,i:number)=>r?.planet===detailPlanets[i]&&typeof r.accelerating==='boolean'
   &&planetDetailNumbers.every(key=>Number.isFinite(r[key])))
  &&validAstroDynes(value.astrodynes)
  &&validCrisis(value.crisis)
  &&validFertility(value.fertility)
  &&validLunarDays(value.lunarDays,lunarMethod)
  &&validHyleg(value.hyleg)
  &&Array.isArray(value.sect)&&value.sect.length===seven.size&&new Set(value.sect.map((r:any)=>r?.planet)).size===seven.size
  &&value.sect.every((r:any)=>seven.has(r?.planet)&&sectColumns.every(([key])=>typeof r[key]==='boolean')
   &&Array.isArray(r.triplicity)&&r.triplicity.length>=1&&r.triplicity.length<=3&&r.triplicity.every((name:unknown)=>typeof name==='string'&&seven.has(name)))
  &&['Sun','Moon','Asc'].includes(value.hellenistic?.predominator)
  &&Array.isArray(value.hellenistic.triplicity)&&value.hellenistic.triplicity.length>=1&&value.hellenistic.triplicity.length<=3
  &&value.hellenistic.triplicity.every((name:unknown)=>typeof name==='string'&&seven.has(name))
  &&['oversight','domicile','nextMoon','sectTerm'].every(key=>seven.has(value.hellenistic[key]))
  &&Array.isArray(value.slavery)&&value.slavery.length===9&&new Set(value.slavery.map((r:any)=>r?.id)).size===9
  &&value.slavery.every((r:any)=>Number.isInteger(r?.id)&&r.id>=1&&r.id<=9&&typeof r.test==='string'
   &&Array.isArray(r.planets)&&r.planets.every((name:unknown)=>typeof name==='string'&&seven.has(name)))
  &&Array.isArray(value.considerations)&&value.considerations.length===13&&new Set(value.considerations.map((r:any)=>r?.id)).size===13
  &&value.considerations.every((r:any)=>Number.isInteger(r?.id)&&r.id>=1&&r.id<=13&&typeof r.test==='string'&&typeof r.hit==='boolean')
  &&Array.isArray(value.persian)&&value.persian.length===seven.size&&new Set(value.persian.map((r:any)=>r?.planet)).size===seven.size
  &&value.persian.every((r:any)=>seven.has(r?.planet)&&[0,5].includes(r.ruler)&&[0,4].includes(r.exalt)&&[0,3].includes(r.term)
   &&[0,2].includes(r.triplicity)&&[0,1].includes(r.face)&&Number.isInteger(r.place)&&r.place>=1&&r.place<=12
   &&r.sum===r.ruler+r.exalt+r.term+r.triplicity+r.face+r.place)
  &&Array.isArray(value.receptions)&&value.receptions.every((r:any)=>Number.isInteger(r?.type)&&r.type>=1&&r.type<=10
   &&r.name===receptionNames[r.type-1]&&seven.has(r.a)&&seven.has(r.b)&&sevenOrder.indexOf(r.a)<sevenOrder.indexOf(r.b))
  &&new Set(value.receptions.map((r:any)=>`${r.type}:${r.a}:${r.b}`)).size===value.receptions.length
  &&Array.isArray(value.relations)&&value.relations.length===relationNames.length
  &&new Set(value.relations.map((r:any)=>r?.id)).size===relationNames.length
  &&value.relations.every((r:any)=>Number.isInteger(r?.id)&&r.id>=1&&r.id<=10&&r.name===relationNames[r.id-1]
   &&Array.isArray(r.items)&&r.items.every((item:unknown)=>r.id<=5
    ?typeof item==='string'&&seven.has(item)
    :Array.isArray(item)&&item.length===2&&item.every(name=>typeof name==='string'&&seven.has(name))&&item[0]!==item[1]))
  &&Array.isArray(value.topics)&&value.topics.length===topicNames.length
  &&value.topics.every((r:any,i:number)=>r?.id===i+1&&r.topic===topicNames[i]&&r.scores&&typeof r.scores==='object'
   &&Object.keys(r.scores).length===seven.size&&sevenOrder.every(name=>Number.isInteger(r.scores[name]))
   &&Array.isArray(r.winners)&&r.winners.join('|')===sevenOrder.filter(name=>r.scores[name]===Math.max(...sevenOrder.map(p=>r.scores[p]))).join('|'))
  &&Array.isArray(value.patterns)&&value.patterns.every((r:any)=>patternNames.has(r?.name)&&Array.isArray(r.corners)&&r.corners.length>0
   &&r.corners.every((corner:unknown)=>Array.isArray(corner)&&corner.length>0&&corner.every(name=>typeof name==='string'&&patternPoints.has(name)))
   &&new Set(r.corners.flat()).size===r.corners.flat().length);
}

