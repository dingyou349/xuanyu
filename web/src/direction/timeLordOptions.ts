/** StarQue 3.14 time-lord methods and their actual calculation options. */
export const METHODS = [
 ['turn','轮主','一年一段，沿所选次序循环'],['orb','轨主','从出生行星时主起，一年一段'],
 ['annual','年度分配','按太阳返照分年，子段按天数表分配'],['quarters','月相四分','小年乘九十日，按本命黄经序轮转'],
 ['monomoiria','月亮单度主','以月亮所在度的单度主起算'],['moonnine','月亮九年','从月亮所在座起逐座，每座九年'],
 ['nineparts','九分主','上升每走 1°06′40″ 换一段'],['moving','匀速点','起点匀速走到各点相位位置'],
 ['devages','发展年龄','十二段依次二至十三年'],['diurnal','周日象限','从上升起顺时针走过十二宫'],
 ['lifetime','对数时标','按对数时标换算盘面各点'],['moondays','月亮日','月亮到本命月加 30°、90°、180° 的时刻'],
] as const;
type Option={value:string;label:string};
const points:Record<string,string>={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',
 Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星',Asc:'上升',MC:'天顶','North Node':'北交','South Node':'南交',
 'Pars Fortuna':'福点','Pars Spirit':'灵点',Syzygy:'产前朔望'};
export const signs=['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
export const pointName=(id:unknown)=>{const s=String(id??'');const house=/^House(\d+)$/.exec(s);const sign=/^sign:(\d+)$/.exec(s);
 return house?`第 ${house[1]} 宫头`:sign?`${signs[Number(sign[1])]||'未知'}头`:points[s]||s||'—';};
const choices=(entries:[string,string][]):Option[]=>entries.map(([value,label])=>({value,label}));
const seven=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const pointOptions=(ids:string[])=>ids.map(value=>({value,label:pointName(value)}));
export const OPTIONS:Record<string,Option[]>={
 method:METHODS.map(([value,label])=>({value,label})),
 yearType:choices([['solar','回归年'],['sidereal','恒星年'],['hellenistic','埃及／希腊化年'],['abumashar',"Abu Ma'shar 年"],['mashaallah',"Masha'allah 年"],['bija','Bija 年'],['bijaClassic','Bija 年 · 经典']]),
 turnStart:choices([['asc','上升主'],['hour','行星时主']]),turnOrder:choices([['zodiac','本命黄经序'],['astronomical','天文序'],['chaldean','迦勒底序'],['house','宫主序']]),
 orbMode:choices([['single','单轮（十二年）'],['cycle','循环（二十四年）']]),
 annualDays:choices([['tableA','甲表（金 22、火 42、木 34）'],['tableB','乙表（金 33、火 36、木 30）']]),
 annualOrder:choices([['natal','本命黄经序'],['return','当年返照盘黄经序']]),releaser:pointOptions([...seven,'Pars Fortuna','Pars Spirit','Syzygy']),
 variant:choices([['improved','改进'],['classic','经典']]),nineTime:choices([['degree','度数（1° = 1 年）'],['ascension','上升时']]),
 nineReverse:choices([['0','不反转'],['1','首段子主反转']]),rateKind:choices([['condition','30°／年'],['quadrant28','28 年一周'],['age72','72 年一周']]),
 movingStart:pointOptions(['Asc','MC',...seven,'Syzygy']),devBasis:choices([['sign','按星座'],['house','按宫位']]),
 diurnalMode:choices([['five','每宫 5 年'],['seven','每宫 7 年'],['quadrant','四象限 90 年']]),
};
export const LABELS:Record<string,string>={method:'方法',yearType:'年长',movingYear:'年长',turnStart:'起始星',turnOrder:'次序',orbMode:'走法',
 annualDays:'子段天数',annualOrder:'子段次序',releaser:'释放星',variant:'算法',nineTime:'时间',nineReverse:'子主',
 rateKind:'速率',movingStart:'起点',devBasis:'分段',diurnalMode:'速率'};
export const DEFAULTS:Record<string,string>={method:'turn',yearType:'solar',movingYear:'sidereal',turnStart:'asc',turnOrder:'zodiac',orbMode:'single',
 annualDays:'tableA',annualOrder:'natal',releaser:'Moon',variant:'improved',nineTime:'degree',nineReverse:'0',rateKind:'condition',movingStart:'Asc',devBasis:'sign',diurnalMode:'five'};
const fields:Record<string,string[]>={turn:['yearType','turnStart','turnOrder'],orb:['yearType','orbMode'],annual:['annualDays','annualOrder'],
 quarters:['yearType','releaser'],monomoiria:['yearType'],moonnine:['yearType','variant'],nineparts:['yearType','nineTime','nineReverse','variant'],
 moving:['movingYear','rateKind','movingStart'],devages:['yearType','devBasis','variant'],diurnal:['yearType','diurnalMode','variant'],lifetime:[],moondays:['variant']};
export const timeLordFields=(settings:Record<string,string>)=>(fields[settings.method]||fields.turn).filter(k=>!(settings.method==='devages'&&settings.devBasis!=='house'&&k==='variant'));
export function requestFields(settings:Record<string,string>){
 const out:Record<string,string|number>={method:settings.method};
 for(const key of timeLordFields(settings))out[key==='movingYear'?'yearType':key]=key==='nineReverse'?Number(settings[key]):settings[key];
 return out;
}
export const TIME_LORD_STORAGE='horosa.direction.timeLords.v314';
export function normalizeTimeLordSettings(raw:Record<string,unknown>={}){
 const result={...DEFAULTS};
 for(const key of Object.keys(result)){
  let value=raw[key];
  if(key==='nineReverse'&&(value===true||value===false||value===0||value===1||value==='true'||value==='false'))value=value===true||value===1||value==='true'?'1':'0';
  if((OPTIONS[key==='movingYear'?'yearType':key]||[]).some(o=>o.value===value))result[key]=String(value);
 }
 return result;
}
export function readTimeLordSettings(){
 try{return normalizeTimeLordSettings(JSON.parse(localStorage.getItem(TIME_LORD_STORAGE)||'{}'));
 }catch{return {...DEFAULTS};}
}
export function saveTimeLordSettings(settings:Record<string,string>){try{
 localStorage.setItem(TIME_LORD_STORAGE,JSON.stringify(settings));
 window.dispatchEvent(new Event('horosa:direction-settings-changed'));
}catch{/* Keep the in-memory selection. */}}
