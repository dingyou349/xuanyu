import {useSyncExternalStore} from 'react';
import {CheckboxField,RadioSegmentedControl,FieldSelect} from '../../components/shared';
import {usePlanetHouseInfo,writePlanetHouseInfo} from './planetHouseInfoStore';
import {useAstroMeaning,writeAstroMeaning} from './astroMeaningStore';
import {usePlanetListStyle,writePlanetListStyle,useOnlyRulerExaltReception,writeOnlyRulerExaltReception,useVoidClassical,writeVoidClassical,type PlanetListStyle} from './astroInfoDisplayStore';
import {useWheelArt,writeWheelArt,useRingStyle,writeRingStyle,WHEEL_ART_OPTIONS} from './wheelArtStore';
import {CLASSICAL_GLOBALS_EVENT,classicalGlobalValue,setClassicalChartGlobal} from '../astroClassical/classicalChartGlobals.js';
import {
 DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_SU27,DISPLAY_TRIPLICITY,DISPLAY_COLOR_WITH_SIGN,
 DISPLAY_HOUSE_DEGREES,DISPLAY_ANGLE_LINES,DISPLAY_TEXT_FORWARD,DISPLAY_SIGN_RULERS,
 DISPLAY_TERMS,DISPLAY_OUTER_TICKS,DISPLAY_INNER_TICKS,DISPLAY_PLANET_DEGREES,
 DISPLAY_OUTER_ASPECTS,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,DISPLAY_GLYPH_ONLY,updateChartDisplay,useChartDisplayMask,
} from './chartDisplayStore';

const displayGroups = [
 {title:'星体与宿',options:[{flag:DISPLAY_PLANETS,label:'行星'},{flag:DISPLAY_SU27,label:'二十七宿'},{flag:DISPLAY_SU28_TEXT,label:'行星二十八宿度数'}]},
 {title:'相位',options:[
  {flag:DISPLAY_ASPECTS,label:'相位线'},
  {flag:DISPLAY_OUTER_ASPECTS,label:'三王星间相位线',hint:'天王、海王、冥王须先在行星显示里勾选'},
 ]},
 {title:'度数与刻度',options:[
  {flag:DISPLAY_HOUSE_DEGREES,label:'显示宫头度数',hint:'单盘仅清简外环显示，双盘始终可显示'},
  {flag:DISPLAY_PLANET_DEGREES,label:'行星度数'},
  {flag:DISPLAY_OUTER_TICKS,label:'外刻度线'},
  {flag:DISPLAY_INNER_TICKS,label:'内刻度线'},
  {flag:DISPLAY_ANGLE_LINES,label:'显示四角点连线'},
 ]},
 {title:'显示样式',options:[
  {flag:DISPLAY_COLOR_WITH_SIGN,label:'行星与落座同色'},
  {flag:DISPLAY_TEXT_FORWARD,label:'行星文本正向'},
 ]},
 {title:'盘面增强',options:[
  {flag:DISPLAY_ANGULAR_TRIAD,label:'角宫三元组'},
  {flag:DISPLAY_CENTER_HOURS,label:'盘心行星时·日主星'},
  {flag:DISPLAY_CENTER_RAMC,label:'盘心赤经上升(RAMC)'},
  {flag:DISPLAY_GLYPH_ONLY,label:'符号盘(隐度数)'},
 ]},
];
const dignityOptions = [
 {flag:DISPLAY_TRIPLICITY,label:'三分主星（仅经典）',hint:'经典外环显示'},
 {flag:DISPLAY_SIGN_RULERS,label:'星座入垣擢升星（仅经典）',hint:'经典外环显示'},
 {flag:DISPLAY_TERMS,label:'界限环'},
];
const readEclipseMode=()=>classicalGlobalValue('eclipseTimeMode')==='syzygy'?'syzygy':'max';
const readSolarReturnVariant=()=>classicalGlobalValue('solarReturnVariant')==='hellenistic'?'hellenistic':'precise';
const readReturnLatitudeMode=()=>classicalGlobalValue('returnLatitudeMode')==='withLatitude'?'withLatitude':'ecliptic';
const readTransitOrb=()=>String(Number(classicalGlobalValue('transitOrb'))||1);
function subscribeEclipseMode(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(CLASSICAL_GLOBALS_EVENT,update);window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(CLASSICAL_GLOBALS_EVENT,update);window.removeEventListener('storage',update);};
}

function SegmentedGlobal({title,value,options,onChange}:{title:string;value:string;options:ReadonlyArray<{value:string;label:string}>;onChange:(value:string)=>void}){
 return <div className="astro-eclipse-mode-row">
  <span>{title}</span>
  <RadioSegmentedControl className="astro-eclipse-mode-control" ariaLabel={title} value={value} options={[...options]} onChange={onChange}/>
 </div>;
}

export function VoidClassicalSwitch(){
 const checked=useVoidClassical();
 return <CheckboxField className="relative-classical-switch" label="空亡古典义（30°内，关则按本座义）" checked={checked} onChange={writeVoidClassical}/>;
}

