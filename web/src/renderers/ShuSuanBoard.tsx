import { readShuSuanPageSettings, writeShuSuanPageSettings, shusuanOptionDefaults } from "./shusuan/shusuanPageSettings";
import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  SCHOOL_NAV,
  TECHNIQUE_CONFIG,
  asRecord,
  type ShuSuanSchool,
  type ShuSuanInfoTab,
  type ShuSuanBoardProps,
} from "./shusuan/shusuanConstants";
import { HeluoNativePeriodPanel } from "./shusuan/HeluoNativePeriodPanel";
import { readHeluoAdvancedOptions, readHeluoSettings, type HeluoAdvancedOptions, type HeluoSettings } from "./shusuan/HeluoOptions";
import { DadingZhengchuanWorkbench, dadingSettingsError } from "./shusuan/DadingZhengchuanWorkbench";
import { readDadingSettings } from "./shusuan/DadingOptions";
import { dadingDeathMonth } from "../platform/shusuan/zhengchuanDading.js";
import { LiuqinZhengchuanWorkbench } from "./shusuan/LiuqinZhengchuanWorkbench";
import { XinyiZhengchuanWorkbench } from "./shusuan/XinyiZhengchuanWorkbench";
import { readXinyiSettings } from "./shusuan/XinyiOptions";
import { ShaoziWorkbench } from "./shusuan/ShaoziWorkbench";
import { TiebanWorkbench } from "./shusuan/TiebanWorkbench";
import { readTiebanMainSettings, readTiebanFrameworkSettings, tiebanMainOptions, tiebanKeIndex } from "./shusuan/TiebanOptions";
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from "../platform/shusuan/tiebanFramework.js";
import { TiebanFrameworkPanel } from "./shusuan/TiebanFrameworkPanel";
import { TiebanZhengchuanWorkbench } from "./shusuan/TiebanZhengchuanWorkbench";
import { ShaoziZhengchuanWorkbench } from "./shusuan/ShaoziZhengchuanWorkbench";
import { FendjingWorkbench } from "./shusuan/FendjingWorkbench";
import { NanjiWorkbench } from "./shusuan/NanjiWorkbench";
import { nanjiSettingsError, readNanjiSettings, nanjiBirthAnchors } from "./shusuan/NanjiOptions";
import { ChunziWorkbench } from "./shusuan/ChunziWorkbench";
import { chunziBirthAnchors, chunziSettingsError, readChunziSettings } from "./shusuan/ChunziOptions";
import { BeijiWorkbench } from "./shusuan/BeijiWorkbench";
import { readBeijiSettings } from "./shusuan/BeijiOptions";
import { ShuSuanOptionsPanel } from "./shusuan/ShuSuanOptionsPanel";
import type { DivinationMoment } from "./horary/DivinationTimeField";
import { CanpingWorkbench } from "./shusuan/CanpingWorkbench";
import { readShuSuanSchoolModels, useShuSuanSchoolModelsVersion } from "./shusuan/snapshotModels";
import { ShuSuanTechniqueRail } from "./shusuan/ShuSuanTechniqueRail";
import { invalidateTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import { validHeluoHuangdiOffset } from "../ai/heluoMountNative";
import { ShuSuanBottomQuickDock } from "./shusuan/ShuSuanBottomQuickDock";
import { shusuanReferenceTabs } from "./shusuan/shusuanReferenceTabs";
import { ResultShell } from "./result-shell/ResultShell";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useTechniqueRail } from "../components/workbench/TechniqueRail";
import { Tabs, TabsContent } from "../components/ui/tabs";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { ShuSuanInspectorTarget } from "./shusuan/ShuSuanInspector";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import {
  deriveShuSuanLocalCalendar,
  isCompletePillarSet,
  isShuSuanGanzhi,
  type ShuSuanFourPillars,
} from "./shusuan/shusuanLocalCalendar";
import {
  canpingModelFromNative,
  saveShusuanBSnapshot,
  zhengchuanModelFromSchools,
  zhengchuanSnapshotFromSchools,
} from "../ai/original/shusuan/adapters-b";

export type { ShuSuanSchool, ShuSuanInfoTab, ShuSuanBoardProps };

/**
 * 数术族「汇总模型」只读出口（task-25，原版 ZhengChuanMain.getModel 的对应物）。
 *
 * 只做汇总，不改各校面板算法：把各校已算出的真实模型按原版键收拢，
 * 交 ai/original/shusuan/adapters-b 判定是否足以产出原版快照。
 * 返回 null 表示「真实模型不齐」→ 调用方不写键（不补造）。
 */
export function buildShuSuanSnapshotModels(input: {
  canping?: Record<string, any> | null;
  schools?: Record<string, Record<string, any>> | null;
}): {
  canping: Record<string, any> | null;
  zhengchuan: Record<string, any> | null;
} {
  return {
    canping: canpingModelFromNative(input.canping || null),
    zhengchuan: zhengchuanModelFromSchools(input.schools || null),
  };
}

/** 未移植派别的**逐派**真实原因（原版依赖与缺口），避免一句泛泛「尚未取得」掩盖差异。 */
const SCHOOL_UNAVAILABLE_REASON: Record<string, { need: string; note: string }> = {
  fendjing: { need: "鬼谷分定经原生结果", note: "已接入本地 Rust 端口；若此提示出现，说明当前盘结果没有 fendjing 段，请重新起盘。" },
  beiji: { need: "北极神数原生结果", note: "已接入本地 Rust 端口；若此提示出现，说明当前盘结果没有 beiji 段，请重新起盘。" },
  nanji: { need: "南极神数原生结果", note: "已接入本地 Rust 端口；若此提示出现，说明当前盘结果没有 nanji 段，请重新起盘。" },
  chunzi: { need: "蠢子数原生结果", note: "已接入本地 Rust 端口；若此提示出现，说明当前盘结果没有 chunzi 段，请重新起盘。" },
  zhengchuan: { need: "可用的神数正传流派", note: "请选择已提供的流派。" },
  zhengguan: { need: "条文库与起数服务", note: "本端尚未接入该派。" },
  canping: { need: "原生参评盘（邵子参评数 RPC）", note: "未取到原生参评结果时只显示明确状态，不出示例命盘。" },
  heluo: { need: "原生河洛盘（heluo RPC）", note: "未取到原生河洛结果时只显示明确状态，不出示例命盘。" },
  shaozi: { need: "原生邵子神数 RPC", note: "未取到原生结果时只显示明确状态，不出示例条文。" },
  tieban: { need: "原生铁板结果", note: "框架层已本地实算；条文号需后端。" },
};

/** 从原生结果的各种四柱字段形状里取一个合法干支；非法/缺失返回空串。 */
function coerceNativeGanzhi(value: unknown): string {
  if (isShuSuanGanzhi(value)) return value;
  if (typeof value === "string" && isShuSuanGanzhi(value.trim())) return value.trim();
  const rec = asRecord(value);
  for (const key of ["ganzhi", "ganZhi", "gz", "yearGz", "monthGz", "dayGz", "hourGz", "value"]) {
    const candidate = typeof rec[key] === "string" ? rec[key].trim() : "";
    if (isShuSuanGanzhi(candidate)) return candidate;
  }
  return "";
}

