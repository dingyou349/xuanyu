import type { JianChuRing } from "../../platform/calendar/jianChu";
import { buildDunJiaSnapshotText, JIGONG_MODE_OPTIONS } from "../../platform/qimen/DunJiaCalc";
import { object } from "../../utils/resultValue";
import { NORMALIZE_PALACE, PALACES_LUOSHU, type PalaceMeta } from "./qimenConstants";
import type { PalaceEvaluation } from "./qimenEvaluator";
import {
  asArray,
  asQimenPan,
  asRecord,
  isRecord,
  readPanGanZhi,
  type QimenPanCell,
  type QimenPanData,
  type UnknownRecord,
} from "./qimenTypes";

export const QIMEN_PALACE_ANCHORS: Record<string, string> = {
  坎: "坎", 坎一宫: "坎", 一宫: "坎",
  坤: "坤", 坤二宫: "坤", 二宫: "坤",
  震: "震", 震三宫: "震", 三宫: "震",
  巽: "巽", 巽四宫: "巽", 四宫: "巽",
  中: "中", 中五宫: "中", 五宫: "中",
  乾: "乾", 乾六宫: "乾", 六宫: "乾",
  兑: "兑", 兑七宫: "兑", 七宫: "兑",
  艮: "艮", 艮八宫: "艮", 八宫: "艮",
  离: "离", 离九宫: "离", 九宫: "离",
};

export interface QimenAnchorHint {
  entityKey?: string;
  highlightText?: string;
  label?: string;
}

export function resolveQimenAnchorPalace(
  anchor: QimenAnchorHint,
  palaceEvaluations: PalaceEvaluation[],
): string | null {
  const hint = `${anchor.entityKey ?? ""} ${anchor.highlightText ?? ""} ${anchor.label ?? ""}`.trim();
  for (const [token, pKey] of Object.entries(QIMEN_PALACE_ANCHORS)) {
    if (hint.includes(token)) return pKey;
  }
  if (hint) {
    const evalMatch = palaceEvaluations.find(
      (ev) =>
        (ev.men && hint.includes(ev.men)) ||
        (ev.xing && hint.includes(ev.xing)) ||
        (ev.shen && hint.includes(ev.shen)),
    );
    if (evalMatch) return evalMatch.pKey;
  }
  return null;
}

export interface ExtractedQimenBoardData {
  r: UnknownRecord;
  s: UnknownRecord;
  pan: QimenPanData | undefined;
  jianChu: JianChuRing | undefined;
  zhiFuStarGong: unknown[];
  zhiShiMenGong: unknown[];
  zhiFuPalace: string;
  zhiShiPalace: string;
  tianChangSheng: UnknownRecord;
  diChangSheng: UnknownRecord;
  xunKong: UnknownRecord;
  maXing: UnknownRecord;
  shenMap: UnknownRecord;
  xingMap: UnknownRecord;
  menMap: UnknownRecord;
  tianMap: UnknownRecord;
  diMap: UnknownRecord;
  gzStr: string;
  monthBranch: string;
  dayGan: string;
  timeGan: string;
  juText: string;
  zhiFuText: string;
  zhiShiText: string;
  jiGongLabel: string;
  dateTimeLabel: string;
}

