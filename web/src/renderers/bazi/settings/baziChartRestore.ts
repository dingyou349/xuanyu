/**
 * Recover original PC natal calculation choices from saved chart.params.
 * Display preferences are global, but a saved calculation's eleven native
 * calculation inputs are per-chart and must NEVER be silently overwritten
 * by whichever chart's controls were visited most recently.
 */
import {DEFAULT_BAZI_OPT,type BaZiOpt} from "./baziSettingsConstants";
import {BAZI_CALCULATION_OPTION_KEYS} from "./baziCalculationInput";
import {asRecord, type BaZiParamsInput} from "../baziTypes";

const VALID:Partial<Record<keyof BaZiOpt,readonly (string|number)[]>>={
 gender:[-1,0,1],timeAlg:[0,1,2,3],phaseType:[0,1,2],
 godKeyPos:["年","日","年日"],
 ziHourMode:["zichu","zichuToday","yezi","zizheng"],
 minggongMethod:["tongxing","shufa","fengyou"],
 fenyeVersion:["common","fajue"],southMonth:["none","chong"],
 jieqiFrame:["apparent","absolute"],adjustJieqi:[0,1],
 luRenGe:["luren","benqi"],guaScheme:["najia","fangwei"],
 dayunPrecision:["precise","integer"],cangVersion:["common","fenye"],
 zodiacBoundary:["lichun","lunar"],tianyiSchool:["xieji","ziping"]
};
export function restoreBaZiChartOptions(
 params:BaZiParamsInput|undefined,
 displayPrefs:BaZiOpt=DEFAULT_BAZI_OPT
):BaZiOpt {
 const paramsRec=asRecord(params);
 if(!paramsRec)return displayPrefs;
 const nestedOpts=asRecord(paramsRec.options)??{};
 const candidates:Record<string,unknown>={...nestedOpts,...paramsRec};
 const own:Record<string,unknown>={};
 for(const key of BAZI_CALCULATION_OPTION_KEYS){
  const value=candidates[key];
  if((typeof value==="string"||typeof value==="number")&&VALID[key]?.includes(value))own[key]=value;
 }
 // Native calculation gives nested options precedence for the new medical school.
 const nestedTianyi=nestedOpts.tianyiSchool;
 if((typeof nestedTianyi==="string"||typeof nestedTianyi==="number")&&VALID.tianyiSchool?.includes(nestedTianyi)){
  own.tianyiSchool=nestedTianyi;
 }
 // Pre-legacy archive: official calendar flags without the named mode.
 if(own.ziHourMode===undefined){
  const a=Number(candidates.after23NewDay),b=Number(candidates.lateZiHourUseNextDay);
  if([0,1].includes(a)&&[0,1].includes(b)){
   own.ziHourMode=({ "11":"zichu","10":"zichuToday",
    "01":"yezi","00":"zizheng"} as const)[String(a)+String(b) as "11"|"10"|"01"|"00"];
  }
 }
 // Legacy profiles wrote "female"/"male"; the true native API uses 0/1.
 if(own.gender===undefined){
  if(["female","Female","女","坤造"].includes(String(candidates.gender)))own.gender=0;
  else if(["male","Male","男","乾造"].includes(String(candidates.gender)))own.gender=1;
 }
 return {...displayPrefs,...(own as Partial<BaZiOpt>)};
}
