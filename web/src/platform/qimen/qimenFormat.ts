import { parseDateParts } from "./dateStrSafe.js";
import { normalizeQimenRelatedPeople, type QimenRelatedPerson } from "./qimenRelatedPeople";
import { paiPanTypeToBackendMode, type BackendQimenMode } from "./route";

export interface ComputeQimenParams {
  date?: string;
  time?: string;
  zone?: string;
  longitude?: number;
  latitude?: number;
  lon?: number;
  lat?: number;
  cityName?: string;
  place?: string;
  gender?: string | number;
  options?: Record<string, unknown>;
  paiPanType?: number;
  qijuMethod?: string;
  school?: string;
  timeAlg?: number;
  kongMode?: string;
  yimaMode?: string;
  after23NewDay?: number;
  fengJu?: boolean;
  shuziReportNumber?: string;
  [key: string]: unknown;
}

export interface QimenPanCell {
  palaceNum: number;
  palaceName: string;
  diGan: string;
  tianGan: string;
  tianXing: string;
  door: string;
  god: string;
  isCenter: boolean;
  isFeipan?: boolean;
  isZhiFu?: boolean;
  isZhiShi?: boolean;
  hasJiXing?: boolean;
  hasRuMu?: boolean;
  hasMenPo?: boolean;
  hasKongWang?: boolean;
  isYiMa?: boolean;
  anGan?: string;
  anZhi?: string;
  jiTianGan?: string;
  tianQin?: boolean;
  jinhanDir?: string;
  jinhanDoorJi?: string;
  jinhanStarJi?: string;
  isXiShen?: boolean;
  isDaJi?: boolean;
  isJinhan?: boolean;
  [key: string]: unknown;
}

export interface QimenGanZhi {
  year: string;
  month: string;
  day: string;
  time: string;
  [key: string]: unknown;
}

export interface QimenYiMa {
  palace?: number;
  yimaZhi?: string;
  mode?: string;
  text?: string;
  [key: string]: unknown;
}

export interface QimenJinhanInfo {
  dayGz?: string;
  pantype?: string;
  menPai?: string;
  center?: string;
  xiShen?: string;
  jiShi?: string;
  daJiFang?: string;
  shiText?: string;
  [key: string]: unknown;
}