export function extractQimenBoardData(
  chartResult: unknown,
  effectiveParams: UnknownRecord,
): ExtractedQimenBoardData {
  const effectiveOpts = asRecord(effectiveParams.options);
  const r = object(chartResult);
  const s = object(r.selected);
  const pan = asQimenPan(r.pan ?? s.pan);
  const panGz = readPanGanZhi(pan);
  const jianChu = pan?.jianChu;

  const zhiFuZhiShi = object(s["值符值使"]);
  const zhiFuStarGong = asArray(zhiFuZhiShi["值符星宮"] || zhiFuZhiShi["值符星宫"]);
  const zhiShiMenGong = asArray(zhiFuZhiShi["值使門宮"] || zhiFuZhiShi["值使门宫"]);
  const zhiFuPalace = zhiFuStarGong[1] ? String(zhiFuStarGong[1]) : "";
  const zhiShiPalace = zhiShiMenGong[1] ? String(zhiShiMenGong[1]) : "";

  const changSheng = object(s["長生運"] || s["长生运"]);
  const tianChangSheng = object(changSheng["天盤"] || changSheng["天盘"]);
  const diChangSheng = object(changSheng["地盤"] || changSheng["地盘"]);
  const xunKong = object(s["旬空"]);
  const maXing = object(s["馬星"] || s["马星"]);

  const shenMap = object(s["神"]);
  const xingMap = object(s["星"]);
  const menMap = object(s["門"] || s["门"]);
  const tianMap = object(s["天盤"] || s["天盘"]);
  const diMap = object(s["地盤"] || s["地盘"]);

  const gzStr = String(s["干支"] || r.ganzhiStr || "");
  const gzMatches = gzStr.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/g);
  const monthBranch = panGz?.month ? String(panGz.month).slice(1, 2) : gzMatches?.[1]?.slice(1, 2) || "";
  const dayGan = panGz?.day ? String(panGz.day).slice(0, 1) : gzMatches?.[2]?.slice(0, 1) || "";
  const timeGan = panGz?.time ? String(panGz.time).slice(0, 1) : gzMatches?.[3]?.slice(0, 1) || "";

  const juText = String(pan?.juText || s["排局"] || r.ju || "奇门九宫");
  const zhiFuText = String(pan?.zhiFu || zhiFuStarGong[0] || "—");
  const zhiShiText = String(pan?.zhiShi || zhiShiMenGong[0] || "—");
  const jiGongMode = String(effectiveOpts.jiGongMode || pan?.options?.jiGongMode || "kun");
  const jiGongLabel =
    (JIGONG_MODE_OPTIONS as Array<{ value: string | number; label: string }>).find(
      (o) => String(o.value) === jiGongMode,
    )?.label || "寄坤二宫";
  const dateTimeLabel = [
    String(effectiveParams.date || r.dateStr || ""),
    String(effectiveParams.time || r.timeStr || "").slice(0, 5),
  ]
    .filter(Boolean)
    .join(" ");

  return {
    r,
    s,
    pan,
    jianChu,
    zhiFuStarGong,
    zhiShiMenGong,
    zhiFuPalace,
    zhiShiPalace,
    tianChangSheng,
    diChangSheng,
    xunKong,
    maXing,
    shenMap,
    xingMap,
    menMap,
    tianMap,
    diMap,
    gzStr,
    monthBranch,
    dayGan,
    timeGan,
    juText,
    zhiFuText,
    zhiShiText,
    jiGongLabel,
    dateTimeLabel,
  };
}

/** 原典全文快照（严格保持 Rust 16 段原典直出契约） */
export function buildQimenFullSnapshotText(r: UnknownRecord, pan: QimenPanData | undefined): string {
  if (!pan || !Array.isArray(pan.cells) || pan.cells.length !== 9) return "";
  try {
    if (r.nativeOriginalSource === true && r.fullQimenModuleAvailable === true) {
      return r.snapshotEngine === "rust-original-windows-five-families" &&
        typeof r.snapshotText === "string" &&
        r.snapshotText.startsWith("[起盘信息]") &&
        r.snapshotText.includes("\n[孤辰寡宿]\n")
        ? r.snapshotText
        : "";
    }
    let text = buildDunJiaSnapshotText(pan);
    const sections = isRecord(r.snapshotNativeSections) ? r.snapshotNativeSections : undefined;
    if (
      r.nativeOriginalSource === true &&
      r.snapshotSectionsEngine === "rust-windows-five-families-source-exact" &&
      sections &&
      typeof sections.intro === "string" &&
      typeof sections.elements === "string" &&
      typeof sections.ninePalaceTable === "string"
    ) {
      const regions: Array<[string, string, string]> = [
        ["[起盘信息]", "[全局速览]", sections.intro],
        ["[盘面要素]", "[奇门演卦]", sections.elements],
        ["[九宫方盘]", "[旺相休囚死·月令能量]", sections.ninePalaceTable],
      ];
      if (
        regions.every(
          ([start, end, value]) =>
            text.includes(start) && text.includes(end) && value.startsWith(start) && value.endsWith("\n\n"),
        )
      ) {
        for (const [start, end, value] of regions) {
          const from = text.indexOf(start);
          const to = text.indexOf(end, from);
          if (from < 0 || to < 0) return "";
          text = text.slice(0, from) + value + text.slice(to);
        }
      }
    }
    return text;
  } catch {
    return "";
  }
}

