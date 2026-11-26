import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TechniqueQuickFunctionsBar } from "./TechniqueQuickFunctions";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ArrowLeft, ChevronDown, PanelLeftOpen } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { ThemeId } from "../../theme";
import { AstroWheel } from "../../renderers/AstroWheel";
import {
  DISPLAY_COLOR_WITH_SIGN, DISPLAY_HOUSE_DEGREES, DISPLAY_INNER_TICKS, DISPLAY_OUTER_ASPECTS,
  DISPLAY_OUTER_TICKS, DISPLAY_SIGN_RULERS, DISPLAY_TEXT_FORWARD, DISPLAY_TRIPLICITY,
} from "../../renderers/astroSettings/chartDisplayStore";
import {
  AstroChartSettings, AstroChartSettingsActions, type AstroChartSettingsMode, type OpenAstroChartSettings,
} from "../../renderers/astroSettings/AstroChartSettings";
import { CLASSICAL_PARAM_SPEC, specByKey } from "../../renderers/astroClassical/classicalParamSpec.js";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { AstroInfoDeck } from "../../renderers/AstroInfoDeck";
import { setDeckAspectChart } from "../../renderers/deck/astroAspectSource";
import {
  AstroSettingsSidebar,
  type AstroSettings,
} from "../../renderers/AstroSettingsSidebar";
import { AstroMobileDataDeck, hasAstroDataPoint } from "./AstroMobileDataDeck";
import {AstroOriginalRelationsPanel} from "./AstroOriginalRelationsPanel";
import {AstroOriginalSurroundPanel} from "./AstroOriginalSurroundPanel";
import { AstroNotePanel } from "./AstroNotePanel";
import { XQDrawer } from "../xq-ui";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { AstroMobileWorkbench, type MobileAstroView } from "./AstroMobileWorkbench";
import { WorkbenchLayout } from "../workbench/WorkbenchLayout";
import type { RelativeOrbSettings } from "../../platform/relative/relativeOrbSession";

export interface AstroResultStudioProps {
  chart: Chart;
  theme?: ThemeId;
  astroSettings: AstroSettings;
  setAstroSettings: React.Dispatch<React.SetStateAction<AstroSettings>>;
  showMobileSettingsDrawer: boolean;
  setShowMobileSettingsDrawer: (show: boolean) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string, updatedKind?: string) => void;
  calculating?: boolean;
  onOpenMulti?: (settings?: RelativeOrbSettings) => void;
  onOpenDirection?: (technique?: string) => void;
  onOpenAi?: () => void;
  astroWorkspaceDims: {
    panelHeight: number;
    wheelSize: number;
    wheelWidth: number;
  };
  shown: any[];
  planetSymbols: Record<string, string>;
  names: Record<string, string>;
  detailsHeader?: React.ReactNode;
}

const MOBILE_VIEW_SESSION_KEY = "horosa.astro.mobileView";
type NatalRequestParams = Omit<Chart["params"], "options"> & { options?: Record<string, unknown> };

function readSessionChoice<T extends string>(key: string, choices: readonly T[], fallback: T): T {
  try {
    const saved = sessionStorage.getItem(key);
    if (saved && choices.includes(saved as T)) return saved as T;
  } catch { /* storage is optional */ }
  return fallback;
}

function saveSessionChoice(key: string, value: string): void {
  try { sessionStorage.setItem(key, value); } catch { /* keep the in-memory selection */ }
}

