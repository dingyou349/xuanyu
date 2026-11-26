// @ts-nocheck
/**
 * 离线计算引擎 - 八字全息排盘引擎 (BaZi Offline Calculation Engine)
 */
import { Solar, Lunar, LunarUtil, EightChar } from "lunar-javascript";
import { computeWuxingStrength } from "../baziOfflineWuxingOriginal";
import { computeGejuYongShen } from "../baziOfflineGejuYongShenOriginal";
import { computeFenYe } from "../baziOfflineFenYeOriginal";
import { computeMangPai } from "../baziOfflineMangPaiOriginal";
import { buildBaziOriginalNongli, baziZiweiLunarFor } from "../baziOfflineNongliOriginal";
import { parseBaziCivilTime, adjustBaziSolarParts, parseBaziZoneHours } from "../baziOfflineCivilOriginal";
import { baziAbsoluteTimeLunar, baziOriginalGanziPhase, baziOriginalNayinPhase, baziOriginalShufaPalaces } from "../baziOfflineBeijingJieqiSource";
import { baziOriginalPillarGua } from "../baziOfflineGuaOriginal";
import { calcFourPillarShenSha } from "../baziOfflineShenShaOriginal";
import { buildStemBranchRelations } from "../baziOfflineRelationsOriginal";
import { baziOriginalLuckPeriods } from "../baziOfflineFlowPeriodsOriginal";
import { DI_ZI, NA_YIN_MAP } from "../../renderers/ziwei/ziweiConstants";
import { calcEquationOfTime } from "./offlineAstroMath";

export const HEAVENLY_STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export const EARTHLY_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export const HIDDEN_STEMS: [string, string][][] = [
  [["癸", "Water"]],                                              // 子
  [["己", "Earth"], ["癸", "Water"], ["辛", "Metal"]],             // 丑
  [["甲", "Wood"], ["丙", "Fire"], ["戊", "Earth"]],               // 寅
  [["乙", "Wood"]],                                              // 卯
  [["戊", "Earth"], ["乙", "Wood"], ["癸", "Water"]],             // 辰
  [["丙", "Fire"], ["庚", "Metal"], ["戊", "Earth"]],             // 巳
  [["丁", "Fire"], ["己", "Earth"]],                             // 午
  [["己", "Earth"], ["丁", "Fire"], ["乙", "Wood"]],             // 未
  [["庚", "Metal"], ["壬", "Water"], ["戊", "Earth"]],             // 申
  [["辛", "Metal"]],                                              // 酉
  [["戊", "Earth"], ["辛", "Metal"], ["丁", "Fire"]],             // 戌
  [["壬", "Water"], ["甲", "Wood"]],                              // 亥
];

export const NA_YIN = [
  "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土", "剑锋金", "剑锋金",
  "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土", "白蜡金", "白蜡金", "杨柳木", "杨柳木",
  "泉中水", "泉中水", "屋上土", "屋上土", "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水",
  "沙中金", "沙中金", "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
  "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金", "桑柘木", "桑柘木",
  "大溪水", "大溪水", "沙中土", "沙中土", "天上火", "天上火", "石榴木", "石榴木", "大海水", "大海水",
];

export const SixtyJiaZi = [
  "甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉",
  "甲戌", "乙亥", "丙子", "丁丑", "戊寅", "己卯", "庚辰", "辛巳", "壬午", "癸未",
  "甲申", "乙酉", "丙戌", "丁亥", "戊子", "己丑", "庚寅", "辛卯", "壬辰", "癸巳",
  "甲午", "乙未", "丙申", "丁酉", "戊戌", "己亥", "庚子", "辛丑", "壬寅", "癸卯",
  "甲辰", "乙巳", "丙午", "丁未", "戊申", "己酉", "庚戌", "辛亥", "壬子", "癸丑",
  "甲寅", "乙卯", "丙辰", "丁巳", "戊午", "己未", "庚申", "辛酉", "壬戌", "癸亥",
];

const mod = (n: number, m: number) => ((n % m) + m) % m;

const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const STEM_ORDER = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

export function getXunEmpty(stem: string, branch: string): string {
  const sIdx = STEM_ORDER.indexOf(stem);
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (sIdx === -1 || bIdx === -1) return "";
  const diff = ((bIdx - sIdx) % 12 + 12) % 12;
  const emptyMap: Record<number, string> = {
    0: "戌亥",
    10: "申酉",
    8: "午未",
    6: "辰巳",
    4: "寅卯",
    2: "子丑",
  };
  return emptyMap[diff] || "";
}

