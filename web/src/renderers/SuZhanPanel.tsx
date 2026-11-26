import { Table as SharedTable } from "@/components/ui/table";
import { CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../components/result/TechniqueQuickFunctions";
/**
 * 宿占 · 宿盘面板（移动端）。
 *
 * 数据链（全部真实、缺失即显式「未取数」）：
 *   输入：出生/节气时刻 + 时区 + 经纬度 + 宿度制(doubingSu28) + 外盘型/盘型/起盘法
 *   → 原生 `astro_predictive_native(harmonic=1)` 真实本命盘 + 原版九档动态宿界
 *     （`fixedStarSu28` 28 条 + 每个星体的入宿 `su28`，支持斗柄定房法）
 *   → 盘面绘制：随包原版 SZChart/Su28Chart/SZ{Sign,BaGua,DunJia,TaiYi,FangWei,FengYe,NiXiang}Chart
 *   → 宫宿/快照：随包原版 buildHouseSuLines / buildSuzhanSnapshotText（逐字提取，见 platform/suzhan/suzhanCore.js）
 *
 * 不移植/不补造：原版工具提示层（divTooltip=null，原版路径亦整体早退）、
 * 果老神煞（原版 ziGods 由 nongli.bazi.guolaoGods 下发，本盘未随附 → 显式「未取数」）。
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchFailed } from "./degradeCopy";
import { XQSelect, XQSideSection } from "../components/xq-ui";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../components/workbench/WorkbenchInfoTabs";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { CityPickerModal } from "../components/CityPickerModal";
import { DivinationTimeField, type DivinationMoment } from "./horary/DivinationTimeField";
import { chartZoneCurrentCivil } from "./astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "./astroSettings/astroCivilStep";
import { useChartDisplayMask } from "./astroSettings/chartDisplayStore";
import { useAstroChartDisplay } from "../direction/useAstroChartDisplay";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { SuzhanBoard } from "../platform/suzhan/SuzhanBoard";
import { SuZhanCaseArchive } from "./suzhan/SuZhanCaseArchive";
import { ASC_RA_OPTIONS, buildSuzhanSnapshotForMode, loadSuzhanAscRaMode,
  normalizeAscRaMode, saveSuzhanAscRaMode, withAscRaMode, type AscRaMode } from "../platform/suzhan/ascRaMode";
import {
  SUZHAN_DEFAULT_OPTIONS,
  fetchSuzhanChart,
  su28MansionFacts,
  su28DataSupport,
  suzhanBoardSupport,
  suzhanCoordinate,
  type SuZhanBirth,
  type SuZhanChartBundle,
  type SuZhanOptions,
  type SuZhanChartOptions,
} from "../platform/suzhan/adapters";
import { SU28_MODE_GROUPS } from "../platform/suzhan/guolaoData.js";
import {
  buildHouseSuLines,
  chartShapeName,
  chartTypeName,
  houseStartModeName,
} from "../platform/suzhan/suzhanCore.js";
import "./SuZhanPanel.css";

export interface SuZhanPanelProps {
  /** 真实起盘输入（出生时刻或宿主技法给出的真实时刻） */
  birth?: SuZhanBirth | null;
  initialOptions?: Partial<SuZhanChartOptions>;
  /** 独立宿盘可编辑时地；分至等嵌入盘由宿主提供时间，保持只读。 */
  standalone?: boolean;
  onRecalculate?: (params: Record<string, unknown>) => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
  onEmbeddedSnapshotChange?: (snapshot: string | null) => void;
  initialInfoTab?: string;
  initialStep?: string;
  /** 盘面星曜过滤（原版 planetDisplay；空/null = 按原版传统星曜集） */
  planetDisplay?: string[] | null;
  /** 原版 chartDisplay 数值数组 */
  chartDisplay?: number[];
  /** 果老神煞表（宿主已有真实来源时传入；缺省显式「未取数」，绝不补造） */
  guolaoGods?: { ziGods?: Record<string, { goodGods?: string[]; neutralGods?: string[]; badGods?: string[] }> } | null;
  /** 盘面边长（布局 px，窄屏自动缩放展示） */
  size?: number;
  className?: string;
}

