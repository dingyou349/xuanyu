import { CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { CnyibuDualPersonaWrapper } from "../divination/CnyibuDualPersonaWrapper";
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
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FieldSelect, SidebarSection } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { CityPickerModal } from "../../components/CityPickerModal";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { chartZoneCurrentCivil, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { SuzhanBoard } from "./SuzhanBoard";
import { SuZhanCaseArchive } from "./SuZhanCaseArchive";
import {
  loadSuzhanAscRaMode,
  normalizeAscRaMode,
  saveSuzhanAscRaMode,
  type AscRaMode,
} from "../../platform/suzhan/ascRaMode";
import {
  SUZHAN_DEFAULT_OPTIONS,
  suzhanCoordinate,
  type SuZhanBirth,
  type SuZhanChartOptions,
  type SuZhanOptions,
} from "../../platform/suzhan/adapters";
import {
  buildSuZhanInfoRows,
  labelOfSu28Mode,
  readInfoTab,
  readStep,
  type InfoTab,
  type SuZhanPanelProps,
  type SuZhanWorkbenchModel,
} from "./suZhanTypes";
import {
  SuZhanGuolaoGodsList,
  SuZhanHouseLines,
  SuZhanMansionTable,
  SuZhanOverviewCard,
  SuZhanProInspector,
} from "./SuZhanInfoSections";
import { SuZhanWorkbenchStage } from "./SuZhanWorkbenchStage";
import { SuZhanOptionControls } from "./SuZhanOptionControls";
import { useSuZhanChartData } from "./useSuZhanChartData";
import "./suzhan-panel.css";

export type {
  SuZhanMansionFact,
  SuZhanPanelProps,
  SuZhanWorkbenchModel,
  SuZhanWorkbenchSlots,
} from "./suZhanTypes";
export { SuZhanProInspector } from "./SuZhanInfoSections";

export function SuZhanPanel({
  birth,
  initialOptions,
  standalone = false,
  embeddedLayout = "legacy",
  onWorkbenchModelChange,
  renderStageFooter,
  renderWorkbench,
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
  const isWorkbenchEmbedded = Boolean(renderWorkbench) || embeddedLayout === "workbench";
  const [options, setOptions] = useState<SuZhanChartOptions>({
    ...SUZHAN_DEFAULT_OPTIONS,
    ascRaMode: loadSuzhanAscRaMode(),
    ...(initialOptions || {}),
  });
  const [workingBirth, setWorkingBirth] = useState<SuZhanBirth | null>(birth || null);
  const phone = useCompactViewport("(max-width: 767px)");
  const [zoomed, setZoomed] = useState(() => !standalone && !isWorkbenchEmbedded);
  const [boardScale, setBoardScale] = useState(1);
  const [lastBirthKey, setLastBirthKey] = useState(() => JSON.stringify([birth?.date, birth?.time, birth?.zone, birth?.lon, birth?.lat, birth?.cityName, birth?.gender]));
  const [lastOptionsKey, setLastOptionsKey] = useState(() => JSON.stringify([
    initialOptions?.szchart, initialOptions?.szshape, initialOptions?.doubingSu28, initialOptions?.houseStartMode,
    initialOptions?.hsys, initialOptions?.zodiacal, initialOptions?.siderealAyanamsa, initialOptions?.userAyanT0,
    initialOptions?.userAyanDeg, initialOptions?.ascRaMode, initialOptions?.after23NewDay, initialOptions?.lateZiHourUseNextDay,
  ]));
  const [revision, setRevision] = useState(0);
  const [step, setStep] = useState<AstroCivilStep>(() => readStep(initialStep));
  const [infoTab, setInfoTab] = useState<InfoTab>(() => readInfoTab(initialInfoTab));
  const [lastWorkspaceKey, setLastWorkspaceKey] = useState(() => JSON.stringify([initialInfoTab, initialStep]));
  const [timeError, setTimeError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const planetDisplay = suppliedPlanetDisplay ?? null;
  const chartDisplayMask = chartDisplay?.reduce((mask, flag) => mask | Number(flag || 0), 0) ?? 0;

  const externalBirthKey = JSON.stringify([birth?.date, birth?.time, birth?.zone, birth?.lon, birth?.lat, birth?.cityName, birth?.gender]);
  const externalOptionsKey = JSON.stringify([
    initialOptions?.szchart, initialOptions?.szshape, initialOptions?.doubingSu28, initialOptions?.houseStartMode,
    initialOptions?.hsys, initialOptions?.zodiacal, initialOptions?.siderealAyanamsa, initialOptions?.userAyanT0,
    initialOptions?.userAyanDeg, initialOptions?.ascRaMode, initialOptions?.after23NewDay, initialOptions?.lateZiHourUseNextDay,
  ]);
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

  const {
    bundle,
    requestKey,
    synced,
    failed,
    ready,
    boardOk,
    boardNote,
    ascRaMode,
    selectedChart,
    drawingChart,
    drawingFields,
    mansionFacts,
    snapshotText,
    houseSuLines,
    visibleStatus,
  } = useSuZhanChartData({
    currentBirth,
    options,
    revision,
    planetDisplay,
    chartDisplayMask,
  });

  useEffect(() => {
    if (!standalone) onEmbeddedSnapshotChange?.(ready && snapshotText && !/^(暂无数据|未取数|快照生成失败|计算暂未完成)/.test(snapshotText) ? snapshotText : null);
  }, [standalone, ready, snapshotText, onEmbeddedSnapshotChange]);

  useEffect(() => {
    if (!standalone) return undefined;
    if (!ready || !snapshotText || snapshotText.startsWith("暂无数据") || snapshotText.startsWith("未取数") || snapshotText.startsWith("快照生成失败") || snapshotText.startsWith("计算暂未完成")) {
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
    cityName: next.cityName, options: { ...nextOptions, suzhanGender: next.gender ?? -1, suzhanInfoTab: infoTab, suzhanStep: step },
  });
  const syncWorkspace = (patch: Record<string, string | number | boolean>) => onWorkspaceOptionsChange?.({
    szchart: Number(options.szchart), szshape: Number(options.szshape), doubingSu28: Number(options.doubingSu28),
    houseStartMode: Number(options.houseStartMode), ascRaMode, suzhanGender: currentBirth?.gender ?? -1,
    suzhanInfoTab: infoTab, suzhanStep: step, ...patch,
  });
  const updateStep = (value: AstroCivilStep) => { setStep(value); syncWorkspace({ suzhanStep: value }); };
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
      setTimeError(""); setWorkingBirth(next); onRecalculate?.(params);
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
    setOptions((current) => ({ ...current, ascRaMode: mode }));
    saveSuzhanAscRaMode(mode);
    syncWorkspace({ ascRaMode: mode });
  };
  const coordinate = (value: string | number | undefined, latitude: boolean): number | undefined => {
    if (value === undefined) return undefined;
    try { return suzhanCoordinate(value, latitude); } catch { return undefined; }
  };
  const infoRows = buildSuZhanInfoRows(currentBirth, options, ready, bundle);

  const optionControls = (
    <SuZhanOptionControls
      options={options}
      ascRaMode={ascRaMode}
      showAscRaMode={standalone || isWorkbenchEmbedded}
      onUpdateOptions={updateOptions}
      onUpdateAscRaMode={updateAscRaMode}
    />
  );
  const boardStatus = <p role="status" className="suzhan-status">{standalone && ready ? "" : visibleStatus}</p>;
  const boardGraphic = <>
    {boardOk && drawingChart && drawingFields && <SuzhanBoard chart={drawingChart} fields={drawingFields}
      szchart={Number(options.szchart)} szshape={Number(options.szshape)} chartDisplay={[chartDisplayMask]}
      planetDisplay={planetDisplay} size={size} fixedDrawSize={isWorkbenchEmbedded || (phone && (standalone || zoomed))} />}
    {!boardOk && boardNote && <p role="note" className="suzhan-board-note">{boardNote}</p>}
    {failed && <p role="note">计算暂未完成，请检查输入或重试。</p>}
  </>;
  const board = <>{boardStatus}{boardGraphic}</>;
  const overview = <SuZhanOverviewCard infoRows={infoRows} />;
  const mansionTable = <SuZhanMansionTable ready={ready} mansionFacts={mansionFacts} />;
  const houses = <SuZhanHouseLines houseSuLines={houseSuLines} />;
  const gods = <SuZhanGuolaoGodsList guolaoGods={guolaoGods} />;
  const snapshot = <pre className="suzhan-snapshot" data-testid="suzhan-snapshot">{snapshotText || "暂无数据"}</pre>;

  const updateOptionsRef = useRef(updateOptions);
  updateOptionsRef.current = updateOptions;
  const stableUpdateOptions = useCallback((patch: Partial<SuZhanOptions>) => {
    updateOptionsRef.current(patch);
  }, []);

  const workbenchModel = useMemo<SuZhanWorkbenchModel>(
    () => ({
      ready, loading: !synced && !failed && Boolean(currentBirth), failed, boardOk,
      statusText: visibleStatus, boardNote, mansionFacts, houseSuLines, snapshotText,
      options, updateOptions: stableUpdateOptions, selectedChart, currentBirth, infoRows, guolaoGods, zoomed, setZoomed,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, synced, failed, currentBirth, boardOk, visibleStatus, boardNote, mansionFacts, houseSuLines, snapshotText, options, stableUpdateOptions, selectedChart, guolaoGods, zoomed],
  );

  useEffect(() => {
    if (!onWorkbenchModelChange) return undefined;
    onWorkbenchModelChange(workbenchModel);
    return undefined;
  }, [onWorkbenchModelChange, workbenchModel]);

  useEffect(() => {
    if (!onWorkbenchModelChange) return undefined;
    return () => onWorkbenchModelChange(null);
  }, [onWorkbenchModelChange]);

  if (isWorkbenchEmbedded) {
    const stepScale = (delta: number) => setBoardScale((prev) => Math.max(0.8, Math.min(1.45, Math.round((prev + delta) * 100) / 100)));
    const workbenchStage = (
      <SuZhanWorkbenchStage
        className={className} optionControls={optionControls} boardOk={boardOk} boardStatus={boardStatus} boardGraphic={boardGraphic}
        phone={phone} zoomed={zoomed} onToggleZoom={() => setZoomed((value) => !value)}
        boardScale={boardScale} onStepScale={stepScale} onResetScale={() => setBoardScale(1)}
      />
    );
    if (renderWorkbench) {
      return renderWorkbench({ ...workbenchModel, stage: workbenchStage, inspector: <SuZhanProInspector model={workbenchModel} /> });
    }
    return <>{workbenchStage}{renderStageFooter?.(workbenchModel)}</>;
  }

  if (!standalone) {
    return (
      <section className={`suzhan-panel ${className}`.trim()} aria-label="宿盘（宿占）">
        <details className="suzhan-embedded-options" open={!phone}><summary>宿盘选项</summary><div>{optionControls}</div></details>
        {phone && boardOk && (
          <div className="suzhan-mobile-chart-actions">
            <ShadcnButton unstyled type="button" onClick={() => setZoomed((value) => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton>
          </div>
        )}
        {boardStatus}
        <div className={`suzhan-embedded-viewport ${phone && zoomed ? "is-zoomed" : ""}`}
          role="region" aria-label="宿盘盘面，可横向查看" tabIndex={phone && zoomed ? 0 : undefined}>
          <div className="suzhan-embedded-canvas">{boardGraphic}</div>
        </div>
        <details className="suzhan-embedded-details" open={!phone}>
          <summary>宿盘资料</summary>{overview}{mansionTable}{houses}{gods}<h4>快照</h4>{snapshot}
        </details>
      </section>
    );
  }

  const occupiedMansions = mansionFacts.filter((row) => row.planetLines.length > 0);
  const suzhanPlainResult = ready ? {
    title: occupiedMansions.length
      ? `入宿星曜分布于 ${occupiedMansions.length} 宿（${occupiedMansions.slice(0, 4).map((r) => r.name).join("、")}${occupiedMansions.length > 4 ? "等" : ""}）`
      : "二十八宿星盘已排成",
    subBadge: labelOfSu28Mode(Number(options.doubingSu28)),
    detailNote: infoRows.slice(0, 3).map(([k, v]) => `${k}：${v}`).join(" · "),
  } : undefined;

  return (
    <CnyibuDualPersonaWrapper kind="suzhan" title="宿盘（二十八宿占）" chart={selectedChart} result={suzhanPlainResult}
      getSummaryText={() => (snapshotText && !snapshotText.startsWith("快照生成失败") ? snapshotText : undefined)}>
      <section className={`suzhan-panel suzhan-workbench xy-workbench-frame ${className}`.trim()} aria-label="宿盘（宿占）">
        <TechniqueQuickFunctions kind="suzhan" label="宿盘" save hasResult={boardOk}
          actions={[{ label: "此刻起盘", onClick: plotNow, disabled: !currentBirth }]} />
        <ResponsiveWorkbench desktopColumns="standard" desktopFill title="宿盘" className="suzhan-workbench-grid"
          settings={<section data-workbench-settings="" className="suzhan-settings" aria-label="宿盘设置">
            <h3>宿盘设置</h3>
            <SidebarSection title="时间与地点" storageKey="suzhan.time-place">
              <div className="suzhan-settings-body">
                <strong>时间</strong>
                {currentBirth ? <>
                  <DivinationTimeField label="宿盘" value={currentBirth} onCommit={updateMoment} step={step}
                    onStepChange={updateStep} onShift={shiftMoment} onNow={plotNow} />
                  <small>当地时间 · {currentBirth.zone}</small>
                  <CivilTimeStepper label="宿盘" step={step} onStepChange={updateStep} onShift={shiftMoment} onNow={plotNow}
                    onApply={() => { setTimeError(""); setRevision((value) => value + 1); }} />
                </> : <p>缺少起盘时间。</p>}
                {timeError && <p role="alert">{timeError}</p>}
                <strong>地点</strong>
                <ShadcnButton unstyled type="button" className="suzhan-place" aria-label="选择地点" onClick={() => setPickerOpen(true)}>
                  <span>{currentBirth?.cityName || "选择地点"}</span>
                  <small>{currentBirth ? `${currentBirth.lon} · ${currentBirth.lat}` : "地点未设置"}</small>
                </ShadcnButton>
              </div>
            </SidebarSection>
            <SidebarSection title="宿盘选项" storageKey="suzhan.chart-options">
              <div className="xy-workbench-settings-grid suzhan-options-grid">
                <FieldSelect ariaLabel="宿盘性别" value={currentBirth?.gender ?? -1} disabled={!currentBirth}
                  options={[{ value: -1 as const, label: "未知" }, { value: 0 as const, label: "女" }, { value: 1 as const, label: "男" }]}
                  onChange={updateGender} />
                {optionControls}
              </div>
            </SidebarSection>
          </section>}
          stage={<section className="suzhan-chart-stage" aria-label="宿盘盘面">
            {phone && boardOk && <div className="suzhan-mobile-chart-actions">
              <ShadcnButton unstyled type="button" onClick={() => setZoomed((value) => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton>
            </div>}
            <div className={`suzhan-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`}>
              <div className="suzhan-chart-canvas">{board}</div>
            </div>
          </section>}
          details={<section className="suzhan-inspector" aria-label="宿盘信息">
            <h3 data-inspector-title>宿盘信息</h3>
            <WorkbenchInfoTabs label="宿盘信息" value={infoTab} onChange={(value) => {
              setInfoTab(value); syncWorkspace({ suzhanInfoTab: value });
            }} items={[{ value: "overview", label: "概览" }, { value: "houses", label: "宫宿" }, { value: "snapshot", label: "快照" }]}>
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
            setTimeError(""); setWorkingBirth(nextBirth); setOptions(savedOptions); setRevision((value) => value + 1);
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
      </section>
    </CnyibuDualPersonaWrapper>
  );
}
