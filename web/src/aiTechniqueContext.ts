/**
 * aiTechniqueContext.ts
 * 星阙技法载入与命理上下文构建引擎
 */

import { baziGenderLabel, baziRealResult } from "./renderers/bazi/baziOriginalContext";
import { type TechniqueSnapshotRecord } from "./ai/techniqueSnapshots";
import { resolveHouseSystem } from "./renderers/astroClassical/wholeSignRulers.js";
import { resolveTechniqueCapabilities, techniqueTimeLabels } from "./design/techniqueCapabilities";
import { INDIA_HOUSE_SYSTEM_OPTIONS } from "./ai/original/eastern/AstroConst";
import {
  DEFAULT_TECHNIQUE_KEYS,
  ORIGINAL_COVERED_BY_CORE,
  ORIGINAL_SNAPSHOT_TECHNIQUES,
  SUPPORTED_TECHNIQUES,
  type TechniqueDefinition,
} from "./technique-context/catalog";
import {
  appendEasternAndDivinationSections,
  appendVedicAndSnapshotSections,
  appendWesternSections,
  asRecord,
  renderMountedSnapshotsForChart,
  stringValue,
  type TechniqueExtractionState,
} from "./technique-context/extractors";

export {
  DEFAULT_TECHNIQUE_KEYS,
  ORIGINAL_COVERED_BY_CORE,
  ORIGINAL_SNAPSHOT_TECHNIQUES,
  SUPPORTED_TECHNIQUES,
  type TechniqueDefinition,
};

/**
 * 从盘面对象中提取并组装指定技法的上下文数据
 */
export function extractChartTechniqueContext(
  chart: unknown,
  selectedKeys: string[] = DEFAULT_TECHNIQUE_KEYS,
  options: {
    snapshots?: TechniqueSnapshotRecord[];
    includeMountedSnapshots?: boolean;
    requiredSourceSignature?: string;
  } = {},
): {
  title: string;
  summary: string;
  fullText: string;
  techniquesUsed: string[];
  /** 本次选择但尚未成盘（无模块快照）的原版技法中文名；提示词会明确要求不得臆测。 */
  missingTechniques?: string[];
} {
  const chartRecord = asRecord(chart);
  if (!chartRecord) {
    return {
      title: "通用命理学术咨询",
      summary: "未载入特定排盘，将结合通用命理理论进行深度探讨。",
      fullText: "【上下文模式】通用命理学术交流（未绑定具体生辰盘面）。",
      techniquesUsed: [],
      missingTechniques: [],
    };
  }

  const kind = stringValue(chartRecord.kind) || "astrology";
  const name = stringValue(chartRecord.name) || "未命名盘面";
  const params = asRecord(chartRecord.params) ?? {};
  const res = asRecord(chartRecord.result) ?? {};
  const resParams = asRecord(res.params);
  const paramOptions = asRecord(params.options);
  const isIndia = ["india", "vedic", "jyotish"].includes(kind);
  const techniquesUsed: string[] = [];
  const missingTechniques: string[] = [];
  const sections: string[] = [];
  const missing = (label: string) => {
    if (!missingTechniques.includes(label)) missingTechniques.push(label);
  };

  // 原版技法键 → 核心构建器键（astrochart→natal、sixyao→liuyao、indiachart→vedic…），
  // 使选中原版键时同样触发结构化构建器；快照挂载仍按原版键读取。
  const resolvedKeys = new Set<string>(selectedKeys);
  for (const key of selectedKeys) {
    const coreKey = ORIGINAL_COVERED_BY_CORE[key];
    if (coreKey) resolvedKeys.add(coreKey);
  }

  const caps = resolveTechniqueCapabilities({ kind });
  const timeLabels = techniqueTimeLabels(caps.timeKind);
  const houseSystem = caps.usesAstroHouseZodiac ? (resParams?.hsys ?? params.hsys) : undefined;
  const houseLabel = !caps.usesAstroHouseZodiac
    ? undefined
    : isIndia
      ? INDIA_HOUSE_SYSTEM_OPTIONS.find((option) => String(option.value) === String(houseSystem))?.label
      : ["astrology", "hellenastro", "horary", "election", "synastry", "composite", "germany", "fenzhi"].includes(kind)
        ? resolveHouseSystem({ chart: res.chart || res, params: { hsys: houseSystem } }, undefined).label
        : undefined;
  const houseText = !caps.usesAstroHouseZodiac
    ? ""
    : houseLabel === "整宫制"
      ? "整宫制 (Whole Sign)"
      : houseLabel || (houseSystem != null && houseSystem !== "" ? `宫制代号 ${String(houseSystem)}` : "");
  const useChineseGenderLabels = caps.settingsDomains.includes("chinese-calendar");
  const sex = caps.requiresGender
    ? baziGenderLabel(params.gender ?? paramOptions?.gender ?? baziRealResult(res)?.gender)
    : "未知";
  const genderDisplay =
    sex === "未知"
      ? ""
      : useChineseGenderLabels
        ? `· 性别：${sex === "坤造" ? "女命" : "男命"} (${sex})`
        : `· 性别：${sex === "坤造" ? "女" : "男"}`;

  sections.push(
    [
      "【盘面基础档案】",
      `· 命主/盘名：${name}`,
      `· 类别：${kind}`,
      caps.timeKind !== "none" && params.date
        ? `· ${chartRecord.recordType === "case" ? "起盘时间" : timeLabels.aiPromptTimeLabel}：${String(params.date)} ${stringValue(params.time) || "（时间未提供）"}`
        : "",
      caps.requiresLocation && params.zone
        ? `· 时区经纬：${String(params.zone)} (经度 ${String(params.longitude ?? params.lon ?? "--")}, 纬度 ${String(params.latitude ?? params.lat ?? "--")})`
        : "",
      genderDisplay,
      houseText ? `· 分宫制：${houseText}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const state: TechniqueExtractionState = {
    chart: chartRecord,
    kind,
    params,
    res,
    isIndia,
    resolvedKeys,
    selectedKeys,
    options,
    techniquesUsed,
    sections,
    missing,
  };

  appendWesternSections(state);
  appendEasternAndDivinationSections(state);
  appendVedicAndSnapshotSections(state);

  const fullText = sections.join("\n\n");
  const missingNames =
    missingTechniques.length > 12
      ? `${missingTechniques.slice(0, 12).join("、")} 等 ${missingTechniques.length} 门`
      : missingTechniques.join("、");
  const missingNote = missingTechniques.length
    ? `其中 ${missingTechniques.length} 门尚未成盘（${missingNames}），请勿臆测其结果。`
    : "";
  const summary = `已载入【${name}】的 ${techniquesUsed.length} 项核心技法（${techniquesUsed.join("、")}）。${missingNote}`;

  // 汇总各技法面板在取得真实原生结果后注册的快照（原版 build*SnapshotText 同口径）
  const snapshotText = renderMountedSnapshotsForChart(chartRecord, selectedKeys, options, techniquesUsed);
  const contextText = snapshotText ? `${fullText}\n\n${snapshotText}` : fullText;

  return {
    title: name,
    summary,
    fullText: contextText,
    techniquesUsed,
    missingTechniques,
  };
}

export { buildExpertSystemPrompt } from "./ai/expertSystemPrompt";