export function AstroResultStudio({
  chart,
  theme,
  astroSettings,
  setAstroSettings,
  showMobileSettingsDrawer,
  setShowMobileSettingsDrawer,
  onRecalculate,
  calculating,
  onOpenMulti,
  onOpenDirection,
  onOpenAi,
  astroWorkspaceDims,
  shown,
  planetSymbols,
  names,
  detailsHeader,
}: AstroResultStudioProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [chartSettingsMode, setChartSettingsMode] = useState<AstroChartSettingsMode | null>(null);
  const chartSettingsTrigger = useRef<HTMLElement | null>(null);
  const openChartSettings: OpenAstroChartSettings = (mode, trigger) => {
    chartSettingsTrigger.current = trigger;
    setChartSettingsMode(mode);
  };
  const [pendingClassical, setPendingClassical] = useState<{ chart: Chart; params: NatalRequestParams } | null>(null);
  useEffect(() => { if (!calculating) setPendingClassical(null); }, [calculating]);
  const params = pendingClassical?.chart === chart ? pendingClassical.params : chart.params;
  const plain = { ...params.options, ...params } as Record<string, unknown>;
  const classicalValues = Object.fromEntries(CLASSICAL_PARAM_SPEC.filter((spec) => spec.send !== "never").map((spec) => {
    const value = plain[spec.backendKey ?? spec.key] ?? plain[spec.key] ?? spec.default;
    return [spec.key, spec.defaultAliases?.includes(value) ? spec.default : value];
  }));
  classicalValues.customTermsDay = plain.customTermsDay;
  classicalValues.customTermsNight = plain.customTermsNight;

  function applyClassical(patch: Record<string, unknown>) {
    if (!onRecalculate) return;
    const next = { ...params, ...patch, options: { ...params.options, ...patch } };
    setPendingClassical({ chart, params: next });
    onRecalculate(next);
  }

  function changeClassical(key: string, value: string | number) {
    const spec = specByKey(key);
    if (spec?.send !== "nonDefault") return;
    const backendKey = spec.backendKey || key;
    const patch: Record<string, unknown> = { [backendKey]: value };
    if (backendKey !== key && plain[key] !== undefined) patch[key] = undefined;
    applyClassical(patch);
  }

  const { flags, aspects } = useAstroChartDisplay();
  const classicRing = astroSettings.ringStyle === "original" || astroSettings.ringStyle === "double";
  const colorWithSign = flags.includes(DISPLAY_COLOR_WITH_SIGN);
  const wheelOptions = {
    ...astroSettings,
    showCuspDegrees: astroSettings.showHouses && flags.includes(DISPLAY_HOUSE_DEGREES),
    outerDegreeTicks: flags.includes(DISPLAY_OUTER_TICKS),
    innerDegreeTicks: astroSettings.showPlanets && flags.includes(DISPLAY_INNER_TICKS),
    boundsColorWithSign: colorWithSign,
    referencePointStyle: { colorWithSign, textForward: flags.includes(DISPLAY_TEXT_FORWARD) },
    zodiacBandRulers: classicRing && flags.includes(DISPLAY_SIGN_RULERS),
    zodiacBandTriplicity: classicRing && flags.includes(DISPLAY_TRIPLICITY),
    aspectSelection: { enabled: aspects, includeOuter: flags.includes(DISPLAY_OUTER_ASPECTS) },
  };
  const [mobileAstroView, setMobileAstroView] = useState<MobileAstroView>(() =>
    readSessionChoice(MOBILE_VIEW_SESSION_KEY, ["wheel_deck", "data_focus", "pc_classic", "more"], "wheel_deck"));
  const selectMobileView = (value: MobileAstroView) => {
    setMobileAstroView(value);
    saveSessionChoice(MOBILE_VIEW_SESSION_KEY, value);
  };
  const [selectedPlanetName, setSelectedPlanetName] = useState<string | null>(null);
  const [reading, setReading] = useState<{ chart: Chart; id: string } | null>(null);
  const readingTrigger = useRef<HTMLElement | SVGElement | null>(null);
  const readingId = reading?.chart === chart ? reading.id : null;
  const openReading = (id: string, trigger: HTMLElement | SVGElement) => {
    if (!hasAstroDataPoint(chart, id)) return false;
    readingTrigger.current = trigger;
    setSelectedPlanetName(id);
    setReading({ chart, id });
    return true;
  };
  const closeReading = () => {
    setReading(null);
    setSelectedPlanetName((selected) => selected === readingId ? null : selected);
    readingTrigger.current?.focus({ preventScroll: true });
    readingTrigger.current = null;
  };

  // 「相位」页签（DeckAspectsTab）的原生取数面：InfoDeck 只把 normalAsp 摊平后传入，
  // 无法还原 标准/立即/星座 三张表与 chart.antiscias 的分桶形状，故把当前盘（引用）发布到
  // 轻量外部 store 供该页签订阅 —— 只传引用，不复制、不重算、不落盘。
  useEffect(() => {
    setDeckAspectChart(chart);
  }, [chart]);

  const [notesOpen, setNotesOpen] = useState(false);
  const settingsTrigger = useRef<HTMLElement | undefined>(undefined);
  const openSettings = (trigger?: HTMLElement) => {
    settingsTrigger.current = trigger;
    setShowMobileSettingsDrawer(true);
  };
  const restoreSettingsFocus = () => {
    const trigger = settingsTrigger.current;
    settingsTrigger.current = undefined;
    return trigger?.isConnected ? trigger : null;
  };
  // Same destinations and order as reference AstroChartMain.renderBottomQuickDock.
  const quickActions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [
    { label: "主限", onClick: () => onOpenDirection?.("primarydirect"), disabled: !onOpenDirection },
    { label: "法达", onClick: () => onOpenDirection?.("firdaria"), disabled: !onOpenDirection },
    { label: "小限", onClick: () => onOpenDirection?.("profection"), disabled: !onOpenDirection },
    { label: "产前朔望", onClick: () => onOpenDirection?.("prenatalsyzygy"), disabled: !onOpenDirection },
    { label: "返照", onClick: () => onOpenDirection?.("solarreturn"), disabled: !onOpenDirection },
    { label: "合盘", onClick: () => onOpenMulti?.(astroSettings), disabled: !onOpenMulti },
    { label: "星运", onClick: () => onOpenDirection?.(), disabled: !onOpenDirection },
    { label: "笔记", onClick: () => setNotesOpen(true) },
    { label: "AI助手", onClick: () => onOpenAi?.(), disabled: !onOpenAi },
  ];

  return (
    <div className="pc-astro-container">
      <TechniqueQuickFunctionsBar label="占星" className="astro-quick-functions" buttonClassName="astro-quick-function"
        actions={quickActions.map(action => ({ ...action,
          dialog: action.label === "笔记", expanded: action.label === "笔记" ? notesOpen : undefined }))} />

      <div className="astro-workspace-pane">
        {phone ? (
        <AstroMobileWorkbench chart={chart} theme={theme} settings={astroSettings} setSettings={setAstroSettings}
          settingsOpen={showMobileSettingsDrawer} onSettingsOpenChange={(open) => open ? openSettings() : setShowMobileSettingsDrawer(false)}
          settingsFinalFocus={restoreSettingsFocus}
          wheelSettings={wheelOptions} onOpenChartSettings={openChartSettings}
          onRecalculate={onRecalculate} onOpenMulti={onOpenMulti} shown={shown} planetSymbols={planetSymbols}
          names={names} selectedPlanetName={selectedPlanetName} onSelectPlanet={setSelectedPlanetName}
          view={mobileAstroView} onViewChange={selectMobileView} detailsHeader={detailsHeader} />
        ) : (
        <WorkbenchLayout columns="standard"
          className={`pc-astro-workspace-grid astro-mobile-mode-${mobileAstroView}`}
          style={
            {
              "--dynamic-panel-height": `${astroWorkspaceDims.panelHeight}px`,
              "--dynamic-wheel-size": `${astroWorkspaceDims.wheelSize}px`,
              "--dynamic-wheel-width": `${astroWorkspaceDims.wheelWidth}px`,
            } as React.CSSProperties
          }
        >
          {/* Left Column: Parameter & Astrolabe Settings Sidebar (Desktop Only; Mobile uses Bottom Sheet Drawer) */}
          <aside className="pc-astro-settings-stage">
            <AstroSettingsSidebar
              chartData={chart}
              onRecalculate={onRecalculate}
              settings={astroSettings}
              onOpenChartSettings={openChartSettings}
              onUpdateSettings={(next) => {
                if (next.mode === "multi" && onOpenMulti) { onOpenMulti(next); return; }
                setAstroSettings(next);
              }}
            />
          </aside>

          {/* Center Column: Precision Astro Wheel Stage */}
          <div className="pc-astro-wheel-stage">
            <AstroWheel
              chartData={chart}
              theme={theme}
              settings={wheelOptions}
              natalPresentation
              panZoomEnabled
              toolbarActions={<>
                <ShadcnButton type="button" size="icon-sm" variant="outline" className="astro-compact-parameter-trigger"
                  aria-label="命盘设置抽屉" aria-haspopup="dialog" title="命盘参数"
                  onClick={(event) => openSettings(event.currentTarget)}>
                  <PanelLeftOpen aria-hidden="true" />
                </ShadcnButton>
                <AstroChartSettingsActions onOpen={openChartSettings} />
              </>}
              selectedId={selectedPlanetName}
              onSelectObject={(obj, trigger) => {
                const id = obj?.id || obj?.name;
                if (!id) return false;
                if (openReading(id, trigger)) return true;
                setSelectedPlanetName((prev) => (prev === id ? null : id));
                return false;
              }}
            />
          </div>

          {/* Right Side: Full PC-Style Information Deck */}
          <aside className="pc-astro-info-stage">
            {readingId && <Card as="section" variant="default" className="xy-workbench-side h-full min-h-0 min-w-0 gap-0 rounded-lg py-0" aria-label="星曜判读"
              onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); closeReading(); } }}>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-xy-border px-3 py-2.5">
                <h3 className="m-0 text-base font-semibold">星曜判读</h3>
                <ShadcnButton size="sm" variant="ghost" aria-label="关闭星曜判读" type="button"
                  onClick={closeReading}><ArrowLeft data-icon="inline-start" aria-hidden="true" />返回资料</ShadcnButton>
              </div>
              <div key={readingId} className="astro-natal-deck-scroll">
                <AstroMobileDataDeck focusedPlanetId={readingId} chartData={chart} settings={astroSettings} />
              </div>
            </Card>}
            <div className="flex min-h-0 min-w-0 flex-1" hidden={Boolean(readingId)}>
              <AstroInfoDeck chartData={chart} settings={astroSettings} natalLayout footer={
                <details className="astro-extra-tools group">
                  <summary>更多资料与快捷功能<ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" /></summary>
                  <div className="astro-extra-tools-content">
      {/* ── 移动端专属视图分段导航栏 (桌面端隐藏，消除移动端双甲板重复堆叠) ──
          三个视图只描述「本命工作台」的内部排布；切到推运/合盘技法后不再冒充页签，
          只保留命盘设置入口（技法舞台不共用这套分段）。 */}
      {!phone && (
        <div className="horosa-mobile-workbench-tabs astro-mobile-workbench-tabs">
          <RadioGroup aria-label="占星移动端视图切换" value={mobileAstroView}
            onValueChange={(value) => selectMobileView(value as MobileAstroView)}
            style={{ display: "flex", flex: "1 1 auto" }}>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            value="wheel_deck"
            className={`horosa-mobile-seg-btn ${mobileAstroView === "wheel_deck" ? "is-active" : ""}`}
          >
             星盘与速查
          </RadioGroupItem>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            value="data_focus"
            className={`horosa-mobile-seg-btn ${mobileAstroView === "data_focus" ? "is-active" : ""}`}
          >
             深度数据表
          </RadioGroupItem>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            value="pc_classic"
            className={`horosa-mobile-seg-btn ${mobileAstroView === "pc_classic" ? "is-active" : ""}`}
          >
             原典甲板
          </RadioGroupItem>
          </RadioGroup>
          <ShadcnButton unstyled
            type="button"
            className="horosa-mobile-seg-btn"
            onClick={() => openSettings()}
          >
            命盘设置
          </ShadcnButton>
        </div>
      )}
      {/* Quick Planetary Telemetry Ribbon (移动端单行横滑点选，桌面端网格) —— 本命星曜专有 */}
      {!phone && (
        <div className="planet-telemetry-ribbon" role="region" aria-label="核心行星黄经">
          {shown.map((p) => {
            const sym = planetSymbols[p.name] || "✦";
            const isSelected = selectedPlanetName === p.name;
            return (
              <ShadcnButton unstyled
                type="button"
                key={p.name}
                className={`planet-row-card ${isSelected ? "is-selected-planet" : ""}`}
                onClick={() => setSelectedPlanetName((prev) => (prev === p.name ? null : p.name))}
                aria-pressed={isSelected}
                title="点击聚焦查看该星曜宫位与度数"
              >
                <span>
                  <strong style={{ color: "var(--gold-primary)", marginRight: 5, fontFamily: "var(--font-sans)", fontWeight: 700 }}>{sym}</strong>
                  {names[p.name] || p.name}
                  {p.movedir === "Retrograde" ? " ℞" : ""}
                  {p.house ? (
                    <small style={{ color: "var(--text-muted)", marginLeft: 6 }}>
                      第{String(p.house).replace(/[^0-9]/g, "") || p.house}宫
                    </small>
                  ) : null}
                </span>
                <strong>{p.longitude!.toFixed(2)}°</strong>
              </ShadcnButton>
            );
          })}
        </div>
      )}

      {/* ── 爱占星式微型多维数据分栏面板 (AstroMobileDataDeck · 移动端主力数据甲板，PC端自动隐藏防重复) ──
          这是本命盘的数据甲板；技法舞台上不重复堆叠本命读数。 */}
      {!phone && (
        <div
          className={`mobile-astro-breakdown-container ${mobileAstroView === "pc_classic" ? "horosa-mobile-pane-hidden" : ""}`}
          style={{ width: "100%", marginTop: 12 }}
        >
          <AstroMobileDataDeck chartData={chart} settings={astroSettings} />
        </div>
      )}
      {!phone && <AstroOriginalRelationsPanel chart={chart} />}
      {!phone && <AstroOriginalSurroundPanel chart={chart} />}

                  <AstroNotePanel chart={chart} />
                  </div>
                </details>
              } />
            </div>
          </aside>
        </WorkbenchLayout>
        )}
      </div>

      {/* Mobile Settings Drawer */}
      {!phone && <XQDrawer
        open={showMobileSettingsDrawer}
        onClose={() => setShowMobileSettingsDrawer(false)}
        finalFocus={restoreSettingsFocus}
        title="命盘参数设置"
        aria-label="命盘参数设置抽屉"
        className="xy-workbench-side"
      >
        <AstroSettingsSidebar
          chartData={chart}
          onRecalculate={(updatedParams, updatedName) => {
            onRecalculate?.(updatedParams, updatedName);
          }}
          settings={astroSettings}
          onUpdateSettings={(next) => {
            if (next.mode === "multi" && onOpenMulti) { onOpenMulti(next); return; }
            setAstroSettings(next);
          }}
          isDrawerMode={true}
          onCloseDrawer={() => setShowMobileSettingsDrawer(false)}
          onOpenChartSettings={openChartSettings}
        />
      </XQDrawer>}

      <AstroChartSettings mode={chartSettingsMode} onClose={() => setChartSettingsMode(null)}
        finalFocus={() => chartSettingsTrigger.current?.isConnected ? chartSettingsTrigger.current : null}
        values={onRecalculate ? classicalValues : undefined} onClassicalChange={onRecalculate ? changeClassical : undefined}
        onTermsSaved={onRecalculate ? (table) => applyClassical({
          termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night,
        }) : undefined} />
      <XQDrawer open={notesOpen} onClose={() => setNotesOpen(false)} title="命盘批注" aria-label="命盘批注">
        <AstroNotePanel chart={chart} mode="memo" />
      </XQDrawer>
    </div>
  );
}