export interface QimenPan {
  cells: QimenPanCell[];
  ganzhi: QimenGanZhi;
  juText: string;
  jieqiText?: string;
  xunShou?: string;
  fuTou?: string;
  zhiFu?: string;
  zhiShi?: string;
  zhiFuPalace?: number;
  zhiShiPalace?: number;
  xunKong?: Record<string, unknown>;
  xunkong?: Record<string, unknown>;
  allKong?: Record<string, string> | null;
  kongWang?: string;
  yiMa?: QimenYiMa;
  realSunTime?: string;
  dateStr?: string;
  timeStr?: string;
  lunarText?: string;
  jiedelta?: string;
  keIndex?: number | null;
  keGanZhi?: string;
  keTimeGanZhi?: string;
  isFeipan?: boolean;
  isJinhan?: boolean;
  jinhan?: QimenJinhanInfo;
  shuziInfo?: Record<string, unknown> | null;
  jiGan?: Record<string, unknown>;
  tuiYan?: Record<string, unknown>;
  faRelatedPeople?: QimenRelatedPerson[];
  options?: {
    boardTag?: string;
    paiPanType?: number;
    paiPanLabel?: string;
    qijuMethod?: string;
    school?: string;
    jinhanMenPai?: string;
    jinhanMenPaiLabel?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface QimenSelectedView {
  "干支": string;
  "排局": string;
  "節氣"?: string;
  "节气"?: string;
  "旬首": string;
  "值符值使": {
    "值符星宮": [string, string];
    "值符星宫": [string, string];
    "值使門宮": [string, string];
    "值使门宫": [string, string];
    [key: string]: unknown;
  };
  "旬空": Record<string, unknown>;
  "馬星": Record<string, string>;
  "马星": Record<string, string>;
  "神": Record<string, string>;
  "星": Record<string, string>;
  "門": Record<string, string>;
  "门": Record<string, string>;
  "天盤": Record<string, string>;
  "天盘": Record<string, string>;
  "地盤": Record<string, string>;
  "地盘": Record<string, string>;
  [key: string]: unknown;
}

export interface QimenComputeResult {
  mode: BackendQimenMode;
  ninePalaces: QimenPanCell[];
  pan: QimenPan;
  selected: QimenSelectedView;
  qijuMethod?: string;
  ju: string;
  dateStr: string;
  timeStr: string;
  realSunTime: string;
  ganzhiStr: string;
  ganzhi: QimenGanZhi;
  modeLabel: string;
  [key: string]: unknown;
}

export interface QimenCalendarResult {
  birth: string;
  jiedelta?: string;
  isDiurnal?: boolean;
}

export interface QimenCalendarSource {
  nongli: QimenCalendarResult;
  displaySolarTime: string;
  backendPan?: Record<string, unknown>;
}

export function qimenTimeOptions(params: ComputeQimenParams) {
  const options = params.options ?? {};
  const boundaryBit = (value: unknown) => (value === 0 || value === "0" || value === false ? 0 : 1);
  return {
    timeAlg: Number(params.timeAlg ?? options.timeAlg) === 1 ? (1 as const) : (0 as const),
    after23NewDay: boundaryBit(params.after23NewDay ?? options.after23NewDay),
    lateZiHourUseNextDay: boundaryBit(params.lateZiHourUseNextDay ?? options.lateZiHourUseNextDay),
  };
}

export function qimenMoment(text: string) {
  const date = parseDateParts(text);
  const clock = /\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!date || !clock) throw new Error("奇门排盘时间无效");
  return { ...date, hour: Number(clock[1]), minute: Number(clock[2]), second: Number(clock[3] ?? 0) };
}

/** Convert an already calculated pan into the shared nine-palace view shape. */
export function qimenResultFromPan(
  params: ComputeQimenParams,
  pan: QimenPan,
  options: Record<string, unknown> = params.options || {},
  displaySolarTime?: string,
): QimenComputeResult {
  const dateStr = String(params.date || "");
  const timeStr = String(params.time || "");
  // An explicit empty selection must also suppress the legacy global fallback.
  pan.faRelatedPeople = normalizeQimenRelatedPeople(params.faRelatedPeople ?? options.faRelatedPeople);

  const shenMap: Record<string, string> = {};
  const xingMap: Record<string, string> = {};
  const menMap: Record<string, string> = {};
  const tianMap: Record<string, string> = {};
  const diMap: Record<string, string> = {};

  (pan.cells || []).forEach((c: QimenPanCell) => {
    const pName = c.palaceName;
    shenMap[pName] = c.god || "";
    xingMap[pName] = c.tianXing
      ? (c.tianXing.length === 1 ? `天${c.tianXing}` : c.tianXing)
      : "";
    menMap[pName] = c.door ? (c.door.endsWith("门") ? c.door : `${c.door}门`) : "";
    tianMap[pName] = c.tianGan || "";
    diMap[pName] = c.diGan || "";

    if (pName === "离") {
      shenMap["離"] = shenMap["离"];
      xingMap["離"] = xingMap["离"];
      menMap["離"] = menMap["离"];
      tianMap["離"] = tianMap["离"];
      diMap["離"] = diMap["离"];
    }
    if (pName === "兑") {
      shenMap["兌"] = shenMap["兑"];
      xingMap["兌"] = xingMap["兑"];
      menMap["兌"] = menMap["兑"];
      tianMap["兌"] = tianMap["兑"];
      diMap["兌"] = diMap["兑"];
    }
  });

  const ganzhiStr = `${pan.ganzhi.year}年 ${pan.ganzhi.month}月 ${pan.ganzhi.day}日 ${pan.ganzhi.time}时`;
  const palaceName = (num: number | undefined) => pan.cells?.find((cell) => cell.palaceNum === num)?.palaceName || "";
  const zfGong = palaceName(pan.zhiFuPalace);
  const zsGong = palaceName(pan.zhiShiPalace);
  const yiMaPalace = Number(pan.yiMa?.palace || 0);
  const yiMaName = yiMaPalace >= 1 && yiMaPalace <= 9
    ? String(pan.cells?.[yiMaPalace - 1]?.palaceName || "") : "";
  const yiMaBranch = String(pan.yiMa?.yimaZhi || "");
  const yiMaSelected: Record<string, string> = {};
  if (yiMaName && yiMaBranch) {
    yiMaSelected[yiMaName] = yiMaBranch;
    yiMaSelected[pan.yiMa?.mode === "time" ? "时马" : "日马"] = yiMaBranch;
  }

  const selected: QimenSelectedView = {
    "干支": ganzhiStr,
    "排局": pan.juText,
    ...(pan.jieqiText != null ? { "節氣": pan.jieqiText, "节气": pan.jieqiText } : {}),
    "旬首": pan.xunShou || "",
    "值符值使": {
      "值符星宮": [pan.zhiFu || "", zfGong],
      "值符星宫": [pan.zhiFu || "", zfGong],
      "值使門宮": [pan.zhiShi || "", zsGong],
      "值使门宫": [pan.zhiShi || "", zsGong],
    },
    "旬空": pan.xunKong || { 日空: pan.kongWang || "" },
    "馬星": yiMaSelected,
    "马星": yiMaSelected,
    "神": shenMap,
    "星": xingMap,
    "門": menMap,
    "门": menMap,
    "天盤": tianMap,
    "天盘": tianMap,
    "地盤": diMap,
    "地盘": diMap,
  };

  const qijuMethod = typeof options.qijuMethod === "string" ? options.qijuMethod : undefined;
  const modeLabel =
    pan.options?.boardTag ||
    `时家·${String(options.school || "转盘")} (${options.qijuMethod === "zhirun" ? "置闰" : String(options.qijuMethod)})`;

  const reportedMode = paiPanTypeToBackendMode(options.paiPanType) ?? "hour";

  return {
    mode: reportedMode,
    ninePalaces: pan.cells || [],
    pan,
    selected,
    qijuMethod,
    ju: pan.juText,
    dateStr,
    timeStr,
    realSunTime: displaySolarTime ?? String(pan.realSunTime || ""),
    ganzhiStr,
    ganzhi: pan.ganzhi,
    modeLabel,
  };
}