export function ChartDisplayOptions({onFlagChange,returnValues,showWheelArt=true,showRingStyle=false,excludedFlags=[],includeGlobalOptions=true}:{onFlagChange?:(flag:number,enabled:boolean)=>void;returnValues?:{solarReturnVariant?:string;returnLatitudeMode?:string};showWheelArt?:boolean;showRingStyle?:boolean;excludedFlags?:number[];includeGlobalOptions?:boolean}){
 const mask=useChartDisplayMask();
 const houseInfo=usePlanetHouseInfo();
 const astroMeaning=useAstroMeaning();
 const planetListStyle=usePlanetListStyle();
 const onlyRulerExalt=useOnlyRulerExaltReception();
 const wheelArt=useWheelArt();
 const ringStyle=useRingStyle();
 const eclipseMode=useSyncExternalStore(subscribeEclipseMode,readEclipseMode,()=> 'max');
 const globalSolarReturnVariant=useSyncExternalStore(subscribeEclipseMode,readSolarReturnVariant,()=> 'precise');
 const globalReturnLatitudeMode=useSyncExternalStore(subscribeEclipseMode,readReturnLatitudeMode,()=> 'ecliptic');
 const transitOrb=useSyncExternalStore(subscribeEclipseMode,readTransitOrb,()=> '1');
 const solarReturnVariant=returnValues?.solarReturnVariant??globalSolarReturnVariant;
 const returnLatitudeMode=returnValues?.returnLatitudeMode??globalReturnLatitudeMode;
 const renderOptions=(options:ReadonlyArray<{flag:number;label:string;hint?:string}>)=>(
  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
   {options.filter(({flag})=>!excludedFlags.includes(flag)).map(({flag,label,hint})=><div key={flag} title={hint}>
    <CheckboxField className="astro-display-option" label={label} checked={(mask&flag)!==0} onChange={checked=>{onFlagChange?.(flag,checked);updateChartDisplay(flag,checked);}}/>
   </div>)}
  </div>
 );
 return <>
  <section aria-label="盘面显示"><h4 tabIndex={-1}>盘面显示</h4>
   <div className="astro-chart-display-fields">
    {showWheelArt&&<div className="astro-wheel-art-selector"><span>盘面美术</span>
     <FieldSelect ariaLabel="盘面美术" selectClassName="astro-wheel-art-trigger" value={wheelArt} options={[...WHEEL_ART_OPTIONS]} onChange={writeWheelArt}/>
    </div>}
    {showRingStyle&&<div className="astro-wheel-art-selector"><span>外环样式</span>
     <FieldSelect ariaLabel="外环样式" selectClassName="astro-wheel-art-trigger" value={ringStyle}
      options={[{value:'current',label:'清简'},{value:'original',label:'经典'}]} disabled={wheelArt!=='classic'} onChange={writeRingStyle}/>
    </div>}
    <div className="astro-wheel-art-selector"><span>行星列表密度</span>
     <FieldSelect<PlanetListStyle> ariaLabel="行星列表密度" selectClassName="astro-wheel-art-trigger" value={planetListStyle} onChange={writePlanetListStyle}
      options={[{value:'full',label:'完整'},{value:'degreeOnly',label:'仅度数'},{value:'glyphOnly',label:'仅符号'}]}/>
    </div>
   </div>
   {displayGroups.map(group=><div key={group.title} className="astro-chart-display-group my-3.5">
    <h5 className="mb-1 font-semibold">{group.title}</h5>
    {renderOptions(group.options)}
   </div>)}
  </section>
  <section aria-label="经典尊贵显示" className="my-3"><h4 tabIndex={-1}>经典尊贵显示</h4>{renderOptions(dignityOptions)}{includeGlobalOptions&&<VoidClassicalSwitch/>}</section>
  <section aria-label="解释与计算"><h4 tabIndex={-1}>解释与计算</h4>
   <CheckboxField className="astro-display-option" label="仅按本垣擢升计算互容接纳" checked={onlyRulerExalt} onChange={writeOnlyRulerExaltReception}/>
   <CheckboxField className="astro-display-option" label="星曜附带后天宫信息" checked={houseInfo} onChange={writePlanetHouseInfo}/>
   <CheckboxField className="astro-display-option" label="是否显示星 / 宫 / 座 / 相释义" checked={astroMeaning} onChange={writeAstroMeaning}/>
  </section>
  {includeGlobalOptions&&<><section aria-label="恒星与天象" style={{margin:'18px 0'}}><h4>恒星与天象</h4>
   <SegmentedGlobal title="食时刻口径（星历食相表）" value={eclipseMode} options={[{value:'max',label:'食甚时刻'},{value:'syzygy',label:'精确朔望'}]} onChange={value=>setClassicalChartGlobal('eclipseTimeMode',value)}/>
  </section>
  <section aria-label="返照与推运" style={{margin:'18px 0'}}><h4>返照与推运</h4>
   <SegmentedGlobal title="行运相位容许度（推运族初值）" value={transitOrb} options={[1,2,3,5].map(value=>({value:String(value),label:`${value}°`}))} onChange={value=>setClassicalChartGlobal('transitOrb',Number(value))}/>
   <SegmentedGlobal title="太阳返照法" value={solarReturnVariant} options={[{value:'precise',label:'精确回归（现代）'},{value:'hellenistic',label:'希腊式（月定上升）'}]} onChange={value=>setClassicalChartGlobal('solarReturnVariant',value)}/>
   <SegmentedGlobal title="返照落宫投影" value={returnLatitudeMode} options={[{value:'ecliptic',label:'黄道度（常规）'},{value:'withLatitude',label:'计入黄纬（Umar al-Tabari 法）'}]} onChange={value=>setClassicalChartGlobal('returnLatitudeMode',value)}/>
  </section></>}
 </>;
}
