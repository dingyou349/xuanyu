import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Chart } from "../../types";
import {
  DI_ZI,
  SI_HUA_MAP,
  SI_HUA_NAMES,

  getPalaceCenterPct,
  type ZiWeiHouseData,
  type ZiWeiStar,
} from "../../renderers/ziwei/ziweiConstants";
import { ZiWeiGridMatrix } from "../../renderers/ziwei/ZiWeiGridMatrix";
import { ZiWeiSideDock } from "../../renderers/ziwei/ZiWeiSideDock";
import {
  ZiWeiSettingsSidebar,
  type ZiWeiDisplayOptions,
  type ZiWeiSchoolOptions,
} from "../../renderers/ziwei/ZiWeiSettingsSidebar";
import { XQDrawer } from "../xq-ui";
import { TechniqueQuickFunctions } from "./TechniqueQuickFunctions";
import { AstroNotePanel } from "./AstroNotePanel";
import { parseYearFromDateStr } from "../../ai/original/eastern/dateStrSafe";
import { ResponsiveWorkbench } from "../workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import "../../renderers/ziwei/ziwei-mobile-workbench.css";
import {
  ZiWeiLuckPanel,
} from "../../renderers/ziwei/ZiWeiLuckPanel";
import {
  ZiWeiPatternPanel,
} from "../../renderers/ziwei/ZiWeiPatternPanel";
import {
  ZiWeiRulePanel,
} from "../../renderers/ziwei/ZiWeiRulePanel";
import {
  emptyLuckSel,
  luckDeepestMingIndex,
  luckLabelLayers,
  getLayerSihua,
  buildDaxianItems,
  buildLiunianItems,
  luckSelectDaxian,
  luckSelectLiunian,
  type LuckSelection,
} from "../../renderers/ziwei/ziweiLuck";
import { detectPatterns } from "../../renderers/ziwei/ziweiPatterns";
import starLightQuanshu from "../../platform/ziwei/tables/ziweistarlight_quanshu.json";
import starLightQuanshuFull from "../../platform/ziwei/tables/ziweistarlight_quanshu_full.json";
import starLightBase from "../../platform/ziwei/tables/ziweistarlight.json";
import {
  loadBrightnessCustomFromStorage,
  loadSihuaCustomFromStorage,
  saveBrightnessCustomToStorage,
  saveSihuaCustomToStorage,
  siHuaTableFor,
  type ChartStarRef,
  type SiHuaTable,
  type StarLightTable,
} from "../../renderers/ziwei/ziweiDisplayOverrides";

const STAR_LIGHT_SOURCES: Record<string, StarLightTable> = {
  quanshu: starLightQuanshu as unknown as StarLightTable,
  quanshu_full: starLightQuanshuFull as unknown as StarLightTable,
};
/** 默认「经典通用」内置表：自定义亮度表未覆盖的星/支回退到它（同口径）。 */
const STAR_LIGHT_BASE = starLightBase as unknown as StarLightTable;
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { buildZiWeiFieldAlignedGuarded } from "../../ai/original/eastern/ziweiFieldAligned";
import { buildZiWeiVerbatimGuarded } from "../../ai/original/eastern/ziweiVerbatimIndex";
import { calculateZiweiFull } from "../../platform/ziwei/ziweiCalculation";
import {
  DEFAULT_ZIWEI_ENGINE_OPTIONS,
  hasZiWeiLongitude,
  readZiWeiEngineOptions,
  ziweiNeedsLocalEngine,
  type ZiWeiEngineOptions,
} from "../../platform/ziwei/ziweiOptions";
import {
  readZiWeiExtraOptions,
  ziweiExtraNeedsLocalEngine,
  type ZiWeiExtraOptionError,
} from "../../platform/ziwei/ziweiExtraOptions";
import { calculateZiweiViaVerbatimEngine } from "../../platform/ziwei/verbatimEngine";
import { ZWEngineOptions } from "../../platform/zeri/ziweiOptions.js";
import { buildZiWeiOverlayState } from "../../renderers/ziwei/ziweiOverlayState";

const DEFAULT_SCHOOL_OPTIONS: ZiWeiSchoolOptions = {
  // 计算口径默认值来自平台单一真值（未拨动开关时与旧盘字节一致）。
  ...DEFAULT_ZIWEI_ENGINE_OPTIONS,
  sihuaSchool: "beipai",
  brightnessSource: "zi_jian",
};


/**
 * 从存档/后端盘 params 恢复传本选项（非法值不静默吞掉：回显默认并给出提示）。
 * 缺经度时真太阳时不可用，回显「直接时间」并说明。
 */
