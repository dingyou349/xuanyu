declare module 'lunar-javascript' {
  export const Solar: any;
  export const Lunar: any;
  export const EightChar: any;
  export const SolarMonth: any;
  export const SolarYear: any;
  export const SolarUtil: any;
  export const LunarYear: any;
  export const LunarMonth: any;
  export const LunarUtil: any;
}

declare module '*/DunJiaCalc' {
  export function computeShuziYongShenGong(text: string): { digits: string; sum: number; gong: number; gua: string; direction: string } | null;
  export interface OptionItem {
    value: string | number;
    label: string;
    [key: string]: any;
  }
  export const PAIPAN_OPTIONS: OptionItem[];
  export const QIJU_METHOD_OPTIONS: OptionItem[];
  export const QIJU_METHOD_SHIJIA_OPTIONS: OptionItem[];
  export const SCHOOL_OPTIONS: OptionItem[];
  export const CHART_CATEGORY_OPTIONS: OptionItem[];
  export const YUEJIA_QIJU_OPTIONS: OptionItem[];
  export const ZHISHI_OPTIONS: OptionItem[];
  export const KONG_MODE_OPTIONS: OptionItem[];
  export const MA_MODE_OPTIONS: OptionItem[];
  export const SEX_OPTIONS: OptionItem[];
  export const YIXING_OPTIONS: OptionItem[];
  export const DAY_SWITCH_OPTIONS: OptionItem[];
  export const TIME_ALG_OPTIONS: OptionItem[];
  export const ZHIRUN_LEAP_OPTIONS: OptionItem[];
  export const GODS_PRESET_OPTIONS: OptionItem[];
  export const JIGONG_MODE_OPTIONS: OptionItem[];
  export const ANGAN_MODE_OPTIONS: OptionItem[];
  export const DATE_TYPE_OPTIONS: OptionItem[];
  export const LEAP_MONTH_OPTIONS: OptionItem[];

  export function birthToYearGan(birth: string): string;
  export function qijuMethodOptionsFor(paiPanType: number): OptionItem[];
  export function qijuMethodSelectValue(paiPanType: number, qijuMethod: string): string;
  export function qijuMethodOptionPatch(key: string, nextVal: unknown, curOptions?: Record<string, any>): Record<string, any>;
  export function applyQijuMethodPatch(prev: Record<string, any> | null | undefined, next: Record<string, any> | null | undefined, meta?: Record<string, any>): Record<string, any>;
  export function godsPresetApplies(options?: Record<string, any>): boolean;
  export function resolveCurrentJieqi(nongli: any, dtParts: any, jieqiYearSeeds?: any, zone?: string): string;
  export function calcDunJia(fields: any, nongli: any, options: any, context?: any): any;
  export function panAnGan(mode: string, context: Record<string, unknown>): Record<string, string> | null;
  export function resolveJiGong(mode: string, yinYang: string, solarTerm: string): string;
  export { jiGanRows, tuiYanRows, jiGanLines, tuiYanLines, anGanLines, TUIYAN_VIEW_OPTIONS, TUIYAN_GONG_OPTIONS } from '../platform/qimen/qimenOverlays.js';
  export function normalizeKinqimenData(backend: Record<string, unknown>, fallback: any, options: any, nongli: unknown): any;
  /** 路由单一真值源（参考端逐字移植）：盘家是否走后端、本地专有口径键、节气种子判据。 */
  export function isKinqimenMode(paiPanType: any): boolean;
  export function qimenLocalOnlyOverrides(options: any): string[];
  export function isQimenLocalRoute(options: any): boolean;
  export function needJieqiYearSeed(options: any): boolean;
  export function jieqiSeedYears(options: any, year: any): number[];
  export function jieqiSeedSignature(seeds: any): string;
  export function buildDunJiaSnapshotText(pan: any): string;
  export function buildQimenShenSha(ganzhi: any, isDiurnal: boolean | null): any;
  export function calcSanYuan(arg: any): any;
  export function getSolarTermDate(arg: any): any;
  export function buildLocalJieqiYearSeed(year: any, zone: any): any;
  const content: any;
  export default content;
}

