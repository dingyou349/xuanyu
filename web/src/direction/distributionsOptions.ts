// StarQue 3.13 distributionsOptions: one vocabulary for page and snapshot.
import { DIRECTED_FIGURES_SETTINGS_EVENT } from './directedFigureSettings';
export const DIST_RELEASERS=[
 {value:'Asc',label:'上升'},{value:'MC',label:'天顶'},{value:'Desc',label:'下降'},{value:'IC',label:'天底'},
 {value:'Sun',label:'太阳'},{value:'Moon',label:'月亮'},{value:'Mercury',label:'水星'},
 {value:'Venus',label:'金星'},{value:'Mars',label:'火星'},{value:'Jupiter',label:'木星'},
 {value:'Saturn',label:'土星'},{value:'Uranus',label:'天王星'},{value:'Neptune',label:'海王星'},
 {value:'Pluto',label:'冥王星'},{value:'North Node',label:'北交点（随本盘真 / 平交点）'},
 {value:'Vertex',label:'宿命点'},{value:'Pars Fortuna',label:'福点'},{value:'Spirit',label:'精神点'},
 {value:'Syzygy',label:'产前朔望点'},
] as const;
export const DIST_METHODS=[{value:'classical',label:'上升时间（星座内均匀，古典）'},
 {value:'exact',label:'斜升差（逐度精确）'},{value:'qisma',label:'Qisma（每度 1 年）'}] as const;
export const DIST_YEARS=[{value:'tropical',label:'回归年（365.2422 日）'},
 {value:'egyptian',label:'埃及年（365 日）'},{value:'julian',label:'儒略年（365.25 日）'}] as const;
export const DIST_SPANS=[60,80,100,120,150] as const;
export type DistOptions={distReleaser:(typeof DIST_RELEASERS)[number]['value'];
 distMethod:(typeof DIST_METHODS)[number]['value'];distYear:(typeof DIST_YEARS)[number]['value'];
 distYears:(typeof DIST_SPANS)[number]};
const defaults:DistOptions={distReleaser:'Asc',distMethod:'classical',distYear:'tropical',distYears:100};
const key='horosa.direction.settings.v1';
export function normalizeDistSettings(input?:Partial<Record<keyof DistOptions,unknown>>):DistOptions{
 const o=input||{},span=Number(o.distYears);
 return {
  distReleaser:DIST_RELEASERS.some(x=>x.value===o.distReleaser)?o.distReleaser as DistOptions['distReleaser']:defaults.distReleaser,
  distMethod:DIST_METHODS.some(x=>x.value===o.distMethod)?o.distMethod as DistOptions['distMethod']:defaults.distMethod,
  distYear:DIST_YEARS.some(x=>x.value===o.distYear)?o.distYear as DistOptions['distYear']:defaults.distYear,
  distYears:DIST_SPANS.includes(span as DistOptions['distYears'])?span as DistOptions['distYears']:defaults.distYears,
 };
}
export function loadDistSettings():DistOptions{
 try{return normalizeDistSettings(JSON.parse(localStorage.getItem(key)||'{}')?.values);}catch{return {...defaults};}
}
export function saveDistSettings(opts:DistOptions):void{
 try{const previous=JSON.parse(localStorage.getItem(key)||'{}');
  localStorage.setItem(key,JSON.stringify({v:1,values:{...(previous?.values||{}),...normalizeDistSettings(opts)}}));
  window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));
 }catch{/* The current session remains usable without local storage. */}
}
const label=(list:readonly {value:string;label:string}[],value:string)=>list.find(x=>x.value===value)?.label||value;
export const distReleaserLabel=(value:string)=>label(DIST_RELEASERS,value);
export function distSettingsLine(opts?:Partial<Record<keyof DistOptions,unknown>>):string{
 const n=normalizeDistSettings(opts);
 return `发放点=${label(DIST_RELEASERS,n.distReleaser)}、时间算法=${label(DIST_METHODS,n.distMethod)}、年长=${label(DIST_YEARS,n.distYear)}、年限=${n.distYears} 年`;
}
export function partnerAspectText(aspect:unknown,side:unknown):string{
 const a=({0:'本体',60:'六合',90:'四分',120:'三分',180:'对冲'} as Record<number,string>)[Number(aspect)]||`${aspect}°`;
 return side==='D'?`${a}·右`:side==='S'?`${a}·左`:a;
}
export const fmtDistYears=(value:unknown):string=>Number.isFinite(Number(value))?Number(value).toFixed(2):'-';