function restoreZiWeiSchoolOptions(params: any): {
  options: ZiWeiSchoolOptions;
  notice: string | null;
} {
  try {
    const engine = readZiWeiEngineOptions(params);
    // 扩展键（流派叠层/安星级）随盘存回显：与 6 键同口径，非法值走 catch 回退默认。
    const extras = readZiWeiExtraOptions(params);
    const relatives = Array.isArray((params as any)?.taiSuiRelatives)
      ? { taiSuiRelatives: (params as any).taiSuiRelatives }
      : {};
    const hasLon = hasZiWeiLongitude(params);
    if (engine.timeAlg === 0 && !hasLon) {
      return {
        options: { ...DEFAULT_SCHOOL_OPTIONS, ...engine, ...extras, ...relatives, timeAlg: 1 },
        notice: "存档选择了真太阳时，但缺出生地经度，已回退直接时间。",
      };
    }
    return { options: { ...DEFAULT_SCHOOL_OPTIONS, ...engine, ...extras, ...relatives }, notice: null };
  } catch (error) {
    return {
      options: { ...DEFAULT_SCHOOL_OPTIONS },
      notice: `存档传本参数非法，已回退默认口径：${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

export interface ZiWeiStudioProps {
  chart: Chart;
  result?: any;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  /** Election charts own their time/place and use the same calculation as search. */
  zeriMode?: boolean;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  onNow?: () => void;
  onSchoolOptionsChange?: (patch: Partial<ZiWeiSchoolOptions>) => void;
}

export const ZiWeiStudio: React.FC<ZiWeiStudioProps> = ({
  chart,
  result,
  onRecalculate,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
  zeriMode = false,
  sidebarExtra,
  onChooseLocation,
  onNow,
  onSchoolOptionsChange,
}) => {
  const [internalShowDrawer, setInternalShowDrawer] = useState<boolean>(false);
  const showMobileDrawer = propShowDrawer ?? internalShowDrawer;
  const setShowMobileDrawer = propSetShowDrawer ?? setInternalShowDrawer;
  const phone = useCompactViewport("(max-width: 767px)");
  const [zoomed, setZoomed] = useState(false);

  // 核心数据解析
  const r: any = result || chart?.result || {};
  const backendHouseCount = Array.isArray(r?.chart?.houses)
    ? r.chart.houses.length
    : Array.isArray(r?.houses)
      ? r.houses.length
      : 0;

  // 传本选项状态（计算类选项偏离默认口径时，用本地 TS 引擎重排并接管盘面）。
  const [initialSchool] = useState(() => restoreZiWeiSchoolOptions(chart?.params));
  const [schoolOptions, setSchoolOptions] = useState<ZiWeiSchoolOptions>(initialSchool.options);
  const [schoolOptionsNotice] = useState<string | null>(initialSchool.notice);
  // 只有后端盘已有真实宫位，或用户主动拨动过选项，才允许本地引擎接管；
  // 避免把「后端空结果」擅自补成一张计算盘（不越权伪造数据）。
  const [schoolOptionsTouched, setSchoolOptionsTouched] = useState(false);
  useEffect(() => {
    if (zeriMode) setSchoolOptions(restoreZiWeiSchoolOptions(chart?.params).options);
  }, [zeriMode, chart?.params?.options]);

  const {
    timeAlg: optTimeAlg,
    lateZi: optLateZi,
    leapMonth: optLeapMonth,
    yearBoundary: optYearBoundary,
    tianmaBasis: optTianmaBasis,
    chartType: optChartType,
  } = schoolOptions;

  const engineOptions = useMemo<ZiWeiEngineOptions>(() => {
    try {
      return readZiWeiEngineOptions({ options: schoolOptions });
    } catch {
      // UI 下拉只产合法值；真出现非法值则回退默认口径（不伪造引擎结果）。
      return { ...DEFAULT_ZIWEI_ENGINE_OPTIONS };
    }
    // 只依赖计算口径与盘式，显示层四化/亮度切换不触发重排。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optTimeAlg, optLateZi, optLeapMonth, optYearBoundary, optTianmaBasis, optChartType]);

  /**
   * 扩展键（原版 `ZWEngineOptions` 的 28 键）——「流派预设」十档里有七档靠它们生效：
   * 安星级（大限跨度/星集/天伤天使）进逐字引擎，显示层（借宫/太岁入卦/中限/活盘/气数位）在渲染期消费。
   * fail-closed：非法值不静默回退，直接进 `localEngine.error`（宁可报错也不出假盘）。
   */
  const extraRead = useMemo(() => {
    try {
      return {
        extras: readZiWeiExtraOptions({ options: schoolOptions }),
        error: null as string | null,
      };
    } catch (error) {
      return {
        extras: {} as Record<string, unknown>,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [schoolOptions]);

  const localEngine = useMemo(() => {
    // Election mode receives the fully calculated chart from its owning workspace.
    if (zeriMode) return { result: null as any, error: null as string | null };
    // 扩展键（大限跨度/星集/天伤天使）只有原版逐字引擎认识；任一偏离默认就走逐字引擎。
    const { extras, error: extraError } = extraRead;
    if (extraError) {
      // 选项非法：不静默按默认口径出盘（那就是伪造），直接报错。
      return { result: null as any, error: extraError };
    }
    const needsVerbatim = ziweiExtraNeedsLocalEngine(extras);
    if (!needsVerbatim && !ziweiNeedsLocalEngine(engineOptions)) {
      return { result: null as any, error: null as string | null };
    }
    if (backendHouseCount === 0 && !schoolOptionsTouched) {
      // 后端空结果且用户尚未拨动选项：不擅自补盘，保持空态/原样。
      return { result: null as any, error: null as string | null };
    }
    try {
      const params = { ...(chart?.params || {}), options: schoolOptions };
      return {
        result: needsVerbatim
          ? calculateZiweiViaVerbatimEngine(params)
          : calculateZiweiFull({ ...(chart?.params || {}), options: engineOptions }),
        error: null as string | null,
      };
    } catch (error) {
      return {
        result: null as any,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [engineOptions, chart?.params, backendHouseCount, schoolOptionsTouched, schoolOptions, extraRead, zeriMode]);

  const localEngineActive = Boolean(localEngine.result);
  // 本地引擎重排成功时接管盘面；失败则回退后端盘并明确提示（绝不显示半成品）。
  const effectiveResult: any = localEngine.result || r;
  const ziweiChart =
    effectiveResult?.chart ||
    effectiveResult?.ziwei ||
    (chart?.result as any)?.chart ||
    (chart?.result as any)?.ziwei ||
    {};

  // 当日盘 / 次日盘双盘切换 (晚子时)
  // 只有真实存在 dualAlt（本地 TS 引擎 lateZi='dual' 且两盘确有差异）时才渲染切换条，
  // 无数据时不展示"可点击但无效果"的假双盘开关。
  const [dualView, setDualView] = useState<"day" | "next">("day");
  // 本地引擎接管时只用本地 dualAlt；否则才回退后端盘自带的 dualAlt。
  const dualAlt = localEngineActive
    ? ziweiChart?.dualAlt || null
    : ziweiChart?.dualAlt || r?.dualAlt || null;
  const activeChart = useMemo(() => {
    const base = dualView === "next" && dualAlt ? dualAlt : ziweiChart;
    if (!base || typeof base !== "object" || base.fourPillars) return base;
    const nl = base.nongli;
    if (!nl || typeof nl !== "object") return base;
    const fourPillars = {
      year: nl.yearJieqi || nl.year || "",
      month: nl.monthGanZi || "",
      day: nl.dayGanZi || "",
      time: nl.time || "",
    };
    if (!fourPillars.year && !fourPillars.month && !fourPillars.day && !fourPillars.time) return base;
    return { ...base, fourPillars };
  }, [dualView, dualAlt, ziweiChart]);

  // 归一化 houses 列表
  const rawHouses = activeChart?.houses || r?.houses || [];
  const normalizedHouses = useMemo<ZiWeiHouseData[]>(() => {
    const list = Array.isArray(rawHouses) ? rawHouses : [];
    return list.map((raw: any) => ({
      name: raw.name,
      ganzi: raw.ganzi,
      phase: raw.phase,
      isLife: Boolean(raw.isLife ?? raw.is_life),
      isBody: Boolean(raw.isBody ?? raw.is_body),
      direction: raw.direction,
      smallDirection: raw.smallDirection ?? raw.small_direction ?? [],
      starsMain: raw.starsMain ?? raw.stars_main ?? [],
      starsAssist: raw.starsAssist ?? raw.stars_assist ?? [],
      starsEvil: raw.starsEvil ?? raw.stars_evil ?? [],
      starsSmall: raw.starsSmall ?? raw.stars_small ?? [],
      starsOthersGood: raw.starsOthersGood ?? raw.stars_others_good ?? [],
      starsOthersBad: raw.starsOthersBad ?? raw.stars_others_bad ?? [],
    }));
  }, [rawHouses]);

  // ── AI 挂载快照（键 `ziwei`）──
  // ① 优先**逐字版**（task-23：`ai/original/eastern/ziweiSnapshot.ts`，依赖闭包已逐字
  //    搬运到 ziweiVerbatim/**）→ meta.verbatim = true；
  // ② 逐字版因缺字段/异常拿不到文本时，回退**字段对齐版**（task-16）→ meta.verbatim = false。
  // 两条路径都只搬真实字段；无 houses 时不写（saveTechniqueSnapshot 对空串不覆盖旧快照）。
  useEffect(() => {
    // 真实性闸门：没有任何宫位结果时不写快照（宁可空，不写占位）。
    if (normalizedHouses.length === 0) return;
    try {
      const verbatimParams = {
        date: chart?.params?.date,
        time: chart?.params?.time,
        zone: chart?.params?.zone,
        lon: (chart?.params as any)?.lon ?? (chart?.params as any)?.longitude,
        lat: (chart?.params as any)?.lat ?? (chart?.params as any)?.latitude,
        gender: chart?.params?.gender,
        // 本地引擎接管时按真实生效口径写入；否则保留后端盘入参（不虚标已生效）。
        timeAlg: localEngineActive
          ? engineOptions.timeAlg
          : ((chart?.params as any)?.timeAlg ?? 1),
        lateZi: engineOptions.lateZi,
        leapMonth: engineOptions.leapMonth,
        yearBoundary: engineOptions.yearBoundary,
        tianmaBasis: engineOptions.tianmaBasis,
        chartType: engineOptions.chartType,
        localEngine: localEngineActive,
      };
      const verbatimInput = {
        chart: activeChart && typeof activeChart === "object"
          ? { ...activeChart, houses: rawHouses }
          : null,
        houses: rawHouses,
        patterns: effectiveResult?.patterns ?? activeChart?.patterns,
      };
      const verbatimText = buildZiWeiVerbatimGuarded(verbatimParams, verbatimInput);
      if (verbatimText) {
        saveTechniqueSnapshot("ziwei", verbatimText, {
          tab: "ziwei",
          builder: "ziweiVerbatim",
          verbatim: true,
          source: "ai/original/eastern/ziweiSnapshot",
        });
        return;
      }
      const fallbackText = buildZiWeiFieldAlignedGuarded({
        ...verbatimInput,
        lifePalace: effectiveResult?.lifePalace,
        bodyPalace: effectiveResult?.bodyPalace,
        dayMaster: effectiveResult?.dayMaster,
        lifeLord: effectiveResult?.lifeLord,
        bodyLord: effectiveResult?.bodyLord,
      });
      if (!fallbackText) return;
      saveTechniqueSnapshot("ziwei", fallbackText, {
        tab: "ziwei",
        builder: "ziweiFieldAligned",
        verbatim: false,
        fallbackReason: "verbatim-unavailable",
        source: "ai/original/eastern/ziweiFieldAligned",
      });
    } catch {
      /* 快照失败不影响盘面；绝不写入占位内容 */
    }
  }, [
    activeChart, rawHouses, effectiveResult, engineOptions, localEngineActive, chart?.params,
  ]);

  // 地支索引 Map (0..11 对应 子..亥)
  const houseByZi = useMemo(() => {    const map = new Map<number, ZiWeiHouseData>();
    for (let i = 0; i < normalizedHouses.length; i++) {
      const h = normalizedHouses[i];
      const ziChar = h.ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      if (zIdx >= 0) {
        map.set(zIdx, h);
      } else {
        map.set(i % 12, h);
      }
    }
    return map;
  }, [normalizedHouses]);

  // 选中的地支宫位 (0..11)
  const [selectedZi, setSelectedZi] = useState<number>(() => {
    const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
    if (lifeIdx >= 0) {
      const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      return zIdx >= 0 ? zIdx : 0;
    }
    return 0;
  });

  // 命盘更新时自动同步命宫
  useEffect(() => {
    if (normalizedHouses.length > 0) {
      const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
      if (lifeIdx >= 0) {
        const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
        const zIdx = DI_ZI.indexOf(ziChar);
        if (zIdx >= 0) {
          setSelectedZi(zIdx);
        }
      }
    }
  }, [normalizedHouses]);

  // 选中的十年大限索引
  const [selectedLimitIdx, setSelectedLimitIdx] = useState<number | null>(null);

  // 选中的行运层级（大限、流年、小限、流月、流日、流时）
  const [luckSel, setLuckSel] = useState<LuckSelection>(() => emptyLuckSel());
  const [notesOpen, setNotesOpen] = useState(false);
  const [luckNotice, setLuckNotice] = useState("");

  const alignLuckToToday = () => {
    const year = new Date().getFullYear();
    const birth = activeChart?.birth || chart?.params?.date;
    const birthYear = parseYearFromDateStr(String(birth || ""));
    const age = year - birthYear + 1;
    const luckChart = { ...activeChart, birth, houses: normalizedHouses };
    const daxian = buildDaxianItems(luckChart).find(item => item.start! <= age && age <= item.end!);
    if (!Number.isFinite(birthYear) || !daxian) { setLuckNotice("今天不在任何大限范围内"); return; }
    let next = luckSelectDaxian(luckChart, daxian, luckSel);
    const liunian = buildLiunianItems(luckChart, daxian).find(item => item.year === year);
    if (liunian) next = luckSelectLiunian(luckChart, liunian, next);
    setLuckNotice(""); setLuckSel(next); setRightTab("luck"); setQuickDetailsOpen(true);
  };

  // 右侧页签切换：命盘 / 运限 / 格局 / 资料参考
  const [rightTab, setRightTab] = useState<"info" | "luck" | "patterns" | "rules">("info");
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);

  // 盘面显示与开关配置（每一项都在渲染层真实消费，见 ZiWeiGridMatrix / ZiWeiCenterPalace）
  const [displayOptions, setDisplayOptions] = useState<ZiWeiDisplayOptions>({
    showTips: true,
    showOthers: true,
    showSmall: !zeriMode,
    showStarLight: true,
    showLaiyin: true,
    showBodyPalace: true,
    showSfszLine: true,
    zihuaAlways: !zeriMode,
    sixEvilBlack: false,
    showMingSihua: !zeriMode,
    showDaySihua: false,
    showYearAges: !zeriMode,
    showXiaoxianAges: !zeriMode,
    centerContent: zeriMode ? "clean" : "bazi",
  });

  // 显示层自定义表（仅渲染层；从localStorage 键读取，坏数据回退内置表并提示）。
  // 键：ziweiSihuaCustom / ziweiBrightnessCustom；绝不写入 chart.result，也不触发重排盘。
  const [sihuaCustomState, setSihuaCustomState] = useState(() => loadSihuaCustomFromStorage());
  const [brightnessCustomState, setBrightnessCustomState] = useState(() =>
    loadBrightnessCustomFromStorage(),
  );

  const updateDisplayOptions = (patch: Partial<ZiWeiDisplayOptions>) => {
    setDisplayOptions((prev) => ({ ...prev, ...patch }));
  };

  // 传本选项只改 React state：
  // - 计算类偏离默认口径 → `localEngine` memo 用本地 TS 引擎重排并接管盘面；
  // - 显示类（四化流派/亮度/盘式）→ 只改徽标/亮度/三方四正显示；
  // 二者都不调用 onRecalculate，避免"假重算"链路。
  const updateSchoolOptions = (patch: Partial<ZiWeiSchoolOptions>) => {
    setSchoolOptions((prev) => ({ ...prev, ...patch }));
    onSchoolOptionsChange?.(patch);
    // 用户主动拨动选项后，即使后端盘为空也允许本地引擎按所选口径实算。
    setSchoolOptionsTouched(true);
  };

  // 自定义表保存：先更新内存态（盘面即时生效），再写localStorage 键。
  const handleSaveCustomSihua = (table: SiHuaTable): boolean => {
    const persisted = saveSihuaCustomToStorage(table);
    setSihuaCustomState({ table, invalid: false, repaired: false, present: true });
    return persisted;
  };
  const handleSaveCustomBrightness = (table: StarLightTable): boolean => {
    const persisted = saveBrightnessCustomToStorage(table);
    setBrightnessCustomState({ table, invalid: false, repaired: false, present: true });
    return persisted;
  };

  // 本地坏数据提示（坏表已回退内置表；用户重新编辑保存后自动消失）。
  const customSihuaNotice = sihuaCustomState.invalid
    ? "本地自定义四化表数据损坏，已回退通用飞星派表；请重新打开「自定义」编辑并保存。"
    : sihuaCustomState.repaired
      ? "本地自定义四化表不完整，缺失或非法的天干已按通用表补全。"
      : null;
  const customBrightnessNotice = brightnessCustomState.invalid
    ? "本地自定义亮度表数据损坏，已回退内置庙旺表；请重新打开「自定义」编辑并保存。"
    : brightnessCustomState.repaired
      ? "本地自定义亮度表含非法格，已丢弃非法格并使用其余有效项。"
      : null;

  // 庙旺亮度源：只覆盖显示层。
  // - 内置源：表内未载的星/支沿用本盘原值；
  // - 自定义源：命中自定义表用其值，未覆盖回落「经典通用」内置表（同口径），再缺则沿用本盘原值。
  const isCustomBrightness = schoolOptions.brightnessSource === "custom";
  const brightnessTable = isCustomBrightness
    ? null
    : STAR_LIGHT_SOURCES[schoolOptions.brightnessSource] || null;
  const resolveStarLight = useCallback(
    (starName: string, branch: string, current?: string) => {
      if (isCustomBrightness) {
        const customValue = brightnessCustomState.table?.[starName]?.[branch];
        if (customValue != null) return customValue;
        return STAR_LIGHT_BASE?.[starName]?.[branch] ?? current;
      }
      return brightnessTable?.[starName]?.[branch] ?? current;
    },
    [isCustomBrightness, brightnessTable, brightnessCustomState.table],
  );

  // 自定义亮度编辑器覆盖提示：本盘出现的星曜/地支（去重）。
  const chartStarsForCustom = useMemo<ChartStarRef[]>(() => {
    const refs: ChartStarRef[] = [];
    const seen = new Set<string>();
    for (const house of normalizedHouses) {
      const branch = (house.ganzi || "").slice(-1);
      if (!DI_ZI.includes(branch)) continue;
      const groups = [
        house.starsMain,
        house.starsAssist,
        house.starsEvil,
        house.starsSmall,
        house.starsOthersGood,
        house.starsOthersBad,
      ];
      for (const group of groups) {
        if (!Array.isArray(group)) continue;
        for (const star of group) {
          const name = typeof star?.name === "string" ? star.name : "";
          if (!name) continue;
          const key = `${name}@${branch}`;
          if (seen.has(key)) continue;
          seen.add(key);
          refs.push({ name, branch, starlight: star?.starlight });
        }
      }
    }
    return refs;
  }, [normalizedHouses]);

  // 显示层亮度覆盖副本：只供盘面与右栏文字使用，不写回 chart.result，也不参与格局/排盘判定。
  const displayHouses = useMemo<ZiWeiHouseData[]>(() => {
    if (!isCustomBrightness && !brightnessTable) return normalizedHouses;
    const decorateStar = (star: ZiWeiStar, branch: string): ZiWeiStar => {
      const next = resolveStarLight(star.name, branch, star.starlight);
      return next === star.starlight ? star : { ...star, starlight: next };
    };
    return normalizedHouses.map((house) => {
      const branch = (house.ganzi || "").slice(-1);
      if (!DI_ZI.includes(branch)) return house;
      const decorateList = (list?: ZiWeiStar[]) =>
        list?.map((star) => decorateStar(star, branch));
      return {
        ...house,
        starsMain: decorateList(house.starsMain),
        starsAssist: decorateList(house.starsAssist),
        starsEvil: decorateList(house.starsEvil),
        starsSmall: decorateList(house.starsSmall),
        starsOthersGood: decorateList(house.starsOthersGood),
        starsOthersBad: decorateList(house.starsOthersBad),
      };
    });
  }, [normalizedHouses, isCustomBrightness, brightnessTable, resolveStarLight]);

  const displayHouseByZi = useMemo(() => {
    const map = new Map<number, ZiWeiHouseData>();
    for (let i = 0; i < displayHouses.length; i++) {
      const house = displayHouses[i];
      const ziChar = house.ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      map.set(zIdx >= 0 ? zIdx : i % 12, house);
    }
    return map;
  }, [displayHouses]);

  // 生年天干
  const birthYearGan = useMemo(() => {
    if (activeChart?.yearGan) return activeChart.yearGan;
    if (typeof activeChart?.nongli === "object" && activeChart.nongli?.yearGanZi) {
      return activeChart.nongli.yearGanZi.charAt(0);
    }
    if (typeof activeChart?.nongli === "string" && activeChart.nongli.length > 0) {
      return activeChart.nongli.charAt(0);
    }
    if (typeof activeChart?.fourPillars === "string" && activeChart.fourPillars.length > 0) {
      return activeChart.fourPillars.charAt(0);
    }
    if (typeof activeChart?.fourPillars === "object" && activeChart.fourPillars?.year) {
      return String(activeChart.fourPillars.year).charAt(0);
    }
    return "甲";
  }, [activeChart]);

  // 十干四化表（随流派切换；custom 用本机自定义表，坏数据/未保存时回退通用表）
  const activeSiHuaMap: SiHuaTable = useMemo(() => {
    if (schoolOptions.sihuaSchool === "custom") {
      return sihuaCustomState.table || SI_HUA_MAP;
    }
    return siHuaTableFor(schoolOptions.sihuaSchool);
  }, [schoolOptions.sihuaSchool, sihuaCustomState.table]);

  // 生年四化
  const birthSiHua = useMemo(() => {
    return activeSiHuaMap[birthYearGan] || activeSiHuaMap["甲"] || SI_HUA_MAP["甲"];
  }, [activeSiHuaMap, birthYearGan]);

  // 计算星曜四化标记（生年四化 + 宫干自化）
  const getStarHuaBadges = (starName: string, houseGanzi: string) => {
    const badges: { type: string; isSelf?: boolean }[] = [];
    const sidx = birthSiHua.indexOf(starName);
    if (sidx >= 0) {
      badges.push({ type: SI_HUA_NAMES[sidx], isSelf: false });
    }
    const houseGan = houseGanzi?.charAt(0);
    if (houseGan && activeSiHuaMap[houseGan]) {
      const selfHuaStars = activeSiHuaMap[houseGan];
      const hidx = selfHuaStars.indexOf(starName);
      if (hidx >= 0) {
        badges.push({ type: SI_HUA_NAMES[hidx], isSelf: true });
      }
    }
    return badges;
  };

  // 三方四正
  const sangheDuiGong = useMemo(() => {
    const dui = (selectedZi + 6) % 12;
    const san1 = (selectedZi + 4) % 12;
    const san2 = (selectedZi + 8) % 12;
    return { dui, san1, san2 };
  }, [selectedZi]);

  const centerPos = getPalaceCenterPct(selectedZi);
  const duiPos = getPalaceCenterPct(sangheDuiGong.dui);
  const san1Pos = getPalaceCenterPct(sangheDuiGong.san1);
  const san2Pos = getPalaceCenterPct(sangheDuiGong.san2);

  const currentHouse = houseByZi.get(selectedZi);
  // 显示层当前宫位（亮度已按当前亮度源覆盖；不写回原始 chart）。
  const displayCurrentHouse = displayHouseByZi.get(selectedZi) ?? currentHouse;

  // ── 流派叠层（显示层后处理）────────────────────────────────────────────
  // 活盘太极点：与参考端 `ZWChart.js:83` 同款——点同一宫再点一次即取消。
  const [taijiIdx, setTaijiIdx] = useState<number | null>(null);
  // 紫云关系人列表（随盘存，不入预设比较——参考端 `ziweiPresets.js:6` 同口径）。
  const taiSuiRelatives = useMemo(() => {
    const raw = (schoolOptions as Record<string, unknown>).taiSuiRelatives;
    return Array.isArray(raw) ? (raw as { branch?: string; role?: string; sex?: string }[]) : [];
  }, [schoolOptions]);

  const overlayState = useMemo(() => {
    // 借宫庙旺按 `ZWEngineOptions.brightnessSource` 查表（逐字 helper 读单例，参考端亦然）；
    // 后端盘路径下该单例没被写过，此处按当前亮度源同步一次（幂等）。
    if (typeof schoolOptions.brightnessSource === "string") {
      (ZWEngineOptions as Record<string, unknown>).brightnessSource = schoolOptions.brightnessSource;
    }
    (ZWEngineOptions as Record<string, unknown>).taiSuiRelatives = taiSuiRelatives;
    return buildZiWeiOverlayState({
      chart: { ...activeChart, houses: displayHouses },
      extras: extraRead.extras,
      taijiIdx,
      taiSuiRelatives,
    });
  }, [activeChart, displayHouses, extraRead.extras, taijiIdx, taiSuiRelatives, schoolOptions.brightnessSource]);

  /** 活盘开启时点宫 = 设/取消太极点（参考端同款），否则只做选中。 */
  const handleSelectZi = (ziIdx: number) => {
    if (extraRead.extras.huoPan === true) {
      setTaijiIdx((prev) => (prev === ziIdx ? null : ziIdx));
    }
    setSelectedZi(ziIdx);
  };

  // 行运大限列表
  const limitsList = useMemo(() => {
    return normalizedHouses
      .map((h, idx) => {
        const ziChar = h.ganzi?.slice(-1);
        const zIdx = DI_ZI.indexOf(ziChar);
        return {
          originalIndex: idx,
          ziIndex: zIdx >= 0 ? zIdx : idx,
          name: h.name,
          ganzi: h.ganzi,
          direction: h.direction,
        };
      })
      .filter((item) => Array.isArray(item.direction))
      .sort((a, b) => (a.direction?.[0] || 0) - (b.direction?.[0] || 0));
  }, [normalizedHouses]);

  // 日干四化（按四柱日干实时推算；数据来自真实四柱，不编造）
  const dayStem = useMemo(() => {
    const fp = activeChart?.fourPillars;
    const raw =
      typeof fp === "string"
        ? fp.trim().split(/\s+/)[2]
        : fp && typeof fp === "object"
        ? fp.day
        : "";
    return raw ? String(raw).charAt(0) : "";
  }, [activeChart]);
  const daySiHua = useMemo(
    () => (dayStem && activeSiHuaMap[dayStem] ? activeSiHuaMap[dayStem] : null),
    [activeSiHuaMap, dayStem]
  );
  const getDayHuaBadge = (starName: string): string | null => {
    if (!daySiHua) return null;
    const idx = daySiHua.indexOf(starName);
    return idx >= 0 ? SI_HUA_NAMES[idx] : null;
  };

  // 格局识别结果：优先 51 条真实格局表（ziweiPatterns.detectPatterns 真命中），
  // 引擎内嵌的简化格局（activeChart.patterns）只在真实表零命中时作为补充，
  // 并强制标注来源，绝不遮蔽典籍格局表。
  const tablePatterns = useMemo(() => {
    if (normalizedHouses.length < 12) return [];
    return detectPatterns({
      ...activeChart,
      houses: normalizedHouses,
    });
  }, [activeChart, normalizedHouses]);

  const detectedPatternsList = useMemo(() => {
    if (tablePatterns.length > 0) {
      return tablePatterns;
    }
    const inline = Array.isArray(activeChart?.patterns) ? activeChart.patterns : [];
    return inline
      .filter((p: any) => p && p.name)
      .map((p: any) => ({
        ...p,
        source_ref:
          p.source_ref || "补充格局",
      }));
  }, [tablePatterns, activeChart]);

  // 运限联动派生：
  // 1. 深度命宫索引 (高亮金框)
  const luckMingIdx = useMemo(() => luckDeepestMingIndex(luckSel), [luckSel]);

  // 2. 动态角色标签 (如: 运命、年命、运财)
  const activeLuckLabels = useMemo(() => luckLabelLayers(luckSel), [luckSel]);

  // 3. 当前深度层级四化飞星
  const deepestActiveLayer = luckSel.liushi || luckSel.liuri || luckSel.liuyue || luckSel.liunian || luckSel.daxian || null;
  const activeLuckSihua = useMemo(() => {
    if (!deepestActiveLayer || !deepestActiveLayer.gan) return [];
    return getLayerSihua({ ...activeChart, houses: normalizedHouses }, deepestActiveLayer.gan);
  }, [deepestActiveLayer, activeChart, normalizedHouses]);

  // 案主元数据摘要信息
  const genderLabel = useMemo(() => {
    const rawG = String(activeChart?.gender || chart?.params?.gender || "").toLowerCase();
    const isFemale = rawG === "female" || rawG === "女" || rawG === "坤造" || rawG === "0";
    const rawPol = String(activeChart?.yearPolar || "").toLowerCase();
    const isYang = rawPol === "positive" || rawPol === "阳" || rawPol.includes("阳");
    return isFemale
      ? `坤造 · ${isYang ? "阳" : "阴"}女`
      : `乾造 · ${isYang ? "阳" : "阴"}男`;
  }, [activeChart?.gender, activeChart?.yearPolar, chart?.params?.gender]);

  const lunarStr = useMemo(() => {
    if (typeof activeChart?.nongli === "object" && activeChart.nongli) {
      const nl = activeChart.nongli;
      const yearText = nl.yearGanZi || nl.year || "";
      const timeText = String(nl.time || "");
      // 原版农历行为「… 辰时」（地支时辰），四柱另行为干支。
      const hourText = timeText.length >= 2 ? `${timeText.slice(-1)}时` : timeText;
      return `${yearText}年 ${nl.month || ""} ${nl.day || ""} ${hourText}`.replace(/\s+/g, " ").trim();
    }
    if (typeof activeChart?.nongli === "string") return activeChart.nongli;
    return "";
  }, [activeChart?.nongli]);

  // 计算基准如实回显：只有本地传本引擎真正消费 timeAlg 后才可能显示「真太阳时」。
  const timeBasisText = useMemo(() => {
    if (!localEngineActive) {
      return activeChart?.timeAlg === 0 ? "真太阳时" : "直接时间";
    }
    if (engineOptions.timeAlg !== 0) return "直接时间（钟表）";
    return activeChart?.timeAlgApplied ? "真太阳时（经度+均时差）" : "直接时间（缺经度未校正）";
  }, [localEngineActive, engineOptions.timeAlg, activeChart?.timeAlg, activeChart?.timeAlgApplied]);

  // AI 快照：仅当十二宫真实结果存在时注册（紫微快照同口径）；字段缺失写「未取数」。
  useEffect(() => {
    if (normalizedHouses.length === 0) return;
    const fp = activeChart?.fourPillars;
    const fourPillarsText =
      typeof fp === "string" && fp
        ? fp
        : fp && typeof fp === "object"
          ? [fp.year, fp.month, fp.day, fp.time].filter(Boolean).join(" ")
          : "";
    const lines = [
      `盘名：${chart?.name || "紫微命盘"}；生辰：${lunarStr || fourPillarsText || "未取数"}；${genderLabel}`,
      `五行局：${activeChart?.wuxingJuText || "未取数"}；命主：${activeChart?.lifeMaster || "未取数"}；身主：${activeChart?.bodyMaster || "未取数"}；四柱：${fourPillarsText || "未取数"}`,
      `生年四化（${birthYearGan}）：禄${birthSiHua[0]} 权${birthSiHua[1]} 科${birthSiHua[2]} 忌${birthSiHua[3]}`,
      ...normalizedHouses.map((house) => {
        const mains = (house.starsMain || [])
          .map((star: any) => `${star?.name || star}${star?.starlight ? `(${star.starlight})` : ""}`)
          .join("、") || "无主星";
        const limit = Array.isArray(house.direction) && house.direction.length >= 2
          ? `${house.direction[0]}-${house.direction[1]}岁`
          : "未取数";
        return `· ${house.name || "未名宫"}${house.isLife ? "【命宫】" : ""}${house.isBody ? "【身宫】" : ""} [${house.ganzi || "干支未取数"}] 主星：${mains}；大限：${limit}`;
      }),
      `格局：${
        detectedPatternsList.length
          ? detectedPatternsList.map((p: any) => p?.name).filter(Boolean).join("、")
          : "未检出"
      }`,
    ];
    return registerAiSnapshot("ziwei.chart", () => ({
      id: "ziwei.chart",
      title: "紫微斗数十二宫",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [normalizedHouses, activeChart, birthYearGan, birthSiHua, detectedPatternsList, chart?.name, lunarStr, genderLabel]);

  return (
    <div
      className="pc-ziwei-container horosa-ziwei-page horosa-astro-redesign"
      data-ziwei-engine={localEngineActive ? "local-ts" : "backend"}
    >
      <TechniqueQuickFunctions kind="ziwei" label="紫微" actions={[
        { label: "运限对齐今天", onClick: alignLuckToToday, disabled: normalizedHouses.length === 0 },
        { label: "清除运限", disabled: !Object.values(luckSel).some(Boolean) && selectedLimitIdx === null,
          onClick: () => { setLuckSel(emptyLuckSel()); setSelectedLimitIdx(null); setLuckNotice(""); } },
        { label: "笔记", onClick: () => setNotesOpen(true), dialog: true, expanded: notesOpen },
      ]} />
      {luckNotice && <p role="status">{luckNotice}</p>}
      {/* 顶部横条：**只留动作**。
          原先这里还挂了一排元数据（性别 / 盘名 / 五行局 / 命主·身主 / 农历 / 计算基准），
          与右栏「基本信息」卡完全重复（用户指出）——已移除；唯一未被右栏覆盖的
          「命宫 / 身宫」已移入右栏基本信息卡（连同 data-testid 一起搬，测试照旧命中）。
          `当日盘 / 次日盘`（晚子时双盘）与「参数设置」不是重复项，保留在此。
          桌面端「参数设置」是 `display:none`（桌面用左栏内联设置），故无子时双盘时
          整条只剩一个空框 —— 由 ziwei.css 的 `@media (min-width: 1081px)` 规则整条收起。 */}
      <div className="horosa-ziwei-summary">
        <div className="horosa-ziwei-summary-inner">
          {/* 右侧动作按钮区 (子时双盘切换与设置抽屉) */}
          <div className="horosa-ziwei-summary-actions">
            {dualAlt && (
              <RadioGroup<"day" | "next"> className="horosa-ziwei-dual-toggle-bar flex" aria-label="晚子时双盘"
                value={dualView} onValueChange={value => { setDualView(value); setLuckSel(emptyLuckSel()); }}>
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="day"
                  className={`horosa-dual-toggle-btn ${dualView === "day" ? "is-active" : ""}`}
                  onClick={() => { if (dualView === "day") setLuckSel(emptyLuckSel()); }}
                >
                  当日盘
                </RadioGroupItem>
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="next"
                  className={`horosa-dual-toggle-btn ${dualView === "next" ? "is-active" : ""}`}
                  onClick={() => { if (dualView === "next") setLuckSel(emptyLuckSel()); }}
                >
                  次日盘
                </RadioGroupItem>
              </RadioGroup>
            )}
            <ShadcnButton unstyled
              type="button"
              className="horosa-ziwei-settings-trigger-btn"
              onClick={() => setShowMobileDrawer(true)}
            >
              参数设置
            </ShadcnButton>
          </div>
        </div>
      </div>

      {/* PC 星阙端 1:1 专业三栏紫微工作台网格 */}
      <ResponsiveWorkbench desktopColumns="standard" title="紫微" className="pc-ziwei-workspace-grid horosa-ziwei-redesign-grid"
        detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
        overlayClassName="ziwei-mobile-overlay"
        settings={<aside data-workbench-settings="" className="pc-ziwei-settings-stage horosa-ziwei-input-panel">
          <ZiWeiSettingsSidebar
            chartParams={chart?.params}
            chartName={chart?.name}
            displayOptions={displayOptions}
            onUpdateDisplayOptions={updateDisplayOptions}
            schoolOptions={schoolOptions}
            onUpdateSchoolOptions={updateSchoolOptions}
            onRecalculate={onRecalculate}
            zeriMode={zeriMode}
            sidebarExtra={sidebarExtra}
            onChooseLocation={onChooseLocation}
            onNow={onNow}
            localEngineActive={localEngineActive}
            localEngineError={localEngine.error}
            schoolOptionsNotice={schoolOptionsNotice}
            customSihuaTable={sihuaCustomState.table}
            customSihuaNotice={customSihuaNotice}
            onSaveCustomSihua={handleSaveCustomSihua}
            customBrightnessTable={brightnessCustomState.table}
            customBrightnessNotice={customBrightnessNotice}
            chartStars={chartStarsForCustom}
            onSaveCustomBrightness={handleSaveCustomBrightness}
          />
        </aside>}
        stage={<main
          className="pc-ziwei-center-stage horosa-ziwei-chart-panel"
          tabIndex={phone ? undefined : 0}
          aria-label="紫微盘面"
        >
          {phone && <div className="ziwei-mobile-chart-actions">
            <ShadcnButton unstyled type="button" onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton>
          </div>}
          <div className={`horosa-ziwei-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`} data-capture-chart-only>
            <ZiWeiGridMatrix
              chartData={{
                ...activeChart,
                houses: displayHouses,
              }}
              houseByZi={displayHouseByZi}
              selectedZi={selectedZi}
              onSelectZi={handleSelectZi}
              selectedLimitIdx={selectedLimitIdx}
              sangheDuiGong={sangheDuiGong}
              centerPos={centerPos}
              duiPos={duiPos}
              san1Pos={san1Pos}
              san2Pos={san2Pos}
              birthYearGan={birthYearGan}
              getStarHuaBadges={getStarHuaBadges}
              currentHouse={displayCurrentHouse}
              luckMingIndex={luckMingIdx}
              luckLabelLayers={activeLuckLabels}
              activeLuckSihua={activeLuckSihua}
              showTips={displayOptions.showTips !== false}
              showOthers={displayOptions.showOthers}
              showSmall={displayOptions.showSmall}
              showStarLight={displayOptions.showStarLight}
              showLaiyin={displayOptions.showLaiyin}
              showBodyPalace={displayOptions.showBodyPalace}
              showSfszLine={displayOptions.showSfszLine}
              sihuaMap={activeSiHuaMap}
              sixEvilBlack={displayOptions.sixEvilBlack}
              showMingSihua={displayOptions.showMingSihua}
              showDaySihua={displayOptions.showDaySihua}
              zihuaAlways={displayOptions.zihuaAlways}
              showYearAges={displayOptions.showYearAges}
              showXiaoxianAges={displayOptions.showXiaoxianAges}
              chartType={engineOptions.chartType}
              centerContent={displayOptions.centerContent}
              getDayHuaBadge={getDayHuaBadge}
              resolveStarLight={resolveStarLight}
              overlayMarksByZi={overlayState.marksByZi}
              borrowedByZi={overlayState.borrowedByZi}
              houseNameByZi={overlayState.houseNameByZi}
            />
          </div>
        </main>}
        details={<aside
          className="pc-ziwei-info-stage horosa-ziwei-info-panel"
        >
          <Tabs unstyled className="horosa-ziwei-tabs-container" value={rightTab}
            onValueChange={(value) => { if (typeof value === "string") setRightTab(value as typeof rightTab); }}>
            {/* 顶端四大页签切换按钮 */}
            <TabsList unstyled activateOnFocus className="horosa-ziwei-nav-tabs" aria-label="紫微判读分类">
              {[
                ["info", "命盘"],
                ["luck", "运限"],
                ["patterns", "格局"],
                ["rules", "资料参考"],
              ].map(([key, label]) => (
                <TabsTrigger unstyled
                  key={key}
                  value={key}
                  className={`ziwei-nav-tab-btn ${rightTab === key ? "is-active" : ""}`}
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* 页签内容 */}
            {(["info", "luck", "patterns", "rules"] as const).map((key) => (
            <TabsContent unstyled key={key} value={key} keepMounted className="horosa-ziwei-tab-content">
              {rightTab === key && <>
              {/* Tab 1: 命盘 (基本信息/四柱 + 十二宫详表与三方四正对宫透镜) */}
              {rightTab === "info" && (
                <ZiWeiSideDock
                  name={chart?.name}
                  chartData={{
                    ...activeChart,
                    houses: displayHouses,
                  }}
                  currentHouse={displayCurrentHouse}
                  houseByZi={displayHouseByZi}
                  limitsList={limitsList}
                  selectedLimitIdx={selectedLimitIdx}
                  onSelectLimit={(limitIdx, ziIdx) => {
                    setSelectedLimitIdx(limitIdx);
                    setSelectedZi(ziIdx);
                  }}
                  onResetLimit={() => setSelectedLimitIdx(null)}
                  sangheDuiGong={sangheDuiGong}
                  onSelectZi={setSelectedZi}
                  getStarHuaBadges={getStarHuaBadges}
                />
              )}

              {/* Tab 2: 运限 (大限 / 流年 / 流月 / 流日 / 流时) */}
              {rightTab === "luck" && (
                <ZiWeiLuckPanel
                  chart={{
                    ...activeChart,
                    houses: displayHouses,
                  }}
                  value={luckSel}
                  onChange={setLuckSel}
                  onHighlightHouse={(hIdx) => setSelectedZi(hIdx)}
                  highlightedHouse={selectedZi}
                  overlayExtras={extraRead.extras}
                />
              )}

              {/* Tab 3: 格局 (50+ 经典紫微格局自动识别) */}
              {rightTab === "patterns" && (
                <ZiWeiPatternPanel
                  patterns={detectedPatternsList}
                  chart={{
                    ...activeChart,
                    houses: displayHouses,
                  }}
                />
              )}

              {/* Tab 4: 资料参考 (经典赋文与诸星问答论速查) */}
              {rightTab === "rules" && <ZiWeiRulePanel />}
              </>}
            </TabsContent>
            ))}
          </Tabs>
        </aside>} />

      {/* 移动端设置抽屉 */}
      <XQDrawer open={notesOpen} onClose={() => setNotesOpen(false)} title="命盘批注" aria-label="命盘批注">
        <AstroNotePanel chart={chart} mode="memo" />
      </XQDrawer>
      <XQDrawer
        open={showMobileDrawer}
        onClose={() => setShowMobileDrawer(false)}
        title={<h3>紫微参数设置</h3>}
        aria-label="紫微参数设置抽屉"
        className="xy-workbench-side"
      >
        <ZiWeiSettingsSidebar
          chartParams={chart?.params}
          chartName={chart?.name}
          displayOptions={displayOptions}
          onUpdateDisplayOptions={updateDisplayOptions}
          schoolOptions={schoolOptions}
          onUpdateSchoolOptions={updateSchoolOptions}
          onRecalculate={onRecalculate}
          zeriMode={zeriMode}
          sidebarExtra={sidebarExtra}
          onChooseLocation={onChooseLocation}
          onNow={onNow}
          localEngineActive={localEngineActive}
          localEngineError={localEngine.error}
          schoolOptionsNotice={schoolOptionsNotice}
          customSihuaTable={sihuaCustomState.table}
          customSihuaNotice={customSihuaNotice}
          onSaveCustomSihua={handleSaveCustomSihua}
          customBrightnessTable={brightnessCustomState.table}
          customBrightnessNotice={customBrightnessNotice}
          chartStars={chartStarsForCustom}
          onSaveCustomBrightness={handleSaveCustomBrightness}
          isDrawerMode={true}
          onCloseDrawer={() => setShowMobileDrawer(false)}
        />
      </XQDrawer>
    </div>
  );
};
