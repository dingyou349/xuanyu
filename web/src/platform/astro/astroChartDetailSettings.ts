import {definePageSettings} from '../acg/pageSettingsStore.js';
export type LunarMethod='traditional'|'tithi'|'equal'|'angle'|'centered';
export type MidpointCoord='ecliptic'|'mundane'|'ra'|'azimuth'|'declination'|'latitude';
export type MundoSystem='proportional'|'placidus'|'koch'|'porphyry'|'regiomontanus'|'campanus'|'alcabitius'|'meridian'|'horizontal'|'topocentric'|'morinus'|'krusinski';
export type Table='topics'|'accidental'|'temperament'|'sunPhases'|'planetDetails'|'astrodynes'|'crisis'|'fertility'|'lunarDays'|'hyleg'|'perfections'|'patterns'|'dispositors'|'eminence'|'anatomy'|'bindhu'|'stats'|'cuspAspects'|'starAspects'|'degrees'|'midpoints'|'hourAspects'|'inMundo'|'sect'|'hellenistic'|'slavery'|'considerations'|'persian'|'receptions'|'relations';
export type Variant='improved'|'classic';
export type Faces='chaldean'|'element';
export const ASTRO_FERTILITY_READING_NOTE = '受孕期表中的「男」「女」分别表示占星传统的月座阳、阴标记。该表不能用于判断受孕或胎儿性别。';
export const options:{value:Table;label:string}[]=[{value:'topics',label:'专题主星'},{value:'accidental',label:'偶然尊贵'},{value:'hyleg',label:'寿主'},{value:'temperament',label:'气质'},{value:'sunPhases',label:'与日相位'},{value:'patterns',label:'相位格局'},{value:'dispositors',label:'定位星链'},
 {value:'eminence',label:'名望判据'},{value:'anatomy',label:'人体对应'},{value:'bindhu',label:'部分相位'},{value:'astrodynes',label:'AstroDynes'},
 {value:'stats',label:'统计'},{value:'cuspAspects',label:'宫头相位'},{value:'starAspects',label:'恒星相位'},{value:'planetDetails',label:'行星细节'},{value:'degrees',label:'度数性质'},{value:'midpoints',label:'中点'},{value:'hourAspects',label:'广义时位'},{value:'inMundo',label:'世俗相位'},{value:'sect',label:'昼夜派'},
 {value:'hellenistic',label:'希腊化细节'},{value:'slavery',label:'奴役判据'},{value:'fertility',label:'受孕期'},{value:'crisis',label:'危机日'},{value:'lunarDays',label:'月亮日'},{value:'perfections',label:'成相表'},{value:'considerations',label:'判前考量'},
 {value:'persian',label:'波斯尊贵'},{value:'receptions',label:'互容'},{value:'relations',label:'行星关系'}];
export const variants:{value:Variant;label:string}[]=[{value:'improved',label:'改进'},{value:'classic',label:'经典'}];
export const facesOptions:{value:Faces;label:string}[]=[{value:'chaldean',label:'迦勒底面'},{value:'element',label:'元素面'}];
export const lunarOptions:{value:LunarMethod;label:string}[]=[{value:'traditional',label:'传统'},{value:'tithi',label:'Tithi'},
 {value:'equal',label:'均分'},{value:'angle',label:'明暗线'},{value:'centered',label:'朔居中'}];
export const midpointOptions:{value:MidpointCoord;label:string}[]=[{value:'ecliptic',label:'黄经'},{value:'mundane',label:'世俗位置'},
 {value:'ra',label:'赤经'},{value:'azimuth',label:'方位角'},{value:'declination',label:'赤纬'},{value:'latitude',label:'黄纬'}];
export const mundoOptions:{value:MundoSystem;label:string}[]=[{value:'proportional',label:'比例'},{value:'placidus',label:'Placidus'},
 {value:'koch',label:'Koch'},{value:'porphyry',label:'Porphyry'},{value:'regiomontanus',label:'Regiomontanus'},
 {value:'campanus',label:'Campanus'},{value:'alcabitius',label:'Alcabitius'},{value:'meridian',label:'子午'},
 {value:'horizontal',label:'地平'},{value:'topocentric',label:'站心'},{value:'morinus',label:'Morinus'},{value:'krusinski',label:'Krusinski'}];
export type DetailSettings={detailTable:Table;detailVariant:Variant;detailFaces:Faces;detailMidpoint:MidpointCoord;detailMundo:MundoSystem;detailLunar:LunarMethod};
export const detailSettings=definePageSettings('horosa.astro.details.v1',{
 detailTable:{def:'topics',oneOf:options.map(option=>option.value)},
 detailVariant:{def:'improved',oneOf:variants.map(option=>option.value)},
 detailFaces:{def:'chaldean',oneOf:facesOptions.map(option=>option.value)},
 detailMidpoint:{def:'ecliptic',oneOf:midpointOptions.map(option=>option.value)},
 detailMundo:{def:'proportional',oneOf:mundoOptions.map(option=>option.value)},
 detailLunar:{def:'traditional',oneOf:lunarOptions.map(option=>option.value)},
});
export const CHART_DETAIL_SETTINGS_KEY='horosa.astro.details.v1';
export const CHART_DETAIL_SETTINGS_EVENT='xuanyu:chart-detail-settings-changed';
export function chartDetailSettingsFor(record:Record<string,unknown>={}):DetailSettings {
 const result=detailSettings.load() as DetailSettings;
 const fields=[['detailVariant',variants],['detailFaces',facesOptions],['detailMidpoint',midpointOptions],['detailMundo',mundoOptions],['detailLunar',lunarOptions]] as const;
 for(const [key,allowed] of fields) {
  const value=record?.[key];
  if(allowed.some(option=>option.value===value)) (result as Record<string, unknown>)[key]=value;
 }
 return result;
}
export function chartDetailRequestFields(settings:DetailSettings) {
 return {detailFaces:settings.detailFaces,variant:settings.detailVariant,lunarMethod:settings.detailLunar,mundoSystem:settings.detailMundo,midpointCoord:settings.detailMidpoint};
}
export function chartDetailSettingsFingerprint() {
 return JSON.stringify(chartDetailRequestFields(detailSettings.load() as DetailSettings));
}
export function notifyChartDetailSettingsChanged() {
 if(typeof window!=='undefined') window.dispatchEvent(new Event(CHART_DETAIL_SETTINGS_EVENT));
}