declare module '*/DunJiaBaGongRules' {
  interface OverviewLocation {
    palace: number;
    palaceName: string;
    dir: string;
  }
  interface OverviewPattern extends OverviewLocation { name: string }
  export function formatPatternInterpretation(name: string, type?: "ji" | "xiong"): string;
  export function buildQimenBaGongPanelData(pan: unknown, palaceNum: number): {
    tianGan: string;
    diGan: string;
    renDoor: string;
    baseDoor: string;
    godFull: string;
    jiPatterns: string[];
    jiPatternDetails: string[];
    xiongPatterns: string[];
    xiongPatternDetails: string[];
    tenGanText: string;
    doorBaseText: string;
    doorTianText: string;
    godDoorText: string;
    menFangYiGua: string;
    menFangYiGuaText: string;
  };
  export function buildQimenOverviewSummary(pan: unknown): {
    dun: OverviewPattern[];
    ji: OverviewPattern[];
    xiong: OverviewPattern[];
    sanQiDeshi: OverviewLocation | null;
    sixHarm: {
      jiXing: string[];
      ruMu: string[];
      menPo: string[];
      kongWang: string[];
      gengHu: Array<OverviewLocation & { label: string }>;
    };
    zhiFu: OverviewLocation & { star: string };
    zhiShi: OverviewLocation & { door: string };
  } | null;
  export function buildQimenFuShiYiGua(pan: any): any;
  export function buildQimenBaGongSnapshotLines(pan: any): any;
  export function buildQimenBaGongKeYingSnapshotLines(pan: any): any;
  const content: any;
  export default content;
}

// ── 六爻引擎（原版 astrostudyui/components/gua/*.js 逐字副本）──
declare module '*/LiuYaoEngine.js' {
  export function pureGuaOf(gua: any): { name: string; value: number[] } | null;
  export function guaShenOf(gua: any): any;
  export function parseYaoName(name: string): { zhi: string; wuxing: string; liuqin: string; shiYing: string };
}
declare module '*/liuyaoDongBian.js' {
  export function bianGuaOf(gua: any, moving: number[]): any;
}
declare module '*/liuyaoTianshi.js' {
  export function analyzeTianshiAncient(input: any): any;
}
declare module '*/liuyaoGuFa.js' {
  export function yueLiuShen(monthNum: number): Record<string, string> | null;
  export function ganForYaos(gua: any): string[] | null;
  export function nayinOf(gan: string, zhi: string): { name: string; wuxing: string } | null;
}
declare module '*/liuyaoDuanJue.js' {
  export function riYueYinDong(yaos: any[], gans: string[] | null, context: any): any;
  export function sanCengEnv(context: any): Record<string, string>;
}

declare module '*/liuyaoFacade.js' {
  export function guaFromLines(lines: number[]): any;
  export function analyzeLiuyao(gua: any, movingPositions: number[], ctx: any, settings?: any): any;
}
declare module '*/GuaConst.js' {
  export const Gua64: Array<{ name?: string; value?: number[] }>;
  export const Gua8: Array<{ name: string; abrname?: string; value: number[] }>;
  export const ZiList: string[];
  export const HourZi: string[];
  export const SixGods: any;
  export const LiuQi: any;
  export function getGua64(key: number): any;
  export function getXunEmpty(gan: string, zhi: string): string;
  export function randYao(): { value: number; change: boolean };
}
declare module '*/LiuYaoConst.js' {
  export const DIZHI: string[];
  export const TIANGAN: string[];
  export const GAN_WUXING: Record<string, string>;
  export const ZHI_YINYANG: Record<string, string>;
  export const ZHI_CANGGAN: Record<string, string>;
  export const CHANGSHENG_START: Record<string, string>;
  export const CHANGSHENG_START_ALT: Record<string, string>;
  export function yarrowYaoFromRoll(r: number): { value: number; change: boolean };
  export function yarrowYao(): { value: number; change: boolean };
}
declare module '*/helper.js' {
  export function littleEndian(bits: number[]): number;
  export function randomNum(exp?: number): number;
  export function randomStr(len?: number): string;
  export function formatDate(dt: Date): string;
}
declare module '*/safeStorage.js' {
  export function safeLocalStorageGet(key: string): string | null;
  export function safeLocalStorageSet(key: string, value: string): boolean;
  export function safeLocalStorageRemove(key: string): boolean;
}
declare module '*/liuyaoSchools.js' {
  export const DEFAULT_LIUYAO_SETTINGS: Record<string, any>;
  export const LIUYAO_PRESETS: Record<string, any>;
  export const LIUYAO_SCHOOL_OPTIONS: Array<{ value: string; label: string }>;
  export function applyPreset(presetKey: string, current: any): any;
  export function setOption(settings: any, key: string, value: any): any;
  export function normalizeLiuyaoSettings(raw: any): any;
  export function loadPersistedLiuyaoSettings(): any | null;
  export function persistLiuyaoSettings(settings: any): void;
}
declare module '*/liuyaoYongShen.js' {
  export const YONGSHEN_CATEGORIES: Array<{ key: string; label: string; yong: string; note?: string }>;
  export const YONG_MANUAL_OPTIONS: string[];
  export function analyzeYongShen(...args: any[]): any;
}

// 原版纯 JS 算法副本（如风水流派）统一按无类型模块导入；具体模块可另行声明。
declare module "*.js";
