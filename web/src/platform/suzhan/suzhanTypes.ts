import type { SuZhanFields } from "./fieldsAdapter";

/** 宿占（宿盘）适配器数据结构声明。 */

export interface SuZhanSignRa {
  id?: string;
  ra?: number;
  decl?: number;
  [key: string]: unknown;
}

export interface SuZhanChartObject {
  id: string;
  name?: string;
  ra?: number;
  lon?: number;
  signlon?: number;
  sign?: string;
  lonspeed?: number;
  su28?: string;
  house?: string;
  eastPointLon?: number;
  [key: string]: unknown;
}

export interface SuZhanFixedStarSu28 {
  name: string;
  ra: number;
  lon?: number;
  sign?: string;
  signlon?: number;
  wuxing?: string;
  animal?: string;
  type?: string;
  planets?: SuZhanChartObject[];
  [key: string]: unknown;
}

export interface SuZhanBaziBranch {
  cell?: string;
  [key: string]: unknown;
}

export interface SuZhanBaziPillar {
  ganzi: string;
  naying: string;
  branch: SuZhanBaziBranch | null;
  [key: string]: unknown;
}

export interface SuZhanGuolaoZiGodsRow {
  goodGods: unknown[];
  neutralGods: unknown[];
  badGods: unknown[];
  [key: string]: unknown;
}

export interface SuZhanNongliRecord {
  year?: string;
  month?: string;
  day?: string;
  time?: string;
  birth?: string;
  solarTime?: string;
  clockTime?: string;
  jiedelta?: string;
  leap?: boolean;
  bazi?: {
    year?: Partial<SuZhanBaziPillar>;
    month?: Partial<SuZhanBaziPillar>;
    day?: Partial<SuZhanBaziPillar>;
    time?: Partial<SuZhanBaziPillar>;
    guolaoGods?: {
      ziGods?: Record<string, SuZhanGuolaoZiGodsRow>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface SuZhanDrawingNongliRecord extends SuZhanNongliRecord {
  year: string;
  month: string;
  day: string;
  time: string;
  birth: string;
  bazi: {
    year: SuZhanBaziPillar;
    month: SuZhanBaziPillar;
    day: SuZhanBaziPillar;
    time: SuZhanBaziPillar & { branch: SuZhanBaziBranch & { cell: string } };
    guolaoGods: {
      ziGods: Record<string, SuZhanGuolaoZiGodsRow>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

export interface SuZhanChartData {
  objects?: SuZhanChartObject[];
  houses?: unknown[];
  fixedStarSu28?: SuZhanFixedStarSu28[];
  signsRA?: SuZhanSignRa[];
  nongli?: SuZhanNongliRecord | null;
  zodiacal?: unknown;
  [key: string]: unknown;
}

export interface SuZhanBoardChartData extends SuZhanChartData {
  objects: SuZhanChartObject[];
  fixedStarSu28: SuZhanFixedStarSu28[];
  aspects: unknown;
  lots: unknown;
  nongli?: SuZhanNongliRecord | null;
}

export interface SuZhanChartValue {
  chart: SuZhanChartData;
  aspects: unknown;
  lots: unknown;
}

export interface SuZhanChartValueInput {
  chart?: SuZhanChartData | Record<string, unknown> | null;
  aspects?: unknown;
  lots?: unknown;
}

export interface SuZhanBaziNativeResponse {
  result?: { bazi?: { nongli?: SuZhanNongliRecord; fourColumns?: Record<string, Partial<SuZhanBaziPillar>> } };
  bazi?: { nongli?: SuZhanNongliRecord; fourColumns?: Record<string, Partial<SuZhanBaziPillar>> };
}

export interface SuZhanAstrologyNativeResponse {
  result?: {
    chart?: SuZhanChartData;
    aspects?: unknown;
    lots?: unknown;
    params?: Record<string, unknown>;
  };
}

export interface SuZhanNongli {
  /** 原版 HouseSuCenter/Su28ChartCircle 所需的农历+四柱块（真值来自原生八字引擎） */
  value: SuZhanNongliRecord | null;
  error?: string;
}

export interface SuZhanChartBundle {
  /** 返回的原始时地及计算口径，供自动挂载校验来源。 */
  calculationParams?: Record<string, unknown>;
  /** 原版 SuZhanMain 的 props.value 形态：{chart, aspects, lots} */
  chartValue: SuZhanChartValue;
  /** 面板渲染用的完整盘（SuZhanMain.render 同式浅拷贝后挂 aspects/lots/nongli） */
  boardChart: SuZhanBoardChartData;
  fields: SuZhanFields;
  /** 二十八宿距星是否 28 条、星曜入宿是否齐备 */
  su28Count: number;
  objectCount: number;
  /** 原盘时支优先的农历数据，可用于宫位和快照计算。 */
  nongli: SuZhanNongliRecord | null;
  /** 已校验且与原盘不矛盾的盘心绘制数据；可独立于仅用于宫位计算的时支。 */
  drawingNongli: SuZhanDrawingNongliRecord | null;
  nongliError?: string;
  /** 该外盘型/盘型是否具备绘制所需的星座分区。 */
  support: { ok: boolean; reason?: string };
}

export interface Su28MansionFact {
  name: string;
  /** 距星位置（按宿制档位为赤经或黄经） */
  ra: number | null;
  /** 该宿的宿界宽度（到下一宿距星，环绕 360） */
  width: number | null;
  /** 原版 HouseSu.getStarText 的真实输出（[星曜, 度, 宿, 分, (逆行)]） */
  planets: { id: string; text: string[]; ra: number | null; su28: string | null; retrograde: boolean }[];
  /** 单行文本，供表格/快照直读 */
  planetLines: string[];
}

export interface Su28ChartClassLike {
  prototype: {
    setupSuHouses: (this: {
      chartObj: unknown;
      planetDisp: Set<string> | null;
      houseMap: Map<string, SuZhanFixedStarSu28>;
    }) => void;
  };
}

export interface HouseSuStarEntry {
  planet?: SuZhanChartObject;
  data?: Array<string | null | undefined>;
}

export interface HouseSuClassLike {
  prototype: {
    getStarText: (this: {
      houseObj: SuZhanFixedStarSu28 | undefined;
      su28chart: { chartDisp: number };
    }) => HouseSuStarEntry[] | undefined;
  };
}