const SU28_GROUPS = (SU28_MODE_GROUPS as { header: string; options: { value: number; label: string }[] }[]);

const ZI_BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
const INFO_TABS = ["overview", "houses", "snapshot"] as const;
type InfoTab = typeof INFO_TABS[number];
const STEPS: AstroCivilStep[] = ["1m", "4m", "5m", "10m", "30m", "1h", "1d", "1mo", "1y"];
const readInfoTab = (value?: string): InfoTab => INFO_TABS.includes(value as InfoTab) ? value as InfoTab : "overview";
const readStep = (value?: string): AstroCivilStep => STEPS.includes(value as AstroCivilStep) ? value as AstroCivilStep : "4m";
const displayCoordinate = (value: unknown) => {
  const text = String(value ?? "").trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return text;
  const number = Number(text);
  return Number.isFinite(number) ? number.toFixed(4) : text;
};

export function SuZhanPanel({
  birth,
  initialOptions,
  standalone = false,
  onRecalculate,
  onWorkspaceOptionsChange,
  onEmbeddedSnapshotChange,
  initialInfoTab,
  initialStep,
  planetDisplay: suppliedPlanetDisplay = null,
  chartDisplay,
  guolaoGods = null,
  size = 640,
  className = "",
}: SuZhanPanelProps): ReactNode {
  const [options, setOptions] = useState<SuZhanChartOptions>({
    ...SUZHAN_DEFAULT_OPTIONS,
    ascRaMode: loadSuzhanAscRaMode(),
    ...(initialOptions || {}),
  });
  const [workingBirth, setWorkingBirth] = useState<SuZhanBirth | null>(birth || null);
  const phone = useCompactViewport("(max-width: 767px)");
  const [zoomed, setZoomed] = useState(!standalone);
  const [lastBirthKey, setLastBirthKey] = useState(() => JSON.stringify([birth?.date, birth?.time, birth?.zone, birth?.lon, birth?.lat, birth?.cityName, birth?.gender]));
  const [lastOptionsKey, setLastOptionsKey] = useState(() => JSON.stringify([initialOptions?.szchart, initialOptions?.szshape,
    initialOptions?.doubingSu28, initialOptions?.houseStartMode, initialOptions?.hsys, initialOptions?.zodiacal,
    initialOptions?.siderealAyanamsa, initialOptions?.userAyanT0, initialOptions?.userAyanDeg, initialOptions?.ascRaMode,
    initialOptions?.after23NewDay, initialOptions?.lateZiHourUseNextDay]));
  const [bundle, setBundle] = useState<(SuZhanChartBundle & { requestKey: string }) | null>(null);
  const [status, setStatus] = useState<string>("未取数：等待真实起盘输入。");
  const [failureKey, setFailureKey] = useState("");
  const [revision, setRevision] = useState(0);
  const [step, setStep] = useState<AstroCivilStep>(() => readStep(initialStep));
  const [infoTab, setInfoTab] = useState<InfoTab>(() => readInfoTab(initialInfoTab));
  const [lastWorkspaceKey, setLastWorkspaceKey] = useState(() => JSON.stringify([initialInfoTab, initialStep]));
  const [timeError, setTimeError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const globalDisplayMask = useChartDisplayMask();
  const { planets: globalPlanets } = useAstroChartDisplay();
  const planetDisplay = suppliedPlanetDisplay ?? (standalone ? globalPlanets : null);
  const chartDisplayMask = chartDisplay?.reduce((mask, flag) => mask | Number(flag || 0), 0) ?? globalDisplayMask;

  const externalBirthKey = JSON.stringify([birth?.date, birth?.time, birth?.zone, birth?.lon, birth?.lat, birth?.cityName, birth?.gender]);
  const externalOptionsKey = JSON.stringify([initialOptions?.szchart, initialOptions?.szshape, initialOptions?.doubingSu28,
    initialOptions?.houseStartMode, initialOptions?.hsys, initialOptions?.zodiacal,
    initialOptions?.siderealAyanamsa, initialOptions?.userAyanT0, initialOptions?.userAyanDeg, initialOptions?.ascRaMode,
    initialOptions?.after23NewDay, initialOptions?.lateZiHourUseNextDay]);
  // 输入来自另一张盘时，在绘制前同步；不能短暂展示上一张盘或登记其 AI 快照。
  if (standalone && lastBirthKey !== externalBirthKey) {
    setLastBirthKey(externalBirthKey);
    setWorkingBirth(birth || null);
  }
  if (lastOptionsKey !== externalOptionsKey) {
    setLastOptionsKey(externalOptionsKey);
    setOptions({ ...SUZHAN_DEFAULT_OPTIONS, ascRaMode: loadSuzhanAscRaMode(), ...(initialOptions || {}) });
  }
  const externalWorkspaceKey = JSON.stringify([initialInfoTab, initialStep]);
  if (standalone && lastWorkspaceKey !== externalWorkspaceKey) {
    setLastWorkspaceKey(externalWorkspaceKey);
    setInfoTab(readInfoTab(initialInfoTab));
    setStep(readStep(initialStep));
  }
  const currentBirth = standalone ? workingBirth : birth;
  const optionsKey = JSON.stringify([options.szchart, options.szshape, options.doubingSu28, options.houseStartMode,
    options.hsys, options.zodiacal, options.siderealAyanamsa, options.userAyanT0, options.userAyanDeg,
    options.after23NewDay, options.lateZiHourUseNextDay]);
  // 结果必须同时属于当前时地与盘面选项；输入变化的首帧就隐藏旧盘和旧快照。
  const requestKey = JSON.stringify([currentBirth?.date, currentBirth?.time, currentBirth?.zone,
    currentBirth?.lon, currentBirth?.lat, currentBirth?.gender, optionsKey, revision]);
  const synced = Boolean(bundle && bundle.requestKey === requestKey);
  const failed = failureKey === requestKey;
  const support = suzhanBoardSupport(Number(options.szchart), Number(options.szshape), bundle?.boardChart);

  useEffect(() => {
    let active = true;
    setBundle(null);
    setFailureKey("");
    if (!currentBirth || !currentBirth.date || !currentBirth.time) {
      setStatus("未取数：缺少真实起盘时刻与地点，不补造宿盘。");
      return () => { active = false; };
    }
    setStatus("正在用原生星历与宿界引擎取数…");
    void fetchSuzhanChart(currentBirth, options)
      .then((result) => {
        if (!active) return;
        setBundle({ ...result, requestKey });
        setStatus(`原生实算：二十八宿 ${result.su28Count} 条宿界、星曜 ${result.objectCount} 个；`
          + `宿法「${labelOfSu28Mode(Number(options.doubingSu28))}」。`);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFailureKey(requestKey);
        setStatus(fetchFailed(error));
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const dataSupport = bundle ? su28DataSupport(bundle.boardChart, planetDisplay) : { ok: false, reason: "宿界或星曜表未取数。" };
  const ready = Boolean(synced && bundle && dataSupport.ok);
  const timeBranch = bundle?.nongli?.bazi?.time?.branch?.cell;
  const houseReady = Boolean(ready && (Number(options.houseStartMode) === 1
    || (typeof timeBranch === "string" && timeBranch.length === 1 && "子丑寅卯辰巳午未申酉戌亥".includes(timeBranch))));
  // 盘面另需所选盘型的星座分区，以及盘心所需的真实农历四柱块。
  const boardOk = Boolean(ready && bundle?.drawingNongli && support.ok);
  const boardNote = !synced || !bundle || boardOk ? ""
    : !dataSupport.ok ? `盘面未取数：${dataSupport.reason}`
    : !support.ok ? `盘面未取数：${support.reason}`
    : `盘面未取数：盘心所需真实农历/四柱未取到（${bundle.nongliError || "未知原因"}），不补造盘心。`;
  const ascRaMode = normalizeAscRaMode(options.ascRaMode);
  const selectedChart = useMemo(() => bundle
    ? withAscRaMode(bundle.boardChart, Number(options.houseStartMode) === 1 ? ascRaMode : "improved") : null,
    [bundle, options.houseStartMode, ascRaMode]);
  const chartRoot = useMemo(
    () => (ready && selectedChart ? { chart: selectedChart, nongli: selectedChart.nongli } : null),
    [ready, selectedChart],
  );
  const drawingChart = useMemo(
    () => bundle?.drawingNongli && selectedChart ? { ...selectedChart, nongli: bundle.drawingNongli } : null,
    [bundle, selectedChart],
  );

  const mansionFacts = useMemo(
    () => (ready && bundle
      ? su28MansionFacts(selectedChart, planetDisplay, chartDisplayMask)
      : []),
    [ready, bundle, selectedChart, planetDisplay, chartDisplayMask],
  );

  const snapshotText = useMemo(() => {
    if (!houseReady || !bundle || !chartRoot) return "";
    try {
      return buildSuzhanSnapshotForMode(bundle.boardChart, bundle.boardChart?.nongli, bundle.fields, planetDisplay, ascRaMode);
    } catch (error) {
      return `快照生成失败：${error instanceof Error ? error.message : String(error)}`;
    }
  }, [houseReady, bundle, chartRoot, planetDisplay, ascRaMode]);

  const houseSuLines = useMemo(() => {
    if (!houseReady || !bundle || !chartRoot) return [] as string[];
    try {
      return (buildHouseSuLines(chartRoot, selectedChart, planetDisplay, bundle.fields) || []) as string[];
    } catch {
      return [] as string[];
    }
  }, [houseReady, bundle, chartRoot, selectedChart, planetDisplay]);

  useEffect(() => {
    if (!standalone) onEmbeddedSnapshotChange?.(ready && snapshotText && !/^(未取数|快照生成失败)/.test(snapshotText) ? snapshotText : null);
  }, [standalone, ready, snapshotText, onEmbeddedSnapshotChange]);

  useEffect(() => {
    if (!standalone) return undefined;
    if (!ready || !snapshotText || snapshotText.startsWith("未取数") || snapshotText.startsWith("快照生成失败")) {
      invalidateTechniqueSnapshot("suzhan");
      return undefined;
    }
    // 持久化模块快照（原版 SuZhanMain.saveModuleAISnapshot('suzhan')）：真实判读文本才写，
    // 空/未取数不写（空内容不覆盖旧快照由 saveTechniqueSnapshot 自身保证）。
    saveTechniqueSnapshot("suzhan", snapshotText, { tab: "pan", builder: "buildSuzhanSnapshotText" });
    return registerAiSnapshot("suzhan.pan", () => ({
      id: "suzhan.pan",
      title: "宿盘（宿占 · 二十八宿）",
      text: snapshotText,
    }));
  }, [standalone, ready, snapshotText]);

  // 父工作台重算时可能同时读取输入表单；每次都传完整时地及选项，避免其旧值覆盖当前盘。
  const persistedParams = (next: SuZhanBirth, nextOptions: typeof options) => ({
    date: next.date, time: next.time, zone: next.zone,
    latitude: suzhanCoordinate(next.lat, true), longitude: suzhanCoordinate(next.lon, false),
    hsys: nextOptions.hsys, zodiacal: nextOptions.zodiacal,
    ...(nextOptions.siderealAyanamsa !== undefined ? { siderealAyanamsa: nextOptions.siderealAyanamsa } : {}),
    ...(nextOptions.userAyanT0 !== undefined ? { userAyanT0: nextOptions.userAyanT0 } : {}),
    ...(nextOptions.userAyanDeg !== undefined ? { userAyanDeg: nextOptions.userAyanDeg } : {}),
    cityName: next.cityName, options: { ...nextOptions, suzhanGender: next.gender ?? -1,
      suzhanInfoTab: infoTab, suzhanStep: step },
  });
  const syncWorkspace = (patch: Record<string, string | number | boolean>) => onWorkspaceOptionsChange?.({
    szchart: Number(options.szchart), szshape: Number(options.szshape), doubingSu28: Number(options.doubingSu28),
    houseStartMode: Number(options.houseStartMode), ascRaMode, suzhanGender: currentBirth?.gender ?? -1,
    suzhanInfoTab: infoTab, suzhanStep: step, ...patch,
  });
  const updateStep = (value: AstroCivilStep) => {
    setStep(value);
    syncWorkspace({ suzhanStep: value });
  };
  const updateMoment = (moment: DivinationMoment) => {
    if (!currentBirth) return;
    const next = { ...currentBirth, ...moment };
    try {
      const params = persistedParams(next, options);
      setTimeError(""); setWorkingBirth(next); setRevision((value) => value + 1);
      onRecalculate?.(params);
    } catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  };
  const shiftMoment = (direction: 1 | -1) => {
    if (!currentBirth) return;
    try { updateMoment({ ...currentBirth, ...shiftAstroCivilTime(currentBirth.date, currentBirth.time, step, direction) }); }
    catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  };
  const plotNow = () => {
    if (!currentBirth) return;
    try { updateMoment({ ...currentBirth, ...chartZoneCurrentCivil(new Date(), currentBirth.zone) }); }
    catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  };
  const updateGender = (gender: -1 | 0 | 1) => {
    if (!currentBirth) return;
    const next = { ...currentBirth, gender };
    try {
      const params = persistedParams(next, options);
      setTimeError(""); setWorkingBirth(next);
      onRecalculate?.(params);
    } catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  };
  const updateOptions = (patch: Partial<SuZhanOptions>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    if (!standalone) syncWorkspace(patch);
    if (standalone && currentBirth && onRecalculate) {
      try { onRecalculate(persistedParams(currentBirth, next)); }
      catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
    }
  };
  const updateAscRaMode = (value: AscRaMode) => {
    const mode = normalizeAscRaMode(value);
    setOptions(current => ({ ...current, ascRaMode: mode }));
    saveSuzhanAscRaMode(mode);
    syncWorkspace({ ascRaMode: mode });
  };
  const coordinate = (value: string | number | undefined, latitude: boolean): number | undefined => {
    if (value === undefined) return undefined;
    try { return suzhanCoordinate(value, latitude); } catch { return undefined; }
  };
  const currentNongli = ready ? bundle?.drawingNongli : null;
  const visibleStatus = synced || failed ? status : currentBirth
    ? "正在取数…" : "未取数：缺少真实起盘时刻与地点。";
  const infoRows: Array<[string, string]> = [
    ["起盘时间", currentBirth ? `${currentBirth.date} ${currentBirth.time}` : "未取数"],
    ["时区", currentBirth ? currentBirth.zone : "未取数"],
    ["地点", currentBirth ? `${currentBirth.lon} ${currentBirth.lat}` : "未取数"],
    ["外盘", chartTypeName(Number(options.szchart))],
    ["盘型", chartShapeName(Number(options.szshape))],
    ["宿法", labelOfSu28Mode(Number(options.doubingSu28))],
    ["人事十二宫", houseStartModeName(Number(options.houseStartMode))],
    ["宫位数", ready && bundle ? `${bundle.boardChart?.houses?.length ?? 0}` : "未取数"],
    ["星曜数", ready && bundle ? `${bundle.boardChart?.objects?.length ?? 0}` : "未取数"],
    ["二十八宿", ready && bundle ? `${bundle.boardChart?.fixedStarSu28?.length ?? 0}` : "未取数"],
    ["农历", currentNongli
      ? `${currentNongli.year}年${currentNongli.leap ? "闰" : ""}${currentNongli.month}${currentNongli.day}`
      : "未取数"],
    ["四柱", currentNongli
      ? `${currentNongli.bazi.year.ganzi} ${currentNongli.bazi.month.ganzi} ${currentNongli.bazi.day.ganzi} ${currentNongli.bazi.time.ganzi}`
      : "未取数"],
    ["真太阳时", currentNongli ? `${currentNongli.solarTime || currentNongli.birth || "未取数"}` : "未取数"],
  ];

  const optionControls = <>
    <XQSelect value={Number(options.szchart)} onChange={(value) => updateOptions({ szchart: Number(value) })}
      options={[0, 1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: chartTypeName(value) }))} ariaLabel="宿盘外盘型" />
    <XQSelect value={Number(options.szshape)} onChange={(value) => updateOptions({ szshape: Number(value) })}
      options={[0, 1].map((value) => ({ value, label: chartShapeName(value) }))} ariaLabel="宿盘盘型" />
    <XQSelect value={Number(options.doubingSu28)} onChange={(value) => updateOptions({ doubingSu28: Number(value) })}
      groups={SU28_GROUPS} ariaLabel="宿度制" />
    <XQSelect value={Number(options.houseStartMode)} onChange={(value) => updateOptions({ houseStartMode: Number(value) })}
      options={[0, 1].map((value) => ({ value, label: houseStartModeName(value) }))} ariaLabel="人事十二宫起盘" />
    {standalone && Number(options.houseStartMode) === 1 && <XQSelect value={ascRaMode} onChange={updateAscRaMode}
      options={ASC_RA_OPTIONS} ariaLabel="上升取法" />}
  </>;
  // The drawing has limited label space; the request and snapshot retain their full coordinates.
  const drawingFields = useMemo(() => bundle ? {
    ...bundle.fields,
    lon: { ...bundle.fields.lon, value: displayCoordinate(bundle.fields.lon.value) },
    lat: { ...bundle.fields.lat, value: displayCoordinate(bundle.fields.lat.value) },
  } : null, [bundle]);
  const boardStatus = <p role="status" className="suzhan-status">{standalone && ready ? "" : visibleStatus}</p>;
  const boardGraphic = <>
    {boardOk && drawingChart && drawingFields && <SuzhanBoard chart={drawingChart} fields={drawingFields}
      szchart={Number(options.szchart)} szshape={Number(options.szshape)} chartDisplay={[chartDisplayMask]}
      planetDisplay={planetDisplay} size={size} fixedDrawSize={phone && (standalone || zoomed)} />}
    {!boardOk && boardNote && <p role="note" className="suzhan-board-note">{boardNote}</p>}
    {failed && <p role="note">取数失败，请检查输入或重试。</p>}
  </>;
  const board = <>{boardStatus}{boardGraphic}</>;
  const overview = <div className="suzhan-info-card">
    {infoRows.map(([label, value]) => <div className="suzhan-info-row" key={label}>
      <span>{label}</span><strong data-testid={`suzhan-info-${label}`}>{value}</strong>
    </div>)}
  </div>;
  const mansionTable = <>
    <h4>二十八宿分布</h4>
    {ready ? <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="suzhan-mansion-table"><thead><tr>
      <th>宿</th><th>距星</th><th>宿界宽</th><th>星曜（入宿度）</th>
    </tr></thead><tbody>{mansionFacts.map((row) => <tr key={row.name} data-suzhan-mansion={row.name}>
      <td>{row.name}</td><td>{row.ra === null ? "未取数" : row.ra.toFixed(2)}</td>
      <td>{row.width === null ? "未取数" : `${row.width.toFixed(2)}°`}</td>
      <td>{row.planetLines.length ? row.planetLines.join("、") : "星曜：无"}</td>
    </tr>)}</tbody></SharedTable> : <p className="suzhan-empty">二十八宿分布：未取数</p>}
  </>;
  const houses = <>
    <h4>宫宿</h4>
    {houseSuLines.length ? <div className="suzhan-line-list" data-testid="suzhan-house-su-lines">
      {houseSuLines.filter(Boolean).map((line, index) => <div key={`${index}_${line}`}
        className={line.startsWith("宫位：") || line.startsWith("二十八宿：") ? "is-head" : ""}>{line}</div>)}
    </div> : <p className="suzhan-empty">宫宿：未取数</p>}
  </>;
  const gods = <>
    <h4>吉凶（果老神煞）</h4>
    {guolaoGods?.ziGods ? <ul className="suzhan-gods-list">{ZI_BRANCHES.map((zi) => {
      const row = guolaoGods.ziGods?.[zi];
      const good = row?.goodGods || [], bad = row?.badGods || [], neutral = row?.neutralGods || [];
      return good.length || bad.length || neutral.length
        ? <li key={zi} data-suzhan-zigods={zi}>{zi}：吉 {good.join("、") || "无"}；凶 {bad.join("、") || "无"}；中 {neutral.join("、") || "无"}</li>
        : null;
    })}</ul> : <p className="suzhan-empty">未取数：果老神煞表未随附本盘。</p>}
  </>;
  const snapshot = <pre className="suzhan-snapshot" data-testid="suzhan-snapshot">{snapshotText || "未取数"}</pre>;

  if (!standalone) return <section className={`suzhan-panel ${className}`.trim()} aria-label="宿盘（宿占）">
    <details className="suzhan-embedded-options" open={!phone}>
      <summary>宿盘选项</summary><div>{optionControls}</div>
    </details>
    {phone && boardOk && <div className="suzhan-mobile-chart-actions">
      <ShadcnButton unstyled type="button" onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton>
    </div>}
    {boardStatus}
    <div className={`suzhan-embedded-viewport ${phone && zoomed ? "is-zoomed" : ""}`}
      role="region" aria-label="宿盘盘面，可横向查看" tabIndex={phone && zoomed ? 0 : undefined}>
      <div className="suzhan-embedded-canvas">{boardGraphic}</div>
    </div>
    <details className="suzhan-embedded-details" open={!phone}>
      <summary>宿盘资料</summary>
      {overview}{mansionTable}{houses}{gods}<h4>快照</h4>{snapshot}
    </details>
  </section>;

  return <section className={`suzhan-panel suzhan-workbench xy-workbench-frame ${className}`.trim()} aria-label="宿盘（宿占）">
    <TechniqueQuickFunctions kind="suzhan" label="宿盘" save hasResult={boardOk}
      actions={[{ label: "此刻起盘", onClick: plotNow, disabled: !currentBirth }]} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="宿盘" className="suzhan-workbench-grid"
      settings={<section data-workbench-settings="" className="suzhan-settings" aria-label="宿盘设置">
        <h3>宿盘设置</h3>
        <XQSideSection title="时间与地点" storageKey="suzhan.time-place">
          <div className="suzhan-settings-body">
            <strong>时间</strong>
            {currentBirth ? <>
              <DivinationTimeField label="宿盘" value={currentBirth} onCommit={updateMoment} step={step}
                onStepChange={updateStep} onShift={shiftMoment} onNow={plotNow} />
              <small>当地时间 · {currentBirth.zone}</small>
              <CivilTimeStepper label="宿盘" step={step} onStepChange={updateStep} onShift={shiftMoment} onNow={plotNow}
                onApply={() => { setTimeError(""); setRevision(value => value + 1); }} />
            </> : <p>缺少起盘时间。</p>}
            {timeError && <p role="alert">{timeError}</p>}
            <strong>地点</strong>
            <ShadcnButton unstyled type="button" className="suzhan-place" aria-label="选择地点" onClick={() => setPickerOpen(true)}>
              <span>{currentBirth?.cityName || "选择地点"}</span>
              <small>{currentBirth ? `${currentBirth.lon} · ${currentBirth.lat}` : "地点未设置"}</small>
            </ShadcnButton>
          </div>
        </XQSideSection>
        <XQSideSection title="宿盘选项" storageKey="suzhan.chart-options">
            <div className="xy-workbench-settings-grid suzhan-options-grid">
              <XQSelect ariaLabel="宿盘性别" value={currentBirth?.gender ?? -1} disabled={!currentBirth}
                options={[{ value: -1 as const, label: "未知" }, { value: 0 as const, label: "女" }, { value: 1 as const, label: "男" }]}
                onChange={updateGender} />
              {optionControls}
            </div>
        </XQSideSection>
      </section>}
      stage={<section className="suzhan-chart-stage" aria-label="宿盘盘面">
        {phone && boardOk && <div className="suzhan-mobile-chart-actions">
          <ShadcnButton unstyled type="button" onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton>
        </div>}
        <div className={`suzhan-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`}>
          <div className="suzhan-chart-canvas">{board}</div>
        </div>
      </section>}
      details={<section className="suzhan-inspector" aria-label="宿盘信息">
        <h3 data-inspector-title>宿盘信息</h3>
        <WorkbenchInfoTabs label="宿盘信息" value={infoTab} onChange={(value) => {
          setInfoTab(value); syncWorkspace({ suzhanInfoTab: value });
        }} items={[
          { value: "overview", label: "概览" },
          { value: "houses", label: "宫宿" },
          { value: "snapshot", label: "快照" },
        ]}>
          {infoTab === "overview" ? overview : infoTab === "houses" ? <>{houses}{mansionTable}{gods}</> : snapshot}
        </WorkbenchInfoTabs>
      </section>} />
    <SuZhanCaseArchive
      source={boardOk && currentBirth && bundle && snapshotText && !snapshotText.startsWith("快照生成失败")
        ? { birth: currentBirth, options, bundle, snapshot: snapshotText, planetDisplay } : null}
      sourceKey={JSON.stringify([requestKey, currentBirth?.cityName, planetDisplay, ascRaMode])}
      onLoad={({ birth: savedBirth, options: savedOptions }) => {
        const nextBirth = { ...savedBirth, cityName: savedBirth.cityName || "未命名地点" };
        const params = persistedParams(nextBirth, savedOptions);
        // 旧盘自定义岁差不能泄漏到未保存该口径的新事盘。
        const resettable = { siderealAyanamsa: savedOptions.siderealAyanamsa ?? "",
          userAyanT0: savedOptions.userAyanT0 ?? null, userAyanDeg: savedOptions.userAyanDeg ?? null };
        onRecalculate?.({ ...params, ...resettable, options: { ...params.options, ...resettable } });
        setTimeError(""); setWorkingBirth(nextBirth); setOptions(savedOptions); setRevision(value => value + 1);
      }} />
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={currentBirth?.date}
      initialCityName={currentBirth?.cityName || "当前坐标"} initialLatitude={coordinate(currentBirth?.lat, true)}
      initialLongitude={coordinate(currentBirth?.lon, false)} initialZone={currentBirth?.zone || "+08:00"}
      onCancel={() => setPickerOpen(false)} onConfirm={(location) => {
        setPickerOpen(false);
        if (!currentBirth) { setTimeError("请先设置起盘时间。"); return; }
        const next = { ...currentBirth, lat: location.latitude, lon: location.longitude,
          zone: location.zone, cityName: location.fullName || location.city };
        try {
          const params = persistedParams(next, options);
          setTimeError(""); setWorkingBirth(next); setRevision((value) => value + 1);
          onRecalculate?.(params);
        } catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
      }} />
  </section>;
}

function labelOfSu28Mode(mode: number): string {
  for (const group of SU28_GROUPS) {
    const hit = group.options.find((option) => Number(option.value) === mode);
    if (hit) return hit.label;
  }
  return `未声明宿制 ${mode}`;
}