function coerceShuSuanGender(value: unknown): "male" | "female" {
  if (value === 0 || value === false) return "female";
  const text = String(value ?? "").trim().toLowerCase();
  return text.includes("女") || text === "female" || text === "f" || text === "0" ? "female" : "male";
}

export function ShuSuanBoard({ chart, resultViewIdentity, onRecalculate, onSelectSchool, onWorkspaceOptionsChange, calculating = false }: ShuSuanBoardProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const rail = useTechniqueRail(SCHOOL_NAV.length);
  const [inspectorTarget] = useState<HTMLElement | null>(() =>
    typeof document === "undefined" ? null : document.createElement("div"));
  const r = asRecord(chart.result);
  const params = asRecord(chart.params);

  // 1. 初始化当前数算技法
  const defaultSchool = useMemo<ShuSuanSchool>(() => {
    const k = chart.kind.toLowerCase();
    if (k === "shusuan") return "shaozi";
    if (k === "zhengguan") return "zhengchuan";
    const match = SCHOOL_NAV.find((s) => s.kindKey === k || s.id === k);
    return match ? match.id : "shaozi";
  }, [chart.kind]);

  const [activeSchool, setActiveSchool] = useState<ShuSuanSchool>(defaultSchool);
  const [activeTab, setActiveTab] = useState<ShuSuanInfoTab>("overview");
  const [refreshSchool, setRefreshSchool] = useState<ShuSuanSchool | null>(null);

  // 当外部传入的技法改变时（例如在顶栏导航面板处切换数算技法），联动切换当前门派并重置子标签
  useEffect(() => {
    setActiveSchool(defaultSchool);
    setActiveTab(defaultSchool === "zhengchuan" ? "benming" : "overview");
  }, [defaultSchool]);

  // 2. 时间与空间坐标状态（只取传入参数或结果；缺失留空 → 所有依赖历法的输出显式「未取数」）
  const [dateStr, setDateStr] = useState<string>(() => {
    return String(params.date || r.dateStr || "");
  });
  const [timeStr, setTimeStr] = useState<string>(() => {
    return String(params.time || r.timeStr || "");
  });
  const [zone, setZone] = useState<string>(() => String(params.zone || "+08:00"));
  const [gender, setGender] = useState<"male" | "female">(() => coerceShuSuanGender(params.gender ?? r.gender));

  // 换盘同步：即使新盘缺日期/时刻也清空旧值，避免上一盘的时间残留参与本地历法推导。
  useEffect(() => {
    setDateStr(String(params.date || r.dateStr || ""));
    setTimeStr(String(params.time || r.timeStr || ""));
    setZone(String(params.zone || "+08:00"));
    setGender(coerceShuSuanGender(params.gender ?? r.gender));
  }, [params.date, params.time, params.zone, params.gender, r.dateStr, r.timeStr, r.gender]);

  const handleSelectSchool = useCallback(
    (sch: ShuSuanSchool) => {
      setActiveSchool(sch);
      setActiveTab("overview");
      if (onSelectSchool) {
        onSelectSchool(sch);
      }
    },
    [onSelectSchool],
  );

  // 3. 技法专属配置状态
  const sourceOptions = asRecord(params.options);
  const pagePreferences=readShuSuanPageSettings();
  const preferredOptions=(kind: string) => ({...shusuanOptionDefaults(kind,pagePreferences),...sourceOptions});
  const restoredTieban=readTiebanFrameworkSettings(preferredOptions("tieban"));
  const sourceFendjing = asRecord(r.fendjing);
  const [beijiSettings, setBeijiSettings] = useState(() => readBeijiSettings(sourceOptions));
  const beijiSourceKey = JSON.stringify(Object.entries(sourceOptions).filter(([key]) => key.startsWith("beiji"))
    .sort(([a], [b]) => a.localeCompare(b)));
  useEffect(() => {
    if (chart.kind === "beiji") setBeijiSettings(readBeijiSettings(sourceOptions));
  }, [chart.kind, beijiSourceKey]);
  const referenceTabs = shusuanReferenceTabs(activeSchool, chart)?.tabs;
  useEffect(() => {
    if (referenceTabs && !referenceTabs.some(tab => tab.key === activeTab)) setActiveTab("overview");
  }, [activeTab, referenceTabs]);
  const [nanjiSettings, setNanjiSettings] = useState(() => readNanjiSettings(sourceOptions, String(params.date || r.dateStr || ""), String(params.time || r.timeStr || "")));
  const [nanjiError, setNanjiError] = useState("");
  const nanjiSourceKey = JSON.stringify(Object.entries(sourceOptions).filter(([key]) => key.startsWith("nanji"))
    .sort(([a], [b]) => a.localeCompare(b)));
  useEffect(() => {
    if (chart.kind !== "nanji") return;
    setNanjiSettings(readNanjiSettings(sourceOptions, String(params.date || r.dateStr || ""), String(params.time || r.timeStr || "")));
    setNanjiError("");
    // nanjiSourceKey is a stable value signature; ordinary renders must not reset the draft.
  }, [chart.kind, nanjiSourceKey, params.date, params.time, r.dateStr, r.timeStr]);
  const sourceChunzi = asRecord(r.chunzi);
  const [chunziSettings, setChunziSettings] = useState(() => readChunziSettings(preferredOptions("chunzi"), sourceChunzi, dateStr));
  const [chunziError, setChunziError] = useState("");
  const chunziSourceKey = JSON.stringify(Object.entries(sourceOptions).filter(([key]) => key.startsWith("chunzi"))
    .sort(([a], [b]) => a.localeCompare(b)));
  useEffect(() => {
    if (chart.kind !== "chunzi") return;
    setChunziSettings(readChunziSettings(preferredOptions("chunzi"), sourceChunzi, String(params.date || r.dateStr || "")));
    setChunziError("");
  }, [chart.kind, chunziSourceKey, params.date, r.dateStr, sourceChunzi.autoKe, sourceChunzi.lunarMonth, sourceChunzi.lunarDay]);
  const [ke, setKe] = useState<string>(() => chart.kind === "tieban" ? restoredTieban.ke : String(sourceOptions.ke ?? r.ke ?? "初刻"));
  const [useKey, setUseKey] = useState<boolean>(() => Boolean(sourceOptions.useKey ?? pagePreferences.useKey ?? r.useKey ?? true));
  const [pillarOverride, setPillarOverride] = useState<boolean>(() => ["yearGz","monthGz","dayGz","hourGz"].some(key => !!sourceOptions[key]));
  // 四柱覆写默认留空：不预置任何示例四柱；仅在用户选择「手动覆写」并填入合法干支时生效。
  const [overridePillars, setOverridePillars] = useState<{
    year: string;
    month: string;
    day: string;
    hour: string;
  }>({
    year: String(sourceOptions.yearGz || ""),
    month: String(sourceOptions.monthGz || ""),
    day: String(sourceOptions.dayGz || ""),
    hour: String(sourceOptions.hourGz || ""),
  });

  // 铁板选项
  const [tiebanMethod, setTiebanMethod] = useState<string>(() => preferredOptions("tieban").method === "suanpan" ? "算盘打数" : "扣入法");
  const [tiebanMainSettings, setTiebanMainSettings] = useState(() => readTiebanMainSettings(preferredOptions("tieban")));
  const [tiebanError, setTiebanError] = useState("");
  // 同一铁板工作台的重算回包可能对应较早的输入，载入另一盘时再恢复主盘草稿。
  const mainSourceKey = chart.kind === "tieban" && resultViewIdentity !== undefined
    ? resultViewIdentity
    : JSON.stringify([chart.id, chart.kind, chart.name, params.date, params.time, params.zone, params.gender, sourceOptions]);
  useEffect(() => {
    if (!["shaozi","shusuan","tieban"].includes(chart.kind)) return;
    setTiebanMainSettings(readTiebanMainSettings(preferredOptions("tieban")));
    if (chart.kind === "tieban") {setTiebanSchool(restoredTieban.school);setTiebanKeSystem(restoredTieban.keSystem);setTiebanTwinFen(restoredTieban.twinFen);setTiebanGuofang(restoredTieban.adopted);setKe(restoredTieban.ke);}
    setTiebanError("");
    setTiebanMethod(preferredOptions("tieban").method === "suanpan" ? "算盘打数" : "扣入法");
    setPillarOverride(["yearGz","monthGz","dayGz","hourGz"].some(key=>!!sourceOptions[key]));
    setOverridePillars({year:String(sourceOptions.yearGz || ""),month:String(sourceOptions.monthGz || ""),day:String(sourceOptions.dayGz || ""),hour:String(sourceOptions.hourGz || "")});
  }, [mainSourceKey]);
  const [tiebanSchool, setTiebanSchool] = useState<string>(restoredTieban.school);
  const [tiebanKeSystem, setTiebanKeSystem] = useState<string>(restoredTieban.keSystem);
  const [tiebanTwinFen, setTiebanTwinFen] = useState<string>(restoredTieban.twinFen);
  const [tiebanGuofang, setTiebanGuofang] = useState<boolean>(restoredTieban.adopted);

  // 鬼谷分定经选项
  const [fendjingManual, setFendjingManual] = useState<boolean>(() => Boolean(sourceFendjing.stemOverride ?? sourceOptions.stemOverride ?? false));
  const [fendjingYearStem, setFendjingYearStem] = useState<string>(() => String(sourceOptions.yearStem ?? (sourceFendjing.stemOverride ? sourceFendjing.yearStem : "甲") ?? "甲"));
  const [fendjingHourStem, setFendjingHourStem] = useState<string>(() => String(sourceOptions.hourStem ?? (sourceFendjing.stemOverride ? sourceFendjing.hourStem : "甲") ?? "甲"));

  // 恢复盘及成功重算时以该盘真实口径同步控件；普通草稿编辑不会触发此 effect。
  useEffect(() => {
    if (chart.kind === "shaozi") {
      setKe(String(sourceOptions.ke ?? r.ke ?? "初刻"));
      setUseKey(Boolean(r.useKey ?? sourceOptions.useKey ?? true));
    } else if (chart.kind === "fendjing") {
      setFendjingManual(Boolean(sourceFendjing.stemOverride ?? sourceOptions.stemOverride ?? false));
      setFendjingYearStem(String(sourceOptions.yearStem ?? (sourceFendjing.stemOverride ? sourceFendjing.yearStem : "甲") ?? "甲"));
      setFendjingHourStem(String(sourceOptions.hourStem ?? (sourceFendjing.stemOverride ? sourceFendjing.hourStem : "甲") ?? "甲"));
    }
  }, [chart.kind, r.ke, r.useKey, sourceOptions.ke, sourceOptions.useKey,
      sourceOptions.stemOverride, sourceOptions.yearStem, sourceOptions.hourStem,
      sourceFendjing.stemOverride, sourceFendjing.yearStem, sourceFendjing.hourStem]);

  // 邵子参评数选项
  const [canpingMethod, setCanpingMethod] = useState<string>(() => String(sourceOptions.canpingMethod ?? r.method ?? pagePreferences.canpingMethod ?? "ming"));
  const [canpingDayun, setCanpingDayun] = useState<string>(() => String(sourceOptions.dayunRule ?? r.dayunRule ?? pagePreferences.canpingDayun ?? "mingGongQiyun"));

  // 河洛理数选项
  const initialHeluoOptions = { ...shusuanOptionDefaults("heluo",pagePreferences), ...sourceOptions, ...params };
  const [heluoZiShu, setHeluoZiShuState] = useState<string>(() => initialHeluoOptions.ziShuMode === 'single' ? 'single' : 'pair');
  const [heluoSettings, setHeluoSettingsState] = useState<HeluoSettings>(() => readHeluoSettings(initialHeluoOptions));
  const [heluoAdvanced, setHeluoAdvanced] = useState<HeluoAdvancedOptions>(() => readHeluoAdvancedOptions(params));
  const heluoSourceKey = JSON.stringify([chart.kind, chart.id, chart.calculationId, params.date, params.time, params.zone, params.latitude, params.longitude,
    params.gender, Object.entries(initialHeluoOptions).filter(([key]) => ['ziShuMode', 'jiGongMode', 'quHuaGong', 'pureGanKunVariant',
      'liuNianStep2', 'liunianStep2', 'liuYueMode', 'zhiZunEnabled', 'showDays', 'huangdiOffset'].includes(key) || key.startsWith('heluo'))
      .sort(([a], [b]) => a.localeCompare(b))]);
  useEffect(() => {
    if (chart.kind !== 'heluo') return;
    setHeluoZiShuState(initialHeluoOptions.ziShuMode === 'single' ? 'single' : 'pair');
    setHeluoSettingsState(readHeluoSettings(initialHeluoOptions));
    setHeluoAdvanced(readHeluoAdvancedOptions(params));
  }, [heluoSourceKey]);
  const heluoInputOptions = (advanced: HeluoAdvancedOptions) => advanced.heluoAdvanced ? advanced : {
    heluoTimeAlg: Number(advanced.heluoTimeAlg),
    heluoAfter23NewDay: Number(advanced.heluoAfter23NewDay),
    heluoLateZiHourUseNextDay: Number(advanced.heluoLateZiHourUseNextDay),
  };
  const publishHeluoOptions = (ziShuMode: string, settings: HeluoSettings, advanced = heluoAdvanced) => {
    const sourceDate = String(params.date || r.dateStr || '');
    const sourceTime = String(params.time || r.timeStr || '');
    const seconds = (value: string) => /^\d{2}:\d{2}$/.test(value) ? `${value}:00` : value;
    // A draft with a different birth time belongs to the next calculation,
    // never to the original chart that the AI currently has selected.
    if (chart.kind !== 'heluo' || dateStr !== sourceDate || seconds(timeStr) !== seconds(sourceTime)
        || gender !== coerceShuSuanGender(params.gender ?? r.gender)) return;
    onWorkspaceOptionsChange?.({ ...settings, ziShuMode, ...heluoInputOptions(advanced) });
  };
  const setHeluoZiShu = (value: string) => { writeShuSuanPageSettings({heluoZiShu:value}); setHeluoZiShuState(value); publishHeluoOptions(value, heluoSettings); };
  const setHeluoSettings: React.Dispatch<React.SetStateAction<HeluoSettings>> = (action) => {
    const next = typeof action === 'function' ? action(heluoSettings) : action;
    setHeluoSettingsState(next);
    writeShuSuanPageSettings({heluoQuHuaGong:next.quHuaGong,heluoJiGong:next.jiGongMode,heluoZhiZun:next.zhiZunEnabled,
      heluoPureGanKun:next.pureGanKunVariant,heluoLiunianStep2:next.liuNianStep2,heluoLiuYueMode:next.liuYueMode,
      heluoHuangdiOffset:next.huangdiOffset,heluoShowLiuRi:next.showDays});
    publishHeluoOptions(heluoZiShu, next);
  };

  // 神数正传选项
  const requestedZhengchuanSchool=String(sourceOptions.zhengchuanSchool ?? pagePreferences.zhengchuanSchool ?? "tieban");
  const restoredZhengchuanSchool=["tieban","shaozi","dading","liuqin","xinyi"].includes(requestedZhengchuanSchool) ? requestedZhengchuanSchool : "tieban";
  const [zhengchuanSchool, setZhengchuanSchool] = useState<string>(() => restoredZhengchuanSchool);
  const [zhengchuanAskGz, setZhengchuanAskGz] = useState(() => String(sourceOptions.zhengchuanAskGz || ""));
  const [zhengchuanFatherAge, setZhengchuanFatherAge] = useState(() => String(sourceOptions.zhengchuanFatherAge ?? "27"));
  const [zhengchuanMotherAge, setZhengchuanMotherAge] = useState(() => String(sourceOptions.zhengchuanMotherAge ?? "26"));
  const [zhengchuanYuan, setZhengchuanYuan] = useState(() => String(sourceOptions.zhengchuanYuan || "zhong"));
  const [liuqinHour, setLiuqinHour] = useState(() => String(sourceOptions.zhengchuanLiuqinHour || ""));
  const [liuqinEnv, setLiuqinEnv] = useState(() => String(sourceOptions.zhengchuanLiuqinEnv || ""));
  const [xinyiSettings, setXinyiSettings] = useState(() => readXinyiSettings(sourceOptions));
  const [dadingSettings, setDadingSettings] = useState(() => readDadingSettings(sourceOptions));
  const zhengchuanSourceKey = JSON.stringify([chart.id,chart.kind,params.date,params.time,params.gender,Object.entries(sourceOptions).filter(([key]) => key.startsWith("zhengchuan"))
    .sort(([a], [b]) => a.localeCompare(b))]);
  useEffect(() => {
    if (chart.kind !== "zhengchuan") return;
    setZhengchuanSchool(restoredZhengchuanSchool);
    setZhengchuanAskGz(String(sourceOptions.zhengchuanAskGz || ""));
    setZhengchuanFatherAge(String(sourceOptions.zhengchuanFatherAge ?? "27"));
    setZhengchuanMotherAge(String(sourceOptions.zhengchuanMotherAge ?? "26"));
    setZhengchuanYuan(String(sourceOptions.zhengchuanYuan || "zhong"));
    setLiuqinHour(String(sourceOptions.zhengchuanLiuqinHour || ""));
    setLiuqinEnv(String(sourceOptions.zhengchuanLiuqinEnv || ""));
    setXinyiSettings(readXinyiSettings(sourceOptions));
    setDadingSettings(readDadingSettings(sourceOptions));
  }, [chart.kind, zhengchuanSourceKey]);

  useEffect(() => {
    if (chart.kind === "canping" && r.method) setCanpingMethod(String(r.method));
    if (chart.kind === "canping" && r.dayunRule) setCanpingDayun(String(r.dayunRule));
  }, [chart.kind, r.method, r.dayunRule]);
  // Never calculate or render fixed/sample numerology from the browser.
  // This screen consumes only a successful native Rust chart envelope.
  const nativeCanping = chart.kind === "canping" && r.benming &&
    r.fourPillars && Array.isArray(r.dayun) ? r : null;
  const nativePillars = asRecord(r.nativePillars);
  const resultFourPillars = asRecord(r.fourPillars);
  const civilTimeKey = (value: string) => /^\d{2}:\d{2}$/.test(value) ? value + ":00" : value;
  const sameResultBirth = dateStr === String(params.date || r.dateStr || "")
    && civilTimeKey(timeStr) === civilTimeKey(String(params.time || r.timeStr || ""))
    && zone === String(params.zone || "+08:00")
    && gender === coerceShuSuanGender(params.gender ?? r.gender);
  const resultPillarMap = sameResultBirth && Array.isArray(r.pillars)
    ? Object.fromEntries(r.pillars.map((p: any) => [p.key,p.ganzhi])) : {};

  // 本地历法：只读复用星阙桌面端前端引擎（offlineBazi → lunar-javascript，原版对拍在案）。
  // 输入取当前可见的 date/time（其初值与联动均来自 chart.params）+ params 的时区/经纬/日界口径。
  const localCalendar = useMemo(() => deriveShuSuanLocalCalendar({
    ...params,
    date: dateStr,
    time: timeStr,
    zone,
  }), [
    dateStr, timeStr, zone, params.date, params.time, params.zone,
    params.lon, params.longitude, params.gpsLon,
    params.lat, params.latitude, params.gpsLat,
    params.timeAlg, params.after23NewDay, params.lateZiHourUseNextDay,
    params.southMonth, params.gender,
  ]);
  const hasDadingDeathMonth = useMemo(() => localCalendar.complete && !dadingSettingsError(dadingSettings, dateStr)
    && !!dadingDeathMonth(localCalendar.pillars.month, localCalendar.pillars.year[0])?.hit,
  [dateStr, localCalendar, dadingSettings]);

  // 原生四柱（只认完整干支；参评结果的 monthBranch 等仅支字段不参与拼柱）。
  const nativeDisplayPillars: ShuSuanFourPillars = {
    year: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.year) || coerceNativeGanzhi(nativePillars.year) || coerceNativeGanzhi(resultFourPillars.yearGz) : "",
    month: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.month) || coerceNativeGanzhi(nativePillars.month) || coerceNativeGanzhi(resultFourPillars.monthGz) : "",
    day: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.day) || coerceNativeGanzhi(nativePillars.day) || coerceNativeGanzhi(resultFourPillars.dayGz) : "",
    hour: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.hour) || coerceNativeGanzhi(nativePillars.hour) || coerceNativeGanzhi(resultFourPillars.hourGz) : "",
  };
  const nativeDisplayComplete = isCompletePillarSet(nativeDisplayPillars);

  // 铁板框架用的自动四柱：整组同源，绝不把原生部分柱与本地推导拼成一张盘。
  //   原生四柱齐全 → 整组用原生；否则若本地历法完整 → 整组用本地；都不齐 → 空。
  const localPillarsComplete = isCompletePillarSet(localCalendar.pillars);
  const tiebanAutoSource: "native" | "local" | "none" = nativeDisplayComplete
    ? "native"
    : localPillarsComplete ? "local" : "none";
  const tiebanAutoPillars: ShuSuanFourPillars = tiebanAutoSource === "native"
    ? nativeDisplayPillars
    : tiebanAutoSource === "local"
      ? localCalendar.pillars
      : { year: "", month: "", day: "", hour: "" };
  const localZoneNote = tiebanAutoSource === "local" && localCalendar.zoneDefaulted
    ? "；时区缺省按默认 +08:00"
    : "";
  const autoPillarSourceLabel = tiebanAutoSource === "native"
    ? "原生盘四柱"
    : tiebanAutoSource === "local"
      ? `本地八字历法引擎换算（offlineBazi 样本校验${localZoneNote}）`
      : "未取数（原生四柱缺失且本地历法无法推导）";

  const verifiedSchool = activeSchool === "canping" && nativeCanping !== null;

  // ── 数术族 B 模块快照（task-25）──────────────────────────────
  // 参评完整快照由 CanpingWorkbench 在同源120年流年验证后发布。
  // zhengchuan：读「各校已登记的真实包装模型」（renderers/shusuan/snapshotModels.ts），
  // 由只读汇总出口判定是否足以产出原版快照；不齐 → 不写键（不补造）。
  const schoolModelsVersion = useShuSuanSchoolModelsVersion();
  useEffect(() => {
    if (activeSchool !== "zhengchuan" || ["tieban", "shaozi", "dading", "liuqin", "xinyi"].includes(zhengchuanSchool)) return;
    const allModels = readShuSuanSchoolModels();
    const models = { [zhengchuanSchool]: allModels[zhengchuanSchool] };
    const summary = buildShuSuanSnapshotModels({ canping: nativeCanping, schools: models });
    if (!summary.zhengchuan) return;
    const text = zhengchuanSnapshotFromSchools(models);
    if (text) {
      saveShusuanBSnapshot("zhengchuan", text, {
        tab: "zhengchuan",
        school: summary.zhengchuan.school,
        builder: "buildZhengChuanSnapshotText",
      });
    }
  }, [nativeCanping, schoolModelsVersion, activeSchool, zhengchuanSchool]);
  // 铁板框架层输入：显式覆写（逐柱校验，合法者优先）> 原生四柱 > 本地历法推导。
  // 不合法/留空的覆写柱回退自动值（与原版 normalizeGanzhiInput 口径一致），四柱不齐则 null → 面板显式未取数。
  const tiebanPillarValues: ShuSuanFourPillars = { ...tiebanAutoPillars };
  let overridePillarCount = 0;
  if (pillarOverride) {
    (["year", "month", "day", "hour"] as const).forEach((key) => {
      const raw = String(overridePillars[key] || "").trim();
      if (isShuSuanGanzhi(raw)) {
        tiebanPillarValues[key] = raw;
        overridePillarCount += 1;
      }
    });
  }
  const tiebanPillars = isCompletePillarSet(tiebanPillarValues) ? tiebanPillarValues : null;
  const tiebanPillarSourceLabel = !tiebanPillars
    ? "未取数（四柱不齐）"
    : overridePillarCount === 4
      ? "手动覆写（四柱全覆写）"
      : overridePillarCount > 0
        ? `手动覆写 ${overridePillarCount} 柱，其余按自动换算`
        : autoPillarSourceLabel;
  const tiebanKeKey = tiebanKeSystem === "十二刻斗宫" ? "dou12"
    : tiebanKeSystem === "明百刻" ? "ming100" : "qing8";
  const tiebanBirthYear = parseCivilInputDate(dateStr)?.year;
  const tiebanFrameworkOptions = {school:tiebanSchool.includes("北") ? "north" as const : "south" as const,keSystem:tiebanKeKey,ke:tiebanKeIndex(ke),gender,birthYear:tiebanBirthYear};
  const tiebanFrameworkSnapshot = tiebanPillars ? buildTiebanFrameworkSnapshot(buildTiebanFramework(tiebanPillars,tiebanFrameworkOptions)) + (tiebanTwinFen !== "不分" ? "\n双胞胎：" + tiebanTwinFen : "") + (tiebanGuofang ? "\n过房对条" : "") : "";
  const impossibleOverride = pillarOverride ? Object.entries(overridePillars).find(([, value]) =>
    /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(String(value).trim()) && !isShuSuanGanzhi(String(value).trim())) : undefined;
  const pillarOverrideError = impossibleOverride ? (({year:"年柱",month:"月柱",day:"日柱",hour:"时柱"} as Record<string,string>)[impossibleOverride[0]] + "“" + impossibleOverride[1] + "”不属于六十甲子，请修正后起盘。") : "";
  const tiebanOverrides: Record<string, string> = {};
  if (pillarOverride) {
    for (const [key, field] of [["year", "yearGz"], ["month", "monthGz"], ["day", "dayGz"], ["hour", "hourGz"]] as const) {
      const value = String(overridePillars[key] || "").trim();
      if (isShuSuanGanzhi(value)) tiebanOverrides[field] = value;
    }
  }
  const currentZhengchuanOptions = {...sourceOptions,zhengchuanSchool,zhengchuanAskGz,zhengchuanFatherAge,zhengchuanMotherAge,zhengchuanYuan,
    zhengchuanLiuqinHour:liuqinHour,zhengchuanLiuqinEnv:liuqinEnv,zhengchuanXinyiItem:xinyiSettings.item,zhengchuanXinyiSound:xinyiSettings.sound,
    zhengchuanXinyiKe:xinyiSettings.ke,zhengchuanXinyiGong:xinyiSettings.gong,zhengchuanXinyiZhi:xinyiSettings.xqZhi,zhengchuanXinyiYushu:xinyiSettings.xqYushu,
    zhengchuanDadingYear:dadingSettings.year,zhengchuanDadingAge:dadingSettings.age,zhengchuanDadingDayun:dadingSettings.dayun,
    zhengchuanDadingXiaoyun:dadingSettings.xiaoyun,zhengchuanDadingSuijun:dadingSettings.suijun};
  const currentZhengchuanOptionsKey=JSON.stringify(currentZhengchuanOptions);
  useEffect(() => {
    if (activeSchool === "zhengchuan" && chart.kind === "zhengchuan" && sameResultBirth) onWorkspaceOptionsChange?.(currentZhengchuanOptions);
  },[activeSchool,chart.kind,sameResultBirth,currentZhengchuanOptionsKey,onWorkspaceOptionsChange]);
  // 处理起盘按钮触发
  const submitCalculation = useCallback(() => {
    if (["shaozi", "tieban"].includes(activeSchool) && pillarOverrideError) return;
    if (activeSchool === "heluo" && !validHeluoHuangdiOffset(heluoSettings.huangdiOffset)) return;
    if (onRecalculate) {
      const error = activeSchool === "nanji" ? nanjiSettingsError(nanjiSettings) : "";
      setNanjiError(error);
      const cError = activeSchool === "chunzi" ? chunziSettingsError(chunziSettings) : "";
      setChunziError(cError);
      const mainOptions = tiebanMainOptions(tiebanMainSettings);
      setTiebanError(activeSchool === "tieban" ? mainOptions.error : "");
      if (error || cError || (activeSchool === "tieban" && mainOptions.error)) return;
      const nextOptions = { ...sourceOptions };
      if (["shaozi", "tieban"].includes(activeSchool)) {
        for (const key of ["yearGz","monthGz","dayGz","hourGz"]) delete nextOptions[key];
        Object.assign(nextOptions, tiebanOverrides);
      }
      if (activeSchool === "tieban") {
        for (const key of Object.keys(tiebanMainSettings)) delete nextOptions[key];
        Object.assign(nextOptions, mainOptions.options, {method:tiebanMethod === "算盘打数" ? "suanpan" : "kunji",
          tiebanSchool:tiebanSchool.includes("北") ? "north" : "south",tiebanKeSystem:tiebanKeKey,tiebanKe:tiebanKeIndex(ke),
          tiebanTwinFen:({"上分":"shang","中分":"zhong","下分":"xia"} as Record<string,string>)[tiebanTwinFen] || "off",tiebanGuofang});
      }
      if (activeSchool === "nanji") {
        // Clear prior selections first so choosing 自出 cannot retain a saved value.
        for (const key of Object.keys(nextOptions)) if (key.startsWith("nanji")) delete nextOptions[key];
        const manualDraft = { ...nanjiSettings, nanjiMode: "manual" };
        const fields = nanjiSettingsError(manualDraft) ? { ...nanjiSettings, ...nanjiBirthAnchors(dateStr, timeStr) } : nanjiSettings;
        for (const [key, value] of Object.entries(fields)) if (value !== "") nextOptions[key] = value;
      }
      if (activeSchool === "chunzi") {
        for (const key of Object.keys(nextOptions)) if (key.startsWith("chunzi")) delete nextOptions[key];
        const manualDraft = { ...chunziSettings, chunziLunarMode: "manual" };
        const fields = chunziSettingsError(manualDraft) ? { ...chunziSettings, ...chunziBirthAnchors(dateStr) } : chunziSettings;
        for (const [key, value] of Object.entries(fields)) if (value !== "") nextOptions[key] = value;
      }
      if (activeSchool === "beiji") {
        for (const key of Object.keys(nextOptions)) if (key.startsWith("beiji")) delete nextOptions[key];
        for (const [key, value] of Object.entries(beijiSettings)) {
          if (value === "") continue;
          nextOptions[key] = value;
        }
      }
      if (activeSchool === "zhengchuan") Object.assign(nextOptions, currentZhengchuanOptions);
      if (activeSchool === "heluo") Object.assign(nextOptions, heluoSettings, { ziShuMode: heluoZiShu }, heluoInputOptions(heluoAdvanced));
      invalidateTechniqueSnapshot(activeSchool);
      onRecalculate({
        date: dateStr,
        time: timeStr,
        zone,
        gender,
        ke,
        useKey,
        options: {
          ...nextOptions,
          ...(activeSchool === "shaozi" ? {ke, useKey} : {}),
          ...(activeSchool === "fendjing" ? {stemOverride: fendjingManual,
            yearStem: fendjingYearStem, hourStem: fendjingHourStem} : {}),
          ...(activeSchool === "canping" ? {canpingMethod, dayunRule: canpingDayun} : {}),
        },
        canpingMethod,
        dayunRule: canpingDayun,
        technique: activeSchool,
      });
    }
  }, [onRecalculate, dateStr, timeStr, zone, gender, ke, useKey, activeSchool, canpingMethod, canpingDayun,
      sourceOptions, pillarOverride, pillarOverrideError, overridePillars, tiebanMainSettings, tiebanMethod, tiebanSchool, tiebanKeSystem, tiebanTwinFen, tiebanGuofang, fendjingManual, fendjingYearStem, fendjingHourStem, nanjiSettings, chunziSettings, beijiSettings, heluoSettings, heluoZiShu, heluoAdvanced, currentZhengchuanOptions]);
  useEffect(() => {
    if (refreshSchool === null) return;
    setRefreshSchool(null);
    if (refreshSchool === activeSchool) submitCalculation();
  }, [refreshSchool, activeSchool, submitCalculation]);
  const handleExecute = submitCalculation;
  const refresh = () => setRefreshSchool(activeSchool);
  const refreshOption = <T,>(setValue: React.Dispatch<React.SetStateAction<T>>) =>
    (value: React.SetStateAction<T>) => { setValue(value); refresh(); };
  const changeMoment = (moment: DivinationMoment) => {
    setZone(moment.zone);
    if (activeSchool === "nanji" && (dateStr !== moment.date || timeStr !== moment.time)) {
      const { nanjiLunarYear, ...anchors } = nanjiBirthAnchors(moment.date, moment.time);
      setNanjiSettings(current => ({ ...current, ...anchors,
        ...(dateStr !== moment.date ? { nanjiLunarYear } : {}) }));
    }
    if (activeSchool === "chunzi" && dateStr !== moment.date) {
      setChunziSettings(current => ({ ...current, ...chunziBirthAnchors(moment.date) }));
    }
    refresh();
  };
  const hasInspector = ["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "heluo"].includes(activeSchool)
    || (activeSchool === "canping" && verifiedSchool)
    || (activeSchool === "zhengchuan" && ["tieban", "shaozi", "dading", "liuqin", "xinyi"].includes(zhengchuanSchool));

  const quickDock = (
      <ShuSuanBottomQuickDock
        activeSchool={activeSchool}
        activeTab={activeTab}
        setActiveTab={tab => { setActiveTab(tab); if (hasInspector) setQuickDetailsOpen(true); }}
        onExecute={handleExecute}
        tabsOverride={referenceTabs ?? (activeSchool === "zhengchuan" && zhengchuanSchool === "tieban"
          ? [{ key: "benming", label: "本命" }, { key: "liunian", label: "流年" }]
          : activeSchool === "zhengchuan" && zhengchuanSchool === "shaozi"
            ? [{ key: "benming", label: "断本命" }, { key: "dress", label: "装卦" }]
            : activeSchool === "zhengchuan" && zhengchuanSchool === "dading"
              ? [{ key: "ce", label: "七位策数" }, ...(hasDadingDeathMonth ? [{ key: "siyue", label: "死月扫描" }] : [])]
              : activeSchool === "zhengchuan" && zhengchuanSchool === "liuqin"
                ? [{ key: "shengxiao", label: "六亲属相" }, { key: "xingshi", label: "妻室姓氏" }, { key: "xuanji", label: "玄机卦" }, { key: "gaps", label: "所缺" }]
                : activeSchool === "zhengchuan" && zhengchuanSchool === "xinyi"
                  ? [{ key: "bake", label: "八刻分命" }, { key: "xiang", label: `${xinyiSettings.item}项` }, { key: "xingqing", label: "性情项" }, { key: "gaps", label: "所缺" }]
                  : activeSchool === "heluo" || activeSchool === "canping" ? [] : undefined)}
      />
  );

  const techniqueRail = <ShuSuanTechniqueRail layout={rail} activeSchool={activeSchool} onSelectSchool={handleSelectSchool} />;

  return (
    <Tabs unstyled className="shusuan-technique-tabs" value={activeSchool}
      orientation={rail.orientation}
      onValueChange={value => { if (typeof value === 'string') handleSelectSchool(value as ShuSuanSchool); }}>
    <ResultShell
      kind={chart.kind || activeSchool}
      rootClassName="shusuan-page-root horosa-huangji-page horosa-kinastro-redesign horosa-kinastro-module-shusuan"
      tools={false}
    >
      {phone && quickDock}
      <ShuSuanInspectorTarget.Provider value={phone ? inspectorTarget : null}>
      <ResponsiveWorkbench desktopColumns="with-rail" title="数算" className="horosa-kinastro-grid has-technique-rail" preserveStage
        detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
        overlayClassName="shusuan-mobile-overlay" showDetails={hasInspector}
        beforeSettings={rail.placement === "top" ? techniqueRail : null}
        settings={
        <ShuSuanOptionsPanel
          activeSchool={activeSchool}
          calculating={calculating}
          zone={zone}
          dateStr={dateStr}
          setDateStr={setDateStr}
          timeStr={timeStr}
          setTimeStr={setTimeStr}
          onMomentChange={changeMoment}
          gender={gender}
          setGender={refreshOption(setGender)}
          ke={ke}
          setKe={refreshOption(setKe)}
          useKey={useKey}
          setUseKey={value=>{setUseKey(value);writeShuSuanPageSettings({useKey:value});refresh();}}
          pillarOverride={pillarOverride} pillarOverrideError={pillarOverrideError}
          setPillarOverride={value => {
            setPillarOverride(value);
            if (Object.values(overridePillars).some(isShuSuanGanzhi)) refresh();
          }}
          overridePillars={overridePillars}
          setOverridePillars={action => {
            const next = typeof action === "function" ? action(overridePillars) : action;
            setOverridePillars(next);
            for (const key of ["year", "month", "day", "hour"] as const) {
              if (next[key] === overridePillars[key]) continue;
              if (isShuSuanGanzhi(next[key].trim()) || (!next[key].trim() && key + "Gz" in sourceOptions)) refresh();
            }
          }}
          tiebanMainSettings={tiebanMainSettings} setTiebanMainSettings={action=>{const next=typeof action === "function" ? action(tiebanMainSettings) : action;setTiebanMainSettings(next);writeShuSuanPageSettings({tiebanDayunSteps:Number(next.dayunSteps)});refresh();}} tiebanError={tiebanError}
          tiebanMethod={tiebanMethod}
          setTiebanMethod={value=>{setTiebanMethod(value);writeShuSuanPageSettings({tiebanMethod:value === "算盘打数" ? "suanpan" : "kunji"});refresh();}}
          tiebanSchool={tiebanSchool}
          setTiebanSchool={value=>{setTiebanSchool(value);writeShuSuanPageSettings({tiebanSchool:value.includes("北") ? "north" : "south"});refresh();}}
          tiebanKeSystem={tiebanKeSystem}
          setTiebanKeSystem={value=>{setTiebanKeSystem(value);writeShuSuanPageSettings({tiebanKeSystem:({"清八刻":"qing8","明百刻":"ming100","十二刻斗宫":"dou12"} as Record<string,string>)[value]});}}
          tiebanTwinFen={tiebanTwinFen}
          setTiebanTwinFen={setTiebanTwinFen}
          tiebanGuofang={tiebanGuofang}
          setTiebanGuofang={setTiebanGuofang}
          fendjingManual={fendjingManual}
          setFendjingManual={refreshOption(setFendjingManual)}
          fendjingYearStem={fendjingYearStem}
          setFendjingYearStem={refreshOption(setFendjingYearStem)}
          fendjingHourStem={fendjingHourStem}
          setFendjingHourStem={refreshOption(setFendjingHourStem)}
          canpingMethod={canpingMethod}
          setCanpingMethod={(next) => { setCanpingMethod(next); writeShuSuanPageSettings({canpingMethod:next}); refresh(); }}
          canpingDayun={canpingDayun}
          setCanpingDayun={(next) => { setCanpingDayun(next); writeShuSuanPageSettings({canpingDayun:next}); refresh(); }}
          heluoZiShu={heluoZiShu}
          setHeluoZiShu={setHeluoZiShu}
          heluoSettings={heluoSettings}
          setHeluoSettings={setHeluoSettings}
          zhengchuanSchool={zhengchuanSchool}
          setZhengchuanSchool={(school) => { writeShuSuanPageSettings({zhengchuanSchool:school}); invalidateTechniqueSnapshot("zhengchuan"); setActiveTab(school === "tieban" || school === "shaozi" ? "benming" : school === "dading" ? "ce" : school === "liuqin" ? "shengxiao" : school === "xinyi" ? "bake" : "overview"); setZhengchuanSchool(school); }}
          zhengchuanAskGz={zhengchuanAskGz}
          setZhengchuanAskGz={setZhengchuanAskGz}
          zhengchuanFatherAge={zhengchuanFatherAge} setZhengchuanFatherAge={setZhengchuanFatherAge}
          zhengchuanMotherAge={zhengchuanMotherAge} setZhengchuanMotherAge={setZhengchuanMotherAge}
          zhengchuanYuan={zhengchuanYuan} setZhengchuanYuan={setZhengchuanYuan}
          liuqinHour={liuqinHour} setLiuqinHour={setLiuqinHour} liuqinEnv={liuqinEnv} setLiuqinEnv={setLiuqinEnv}
          birthHourBranch={localCalendar.complete ? localCalendar.pillars.hour[1] : ""}
          xinyiSettings={xinyiSettings} setXinyiSettings={setXinyiSettings}
          dadingSettings={dadingSettings} setDadingSettings={setDadingSettings}
          nanjiSettings={nanjiSettings}
          setNanjiSettings={refreshOption(setNanjiSettings)}
          nanjiError={nanjiError}
          chunziSettings={chunziSettings}
          setChunziSettings={action=>{const next=typeof action === "function" ? action(chunziSettings) : action;setChunziSettings(next);writeShuSuanPageSettings({chunziResultLimit:next.chunziResultLimit});refresh();}}
          chunziError={chunziError}
          beijiSettings={beijiSettings}
          setBeijiSettings={refreshOption(setBeijiSettings)}
          onExecute={handleExecute}
        />
        }
        stage={<>
        <TabsContent unstyled keepMounted value={activeSchool} className="shusuan-school-panel"
          role={rail.picker ? "region" : "tabpanel"}
          aria-label={TECHNIQUE_CONFIG[activeSchool]?.techniqueLabel}>
        {activeSchool === "shaozi" ? (
          <ShaoziWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : activeSchool === "heluo" ? (
          <HeluoNativePeriodPanel chart={{ ...chart, params: { ...params, zone } }} dateStr={dateStr} timeStr={timeStr}
            gender={gender} ziShuMode={heluoZiShu} referenceLayout snapshotEnabled={sameResultBirth}
            settings={heluoSettings} setSettings={setHeluoSettings}
            onAdvancedChange={next => { setHeluoAdvanced(next); publishHeluoOptions(heluoZiShu, heluoSettings, next); }} />
        ) : activeSchool === "zhengchuan" && zhengchuanSchool === "tieban" ? (
          <TiebanZhengchuanWorkbench calendar={localCalendar} gender={gender} askGz={zhengchuanAskGz}
            activeTab={activeTab} setActiveTab={setActiveTab} chart={{ ...chart, params: { ...params,
              date: dateStr, time: timeStr, zone, gender, options: { ...sourceOptions, zhengchuanSchool, zhengchuanAskGz } } }} />
        ) : activeSchool === "zhengchuan" && zhengchuanSchool === "shaozi" ? (
          <ShaoziZhengchuanWorkbench calendar={localCalendar} gender={gender} fatherAge={zhengchuanFatherAge}
            motherAge={zhengchuanMotherAge} yuan={zhengchuanYuan} activeTab={activeTab} setActiveTab={setActiveTab}
            chart={{ ...chart, params: { ...params, date: dateStr, time: timeStr, zone, gender,
              options: { ...sourceOptions, zhengchuanSchool, zhengchuanFatherAge, zhengchuanMotherAge, zhengchuanYuan } } }} />
        ) : activeSchool === "zhengchuan" && zhengchuanSchool === "dading" ? (
          <DadingZhengchuanWorkbench calendar={localCalendar} params={{ ...params, zone }} date={dateStr} time={timeStr} gender={gender}
            settings={dadingSettings} activeTab={activeTab} setActiveTab={setActiveTab}
            chart={{ ...chart, params: { ...params, date: dateStr, time: timeStr, zone, gender,
              options: { ...sourceOptions, zhengchuanSchool, zhengchuanAskGz, zhengchuanFatherAge, zhengchuanMotherAge, zhengchuanYuan,
                zhengchuanDadingYear: dadingSettings.year, zhengchuanDadingAge: dadingSettings.age,
                zhengchuanDadingDayun: dadingSettings.dayun, zhengchuanDadingXiaoyun: dadingSettings.xiaoyun,
                zhengchuanDadingSuijun: dadingSettings.suijun } } }} />
        ) : activeSchool === "zhengchuan" && zhengchuanSchool === "liuqin" ? (
          <LiuqinZhengchuanWorkbench calendar={localCalendar} gender={gender} askHour={liuqinHour} env={liuqinEnv}
            activeTab={activeTab} setActiveTab={setActiveTab} chart={{ ...chart, params: { ...params, date: dateStr, time: timeStr, zone, gender,
              options: { ...sourceOptions, zhengchuanSchool, zhengchuanLiuqinHour: liuqinHour, zhengchuanLiuqinEnv: liuqinEnv } } }} />
        ) : activeSchool === "zhengchuan" && zhengchuanSchool === "xinyi" ? (
          <XinyiZhengchuanWorkbench gender={gender} settings={xinyiSettings} activeTab={activeTab} setActiveTab={setActiveTab}
            chart={{ ...chart, params: { ...params, date: dateStr, time: timeStr, zone, gender, options: { ...sourceOptions,
              zhengchuanSchool, zhengchuanXinyiItem: xinyiSettings.item, zhengchuanXinyiSound: xinyiSettings.sound,
              zhengchuanXinyiKe: xinyiSettings.ke, zhengchuanXinyiGong: xinyiSettings.gong,
              zhengchuanXinyiZhi: xinyiSettings.xqZhi, zhengchuanXinyiYushu: xinyiSettings.xqYushu } } }} />
        ) : activeSchool === "nanji" ? (
          <NanjiWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : activeSchool === "chunzi" ? (
          <ChunziWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : activeSchool === "beiji" ? (
          <BeijiWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : activeSchool === "fendjing" ? (
          <FendjingWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : activeSchool === "tieban" ? (
          <TiebanWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab}
            framework={<TiebanFrameworkPanel frameworkOnly pillars={tiebanPillars} opts={tiebanFrameworkOptions}
              twinFen={tiebanTwinFen} adopted={tiebanGuofang} requestedKeSystemLabel={tiebanKeSystem} pillarSourceLabel={tiebanPillarSourceLabel} />}
            frameworkSnapshot={sameResultBirth && (!nativeDisplayComplete || (["year","month","day","hour"] as const).every(k => tiebanPillars?.[k] === nativeDisplayPillars[k])) ? tiebanFrameworkSnapshot : ""} />
        ) : verifiedSchool ? (
          <CanpingWorkbench result={nativeCanping} params={params}
            sourceSignature={sourceSignature(chart)} calculatedAt={chart.calculatedAt} />
        ) : (
          <main className="horosa-kinastro-board shusuan-native-unavailable"
            role="status" aria-label="数算原生后端状态"
            style={{padding:"28px",lineHeight:1.8}}>
            <h3>当前技法尚未取得本地实算结果</h3>
            <p>「{SCHOOL_NAV.find(s=>s.id===activeSchool)?.label || activeSchool}」：
              缺少{SCHOOL_UNAVAILABLE_REASON[activeSchool]?.need || "本地实算结果"}。
              {SCHOOL_UNAVAILABLE_REASON[activeSchool]?.note || "本端尚未接入该派算法。"}</p>
            <p>为避免误判，未取到真实结果之前不显示示例命盘、固定条文或模拟运程；
              请使用左侧「起盘」调用真实后端，未实现算法会显示具体原因。</p>
          </main>
        )}
        </TabsContent>
        {rail.placement === "right" && techniqueRail}
        </>}
        details={phone ? <div ref={(node) => {
          if (node && inspectorTarget && inspectorTarget.parentNode !== node) node.appendChild(inspectorTarget);
        }} /> : null}
      />
      </ShuSuanInspectorTarget.Provider>
      {!phone && quickDock}
    </ResultShell>
    </Tabs>
  );
}