export function exportQimenSnapshotFile(fullSnapshot: string, dateText: string, paiPanLabel: string): void {
  if (!fullSnapshot) return;
  const blob = new Blob([fullSnapshot], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `奇门遁甲-${dateText || "排盘"}-${paiPanLabel || "九宫"}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface BuildQimenAiSnapshotArgs {
  r: UnknownRecord;
  s: UnknownRecord;
  pan: QimenPanData | undefined;
  chartParams: UnknownRecord;
  shenMap: UnknownRecord;
  xingMap: UnknownRecord;
  menMap: UnknownRecord;
  tianMap: UnknownRecord;
  diMap: UnknownRecord;
  zhiFuStarGong: unknown[];
  zhiShiMenGong: unknown[];
  xunKong: UnknownRecord;
  maXing: UnknownRecord;
}

export function buildQimenAiSnapshotLines({
  r,
  s,
  pan,
  chartParams,
  shenMap,
  xingMap,
  menMap,
  tianMap,
  diMap,
  zhiFuStarGong,
  zhiShiMenGong,
  xunKong,
  maXing,
}: BuildQimenAiSnapshotArgs): string[] | null {
  const cells = Array.isArray(pan?.cells) && pan.cells.length === 9 ? pan.cells : null;
  const maps: UnknownRecord[] = [shenMap, xingMap, menMap, tianMap, diMap];
  const mapHasData = maps.some((m) => Object.keys(m).length > 0);
  const hasNative = Boolean(
    cells ||
      mapHasData ||
      zhiFuStarGong.length ||
      zhiShiMenGong.length ||
      typeof s["干支"] === "string" ||
      typeof s["排局"] === "string" ||
      typeof s["節氣"] === "string" ||
      typeof s["旬首"] === "string",
  );
  if (!hasNative) return null;

  const pick = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);
  const fromMap = (map: UnknownRecord, key: string) =>
    pick(map[key]) ?? pick(map[NORMALIZE_PALACE[key] ?? key]);
  const cellOf = (key: string) =>
    cells?.find(
      (c) => String(c?.palaceName ?? "") === key || NORMALIZE_PALACE[String(c?.palaceName ?? "")] === key,
    );
  const cellValue = (cell: QimenPanCell | undefined, field: keyof QimenPanCell): string | undefined => {
    const v = cell?.[field];
    if (typeof v === "string" && v) return v;
    if (typeof v === "number") return String(v);
    return undefined;
  };
  const palaceLine = (meta: PalaceMeta) => {
    const cell = cellOf(meta.key);
    const layer = (map: UnknownRecord, field: keyof QimenPanCell) =>
      fromMap(map, meta.key) ?? cellValue(cell, field) ?? "暂无数据";
    const flags = cell
      ? [
          cell.hasJiXing ? "击刑" : null,
          cell.hasRuMu ? "入墓" : null,
          cell.hasMenPo ? "门迫" : null,
          cell.hasKongWang ? "空亡" : null,
          cell.isYiMa ? "驿马" : null,
        ]
          .filter(Boolean)
          .join("、")
      : "";
    return (
      `· ${meta.name}：神 ${layer(shenMap, "god")}；星 ${layer(xingMap, "tianXing")}；门 ${layer(menMap, "door")}；天盘 ${layer(tianMap, "tianGan")}；地盘 ${layer(diMap, "diGan")}` +
      (flags ? `；格局 ${flags}` : "")
    );
  };
  const panGz = readPanGanZhi(pan);
  const ganzhi =
    pick(s["干支"]) ??
    (panGz ? [panGz.year, panGz.month, panGz.day, panGz.time].filter(Boolean).join(" ") : undefined) ??
    "暂无数据";
  const paramOpts = asRecord(chartParams.options);
  return [
    `起局时间：${chartParams.date ? `${String(chartParams.date)} ${String(chartParams.time || "")}`.trim() : "暂无数据"}`,
    `局法：${pick(r.qijuMethod) ?? pick(paramOpts.qijuMethod) ?? "暂无数据"}；局：${pick(s["排局"]) ?? pick(pan?.juText) ?? "暂无数据"}；节气：${pick(s["節氣"]) ?? pick(pan?.jieqiText) ?? "暂无数据"}；旬首：${pick(s["旬首"]) ?? pick(pan?.xunShou) ?? "暂无数据"}`,
    `四柱：${ganzhi}；值符：${zhiFuStarGong.length ? zhiFuStarGong.join("→") : pick(pan?.zhiFu) ?? "暂无数据"}；值使：${zhiShiMenGong.length ? zhiShiMenGong.join("→") : pick(pan?.zhiShi) ?? "暂无数据"}；旬空：${pick(xunKong["时空"] ?? xunKong["時空"]) ?? pick(pan?.kongWang) ?? "暂无数据"}；马星：${pick(maXing["时马"] ?? maXing["時馬"]) ?? pick(pan?.yiMa) ?? "暂无数据"}`,
    "九宫盘面：",
    ...PALACES_LUOSHU.map(palaceLine),
  ];
}