const CHANG_SHENG_START: Record<string, { start: number; forward: boolean }> = {
  甲: { start: 11, forward: true },
  丙: { start: 2, forward: true },
  戊: { start: 2, forward: true },
  庚: { start: 5, forward: true },
  壬: { start: 8, forward: true },
  乙: { start: 6, forward: false },
  丁: { start: 9, forward: false },
  己: { start: 9, forward: false },
  辛: { start: 0, forward: false },
  癸: { start: 3, forward: false },
};

const CHANG_SHENG_NAMES = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养",
];

export function getChangSheng(dayStem: string, branch: string): string {
  const cfg = CHANG_SHENG_START[dayStem];
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (!cfg || bIdx === -1) return "";
  const step = cfg.forward
    ? ((bIdx - cfg.start) % 12 + 12) % 12
    : ((cfg.start - bIdx) % 12 + 12) % 12;
  return CHANG_SHENG_NAMES[step] || "";
}


/**
 * Web fallback Bazi engine: native Rust remains authoritative for advanced options.
 */
export function computeBazi(params: any): any {
  const dateStr = params.date;
  const {year,month,day,hour,minute,second} = parseBaziCivilTime(params);
  const zoneOffset = parseBaziZoneHours(params.zone);
  const isFemale = params.gender === "female" || params.gender === "Female" ||
    params.gender === "坤造" || params.gender === false || params.gender === 0 || params.gender === "0";
  const genderInt = isFemale ? 0 : 1;

  // PC astro-study uses setUTCFullYear; Date.UTC misinterprets AD 1..99.
  const {year:sYear,month:sMonth,day:sDay,hour:sHour,minute:sMin,second:sSec} =
    adjustBaziSolarParts({year,month,day,hour,minute,second},params,calcEquationOfTime);
  // 通过高精度历法库计算干支八字
  const solar = Solar.fromYmdHms(sYear, sMonth, sDay, sHour, sMin, sSec);
  const lunar = solar.getLunar();
  // Windows PC: Beijing-based term/year/month, local-clock day/hour.
  const baziLunar = baziAbsoluteTimeLunar(solar,params);
  const eightChar = baziLunar.getEightChar();
  const after23 = params.after23NewDay === 1 || params.after23NewDay === "1" ||
    params.after23NewDay === true;
  eightChar.setSect(after23 ? 1 : 2);

  const yearStem = eightChar.getYearGan();
  const yearBranch = eightChar.getYearZhi();
  const monthStem = eightChar.getMonthGan();
  const monthBranch = eightChar.getMonthZhi();
  const dayStem = eightChar.getDayGan();
  const dayBranch = eightChar.getDayZhi();
  let hourStem = eightChar.getTimeGan();
  const hourBranch = eightChar.getTimeZhi();
  const lateZiToday = params.lateZiHourUseNextDay === 0 ||
    params.lateZiHourUseNextDay === "0" || params.lateZiHourUseNextDay === false;
  if (lateZiToday && sHour === 23) {
    // PC computeOverrideTimeGan: seed 子时 from the unmoved Exact2 day.
    const ganToday = lunar.getDayGanIndexExact2();
    const ziIndex = lunar.getTimeZhiIndex();
    hourStem = HEAVENLY_STEMS[(ganToday % 5 * 2 + ziIndex) % 10];
  }
  const hourNayin = LunarUtil.NAYIN?.[`${hourStem}${hourBranch}`] || eightChar.getTimeNaYin();

  const jdn = solar.getJulianDay ? Math.floor(solar.getJulianDay()) : calculateJd(year, month, day, hour, 0, 0, zoneOffset).jdn;

  const getTenGod = (dStem: string, tStem: string) => {
    const dI = HEAVENLY_STEMS.indexOf(dStem);
    const tI = HEAVENLY_STEMS.indexOf(tStem);
    if (dI < 0 || tI < 0) return "比";
    const dEl = Math.floor(dI / 2);
    const tEl = Math.floor(tI / 2);
    const same = dI % 2 === tI % 2;
    if (dEl === tEl) return same ? "比" : "劫";
    if ((dEl + 1) % 5 === tEl) return same ? "食" : "伤";
    if ((dEl + 2) % 5 === tEl) return same ? "才" : "财";
    if ((dEl + 3) % 5 === tEl) return same ? "杀" : "官";
    return same ? "枭" : "印";
  };

  const STEM_ELEMENT_MAP: Record<string, string> = {
    甲: "Wood", 乙: "Wood", 丙: "Fire", 丁: "Fire", 戊: "Earth", 己: "Earth", 庚: "Metal", 辛: "Metal", 壬: "Water", 癸: "Water",
  };
  const BRANCH_ELEMENT_MAP: Record<string, string> = {
    子: "Water", 丑: "Earth", 寅: "Wood", 卯: "Wood", 辰: "Earth", 巳: "Fire", 午: "Fire", 未: "Earth", 申: "Metal", 酉: "Metal", 戌: "Earth", 亥: "Water",
  };

  const getPillar = (stem: string, branch: string, role: string, hideGans: string[], nayin: string) => {
    return {
      role,
      stem,
      branch,
      tenGod: role === "日柱" ? "日元" : getTenGod(dayStem, stem),
      nayin: nayin || "",
      hiddenStems: hideGans.map((st) => ({
        stem: st,
        element: STEM_ELEMENT_MAP[st] || "Metal",
        tenGod: getTenGod(dayStem, st),
      })),
    };
  };

  const buildFourCol = (
    stem: string,
    branch: string,
    isDayMaster: boolean,
    hideGans: string[],
    nayin: string,
    diShi: string,
    xunKong: string,
    zhu: string
  ) => {
    const gz = `${stem}${branch}`;
    const gua=baziOriginalPillarGua(stem,branch);
    const emptyGods=()=>({goodGods:[],neutralGods:[],badGods:[],taisuiGods:[]});
    const polarGan=(g:string)=>HEAVENLY_STEMS.indexOf(g)%2===0?"Positive":"Negative";
    const polarBranch=(b:string)=>EARTHLY_BRANCHES.indexOf(b)%2===0?"Positive":"Negative";
    return {
      ...emptyGods(),
      zhu,
      ganzi: gz,
      ganZhi: gz,
      stem: {
        ...emptyGods(),
        cell: stem,
        gua:gua.stemGua,
        polar:polarGan(stem),
        element: STEM_ELEMENT_MAP[stem] || "Metal",
        relative: isDayMaster ? "日元" : getTenGod(dayStem, stem),
      },
      branch: {
        ...emptyGods(),
        cell: branch,
        gua:gua.branchGua,
        polar:polarBranch(branch),
        element: BRANCH_ELEMENT_MAP[branch] || "Earth",
        relative: getTenGod(dayStem,hideGans[0]||dayStem),
      },
      stemInBranch: hideGans.map((st) => ({
        ...emptyGods(),
        cell: st,
        gua:baziOriginalPillarGua(st,branch).stemGua,
        polar:polarGan(st),
        element: STEM_ELEMENT_MAP[st] || "Metal",
        relative: getTenGod(dayStem, st),
      })),
      nayin,
      naying: nayin,
      nayingPhase: baziOriginalNayinPhase(nayin,branch),
      ganziPhase: baziOriginalGanziPhase(dayStem,branch,params.phaseType,diShi),
      xunEmpty: xunKong || getXunEmpty(stem, branch),
      gua64:gua.gua64,huGua:gua.huGua,tongGua:gua.tongGua,
      huGuaUp:gua.huGuaUp,huGuaDown:gua.huGuaDown,
      zhiStarGod:{gua:""},
    };
  };

  const pillars = {
    year: getPillar(yearStem, yearBranch, "年柱", eightChar.getYearHideGan(), eightChar.getYearNaYin()),
    month: getPillar(monthStem, monthBranch, "月柱", eightChar.getMonthHideGan(), eightChar.getMonthNaYin()),
    day: getPillar(dayStem, dayBranch, "日柱", eightChar.getDayHideGan(), eightChar.getDayNaYin()),
    hour: getPillar(hourStem, hourBranch, "时柱", eightChar.getTimeHideGan(), hourNayin),
  };

  const fourColumns = {
    year: buildFourCol(yearStem, yearBranch, false, eightChar.getYearHideGan(), eightChar.getYearNaYin(), eightChar.getYearDiShi(), eightChar.getYearXunKong(),"年"),
    month: buildFourCol(monthStem, monthBranch, false, eightChar.getMonthHideGan(), eightChar.getMonthNaYin(), eightChar.getMonthDiShi(), eightChar.getMonthXunKong(),"月"),
    day: buildFourCol(dayStem, dayBranch, true, eightChar.getDayHideGan(), eightChar.getDayNaYin(), eightChar.getDayDiShi(), eightChar.getDayXunKong(),"日"),
    time: buildFourCol(hourStem, hourBranch, false, eightChar.getTimeHideGan(), hourNayin, eightChar.getTimeDiShi(), getXunEmpty(hourStem, hourBranch),"时"),
  } as Record<string,any>;

  // Windows pillarFromGanzi: auxiliary 胎元、命宫、身宫.
  // These are independent of day-master phaseType, and the two schools for
  // 命/身宫 must remain selectable rather than silently using 通行版.
  const makeAuxiliary = (ganzi:string,zhu:string) => {
    if(typeof ganzi!=="string"||ganzi.length!==2)return null;
    const stem=ganzi.charAt(0),branch=ganzi.charAt(1);
    const hidden:string[]=LunarUtil.ZHI_HIDE_GAN?.[branch]||[];
    const naying:string=LunarUtil.NAYIN?.[ganzi]||"";
    const gua=baziOriginalPillarGua(stem,branch);
    const mkStem=(g:string)=>({
      goodGods:[],neutralGods:[],badGods:[],taisuiGods:[],
      cell:g,element:STEM_ELEMENT_MAP[g]||"",
      gua:baziOriginalPillarGua(g,branch).stemGua,
      polar:HEAVENLY_STEMS.indexOf(g)%2===0?"Positive":"Negative",
      relative:getTenGod(dayStem,g),
    });
    return {
      goodGods:[],neutralGods:[],badGods:[],taisuiGods:[],
      zhu,ganzi,ganZhi:ganzi,stem:mkStem(stem),
      branch:{
        goodGods:[],neutralGods:[],badGods:[],taisuiGods:[],
        cell:branch,element:BRANCH_ELEMENT_MAP[branch]||"",
        gua:gua.branchGua,
        polar:EARTHLY_BRANCHES.indexOf(branch)%2===0?"Positive":"Negative",
        relative:getTenGod(dayStem,hidden[0]||dayStem),
      },
      stemInBranch:hidden.map(mkStem),naying,
      nayingPhase:baziOriginalNayinPhase(naying,branch),
      ganziPhase:"",xunEmpty:getXunEmpty(stem,branch),
      gua64:gua.gua64,huGua:gua.huGua,tongGua:gua.tongGua,
      huGuaUp:gua.huGuaUp,huGuaDown:gua.huGuaDown,
      zhiStarGod:{gua:""},
    };
  };
  const palaces=params.minggongMethod==="shufa"
    ? baziOriginalShufaPalaces(yearStem,monthBranch,hourBranch) : null;
  fourColumns.tai=makeAuxiliary(eightChar.getTaiYuan(),"胎");
  fourColumns.ming=makeAuxiliary(palaces?.ming||eightChar.getMingGong(),"命");
  fourColumns.shen=makeAuxiliary(palaces?.shen||eightChar.getShenGong(),"身");
  // PC four pillars use distinct 年 / 日 / 年日 shensha bases;
  // auxiliaries contribute to all stems/branches relations.
  fourColumns.ming12={zhi:fourColumns.ming?.branch?.cell||""};
  const godKeyPos=params.godKeyPos==="日"||params.godKeyPos==="年日"
    ? params.godKeyPos:"年";
  // Match native flatten_options: a nested calculation option wins over its root alias.
  const tianyiSchool=(params.options?.tianyiSchool ?? params.tianyiSchool)==="ziping" ? "ziping" : "xieji";
  fourColumns.tianyiSchool=tianyiSchool;
  const shensha:Record<string,unknown[]>=calcFourPillarShenSha(fourColumns,godKeyPos,{tianyiSchool});
  for(const key of ["year","month","day","time"]){
    const item=fourColumns[key];
    item.shenSha=shensha[key]||[];
    item.neutralGods=item.shenSha;
  }
  Object.assign(fourColumns,buildStemBranchRelations(fourColumns));

  // Original DaYun / LiuNian / XiaoYun calculation (not truncated to infancy).
  const yun=eightChar.getYun(genderInt);
  const rawDaYunList=yun.getDaYun(10);
  const {direction,mainDirection,smallDirection}=baziOriginalLuckPeriods(
    rawDaYunList,dayStem,solar,(gz,zhu)=>makeAuxiliary(gz,zhu),
    new Date().getFullYear()
  );
  const directTime = yun.getStartSolar().toYmdHms();
  // Windows baziLunarLocal.formatStartLuck (1040-1051): two display
  // precision modes with actual start hour (not hardcoded 0h).
  const directInfo=params.dayunPrecision==="integer"
    ? `出生后约${Math.max(1,Math.round(yun.getStartYear()+yun.getStartMonth()/12+yun.getStartDay()/365))}年起运`
    : `出生后${yun.getStartYear()}年${yun.getStartMonth()}个月${yun.getStartDay()}天${yun.getStartHour?.()||0}小时起运`;

  // Windows lunar display has independent civil/true-solar times and
  // 23h Ziwei calendar shifting; including split leap-month fields.
  const pad2=(n:number)=>String(n).padStart(2,"0");
  const zwLunar=baziZiweiLunarFor(lunar,solar,after23,sHour);
  const nongli:Record<string,any>=buildBaziOriginalNongli(lunar,solar,solar,zwLunar,baziLunar);
  // Exact PC 1257-1264: if 1582 Julian/Gregorian transition causes
  // the extra solar-time view to be unrepresentable, do not abort the chart.
  // The input-clock field is retained when true-solar display fails.
  try{
    nongli.clockTime=Solar.fromYmdHms(year,month,day,hour,minute,second).toYmdHms();
    const solarTimeParts=adjustBaziSolarParts(
      {year,month,day,hour,minute,second},{...params,timeAlg:0},calcEquationOfTime);
    nongli.solarTime=Solar.fromYmdHms(
      solarTimeParts.year,solarTimeParts.month,solarTimeParts.day,
      solarTimeParts.hour,solarTimeParts.minute,solarTimeParts.second).toYmdHms();
  }catch{ /* Windows source omits unrepresentable optional display time */ }
  // Original baziLunarLocal.js 1218-1235: optional human-origin ruler,
  // independently selectable 30-day tables, then conditional month weight.
  let fenYe:any=null;
  try {
    const prevJie=baziLunar.getPrevJie();
    const daysAfter=solar.getJulianDay()-prevJie.getSolar().getJulianDay();
    fenYe=computeFenYe(monthBranch,daysAfter,
      params.fenyeVersion==="fajue"?"fajue":"common");
  }catch { /* Original permits absent JieQi on uncertain boundary dates. */ }
  const cangVersion=params.cangVersion==="fenye"?"fenye":"common";
  const wuxingStrength=computeWuxingStrength(fourColumns,{
    cangVersion,siLingGan:fenYe?.ruler?.gan||"",
  });
  const gejuYongshen=computeGejuYongShen(fourColumns,wuxingStrength);
  const mangpai=computeMangPai(fourColumns);

  const baziData = {
    fourColumns,
    direction,
    mainDirection,
    smallDirection,
    nongli,
    gender: isFemale ? "Female" : "Male",
    dayMaster: {
      stem: dayStem,
      element: STEM_ELEMENT_MAP[dayStem] || "Metal",
      verdict: wuxingStrength?.dayMaster?.verdict || "",
    },
    wuxing: wuxingStrength,
    wuxingStat: wuxingStrength,
    mangpai,
    fenYe,
    gong12God:{},
    tiaohou:[],
    source:"lunar-local",
    geju: gejuYongshen?.geju,
    yongshen: gejuYongshen?.schools,
    gejuYongShen: gejuYongshen,
    dayun: direction.map((d: any) => ({
      age: d.age,
      stem: d.mainDirect.stem.cell,
      branch: d.mainDirect.branch.cell,
      year: d.startYear,
    })),
    directInfo,
    directTime,
  };

  return {
    kind: "bazi",
    gender:baziData.gender,
    local:true,
    bazi: baziData,
    fourColumns,
    direction,
    mainDirection,
    smallDirection,
    nongli,
    solarDate: `${sYear}-${sMonth}-${sDay} ${sHour}:${pad2(sMin)}`,
    jdn,
    dayMaster: dayStem,
    pillars,
    // Never emit universal fabricated 格局/用神/旺衰 values.
    pattern: gejuYongshen?.geju?.name || "",
    usefulGod: gejuYongshen?.yongshen?.xi?.join("、") || "",
    seasonStrength: wuxingStrength?.dayMaster?.verdict || "",
    directInfo,
    directTime,
    wuxingStat: wuxingStrength,
    gejuYongShen: gejuYongshen,
    fenYe,
    mangpai,
  };
}
