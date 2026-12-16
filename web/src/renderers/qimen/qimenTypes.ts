import type { JianChuRing } from "../../platform/calendar/jianChu";
import type { QimenOverlayPan } from "../../platform/qimen/qimenOverlays";
import type { QimenBoardCell } from "./qimenEvaluator";

export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function asRecord(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function asOptionalString(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

export function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  return undefined;
}

export type QimenGanZhi = {
  year?: string;
  month?: string;
  day?: string;
  time?: string;
};

export type QimenYiMa = {
  yimaZhi?: string;
  text?: string;
};

export type QimenPanOptions = {
  paiPanType?: number;
  paiPanLabel?: string;
  qimenMode?: string;
  school?: string;
  schoolLabel?: string;
  qijuMethod?: string;
  qijuMethodLabel?: string;
  dingFaLabel?: string;
  boardTag?: string;
  sex?: number;
  sexLabel?: string;
  shiftLabel?: string;
  daySwitchLabel?: string;
  timeAlgLabel?: string;
  fengJuLabel?: string;
  jiGongMode?: string;
  jinhanMenPai?: string;
  jinhanMenPaiLabel?: string;
  chartCategory?: string;
  showPatternInterpretation?: boolean;
};

export type QimenJinhanCell = {
  palaceNum: number;
  palaceName: string;
  isCenter: boolean;
  door: string;
  tianXing: string;
  tianGan?: string;
  diGan?: string;
  god?: string;
  jinhanDoorJi?: string;
  jinhanStarJi?: string;
  jinhanDir?: string;
  isXiShen?: boolean;
  isDaJi?: boolean;
};

export type QimenJinhanInfo = {
  ju?: string;
  xiShen?: string;
  jiShi?: string;
  daJiFang?: string;
  dayGz?: string;
  pantype?: string;
  center?: string;
  menPai?: string;
  shiText?: string;
  heShen?: string[];
  stars?: UnknownRecord;
  doors?: UnknownRecord;
  gods?: UnknownRecord;
  yearFamily?: string;
};

export type QimenPanCell = QimenBoardCell & {
  isCenter?: boolean;
  door?: string;
  star?: string;
  tianXing?: string;
  god?: string;
  jinhanDoorJi?: string;
  jinhanStarJi?: string;
  jinhanDir?: string;
  isXiShen?: boolean;
  isDaJi?: boolean;
};

export type QimenShenShaItem = {
  group?: string;
  name: string;
  value: string;
};

export type QimenShenShaGroup = {
  group: string;
  items: QimenShenShaItem[];
};

export type QimenShenShaData = {
  groups?: unknown[];
  allItems?: unknown[];
};

export type QimenPanData = QimenOverlayPan & {
  cells?: QimenPanCell[];
  ganzhi?: QimenGanZhi | string;
  keGanZhi?: string;
  juText?: string;
  jieqiText?: string;
  xunShou?: string;
  zhiFu?: string;
  zhiShi?: string;
  fuTou?: string;
  lunarText?: string;
  realSunTime?: string;
  qimenModeLabel?: string;
  kongWang?: string;
  xunKong?: UnknownRecord;
  allKong?: UnknownRecord;
  yiMa?: QimenYiMa | string;
  fengJu?: boolean;
  isJinhan?: boolean;
  jinhan?: QimenJinhanInfo;
  jianChu?: JianChuRing;
  options?: QimenPanOptions;
  shenSha?: QimenShenShaData;
  faRelatedPeople?: unknown;
  algorithmProvenance?: string;
  sourceCalendar?: UnknownRecord;
};

export type QimenPanInput = QimenPanData | UnknownRecord | null | undefined;

export function asQimenPan(value: unknown): QimenPanData | undefined {
  if (!isRecord(value)) return undefined;
  return value as QimenPanData;
}

export function readPanGanZhi(pan: QimenPanData | undefined): QimenGanZhi | undefined {
  if (!pan || !isRecord(pan.ganzhi)) return undefined;
  const gz = pan.ganzhi;
  return {
    year: asOptionalString(gz.year),
    month: asOptionalString(gz.month),
    day: asOptionalString(gz.day),
    time: asOptionalString(gz.time),
  };
}

export function readPanYiMa(pan: QimenPanData | undefined): QimenYiMa | undefined {
  if (!pan || !isRecord(pan.yiMa)) return undefined;
  return {
    yimaZhi: asOptionalString(pan.yiMa.yimaZhi),
    text: asOptionalString(pan.yiMa.text),
  };
}

export type QiMenChartParams = {
  options?: UnknownRecord;
  date?: string;
  time?: string;
  realSunTime?: string;
  longitude?: number;
  latitude?: number;
  lon?: number;
  lat?: number;
  place?: string;
  cityName?: string;
  gender?: string;
  zone?: string;
  paiPanType?: number;
  qijuMethod?: string;
  school?: string;
  timeAlg?: number;
  kongMode?: string;
  yimaMode?: string;
  after23NewDay?: number;
  fengJu?: boolean;
  shuziReportNumber?: string;
  faRelatedPeople?: unknown;
};

export type QiMenChartParamsInput = QiMenChartParams | UnknownRecord;

export type QiMenRecalculateParams = UnknownRecord;

export type QiMenRecalculateHandler = (
  updatedParams?: QiMenRecalculateParams,
  updatedName?: string,
) => void;

export type QiMenStudioChart =
  | {
      result?: unknown;
      params?: QiMenChartParamsInput;
      kind?: string;
      name?: string;
    }
  | (UnknownRecord & {
      result?: unknown;
      params?: QiMenChartParamsInput;
    });
