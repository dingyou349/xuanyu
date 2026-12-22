import "@/styles/modules/metaphysics/metaphysics-fengshui.css";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import {
  useCallback, useContext, useMemo, useRef, useState,
  type ChangeEvent, type MouseEvent, type ReactNode,
} from "react";
import type { Chart } from "../../types";
import type { MarkerItem } from "./luopanConstants";
import { LuoPanToolbar } from "./LuoPanToolbar";
import { LuoPanSidebar } from "./LuoPanSidebar";
import { LuoPanStage } from "./LuoPanStage";
import { LuoPanReport } from "./LuoPanReport";
import { LuoPanBottomDock } from "./LuoPanBottomDock";
import { buildFloorplanMarker, exportFloorPlanPng, exportFloorPlanSvg } from "./floorplanExport";
import { FengshuiThreeSchoolsPanel } from "./FengshuiThreeSchoolsPanel";
import { FengshuiRemainderSchoolsPanel } from "./FengshuiRemainderSchoolsPanel";
import { FengshuiEngineWorkspacePanel, LIQI_SCHOOLS } from "../FengshuiEngineWorkspacePanel";
import { RadioSegmentedControl } from "../../components/ui/segmented-control";
import { ToastNotice } from "../../components/shared/ToastHost";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { haptic } from "../../mobile/mobileHaptics";
import { buildLuopanPlainModel, type FengshuiWorkspaceMode } from "./luopanPlainInsights";
import "./fengshui-p4.css";
import "@/styles/modules/metaphysics/metaphysics-ios27.css";

type ThreeSchool = "bazhai" | "daxuankong" | "shuifa";
type SchoolsSubView = "luopan20" | "three" | "remainder";
type CanvasSubView = "naqi" | "annotate";

export const FENGSHUI_WORKSPACE_MODES: ReadonlyArray<{ id: FengshuiWorkspaceMode; label: string }> = [
  { id: "canvas", label: "户型纳气画布" },
  { id: "schools", label: "二十派罗盘理气" },
];

/**
 * 风水页总入口（两模式架构）：
 * 1. 「户型纳气画布」：纳气盘法 / 八卦阳宅法完整画布，并可切换轻量方位标注；
 * 2. 「二十派罗盘理气」：交互式综合罗经与全部二十门理气派，同时保留三派详盘与诸派参数专盘。
 */
export function LuoPanDial({ chart }: { chart?: Chart } = {}): ReactNode {
  const [workspaceMode, setWorkspaceMode] = useState<FengshuiWorkspaceMode>("canvas");
  const [canvasSubView, setCanvasSubView] = useState<CanvasSubView>("naqi");
  const [schoolsSubView, setSchoolsSubView] = useState<SchoolsSubView>("luopan20");
  const [geometrySettingsOpen, setGeometrySettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "success" | "danger" } | null>(null);
  const phone = useCompactViewport("(max-width: 767px)");
  const techniqueVisible = useContext(TechniqueVisibility);

  const lastCanvasSchoolRef = useRef<"naqi" | "bagua">("naqi");
  const lastLiqiSchoolRef = useRef<string>("luopan");
  const [engineSchoolRequest, setEngineSchoolRequest] = useState<string | null>(null);
  const [remainderSchoolRequest, setRemainderSchoolRequest] = useState<string | null>(null);
  const [threeSchoolRequest, setThreeSchoolRequest] = useState<ThreeSchool | null>(null);

  const handleModeChange = useCallback((nextMode: FengshuiWorkspaceMode) => {
    haptic("selection");
    setWorkspaceMode(nextMode);
    if (nextMode === "canvas") {
      setCanvasSubView("naqi");
      setEngineSchoolRequest(lastCanvasSchoolRef.current);
    } else {
      setSchoolsSubView("luopan20");
      setEngineSchoolRequest(lastLiqiSchoolRef.current);
    }
  }, []);

  const handleEngineSchoolActive = useCallback((school: string) => {
    if (school === "naqi" || school === "bagua") {
      lastCanvasSchoolRef.current = school;
      setWorkspaceMode("canvas");
      setCanvasSubView("naqi");
    } else if (LIQI_SCHOOLS.includes(school)) {
      lastLiqiSchoolRef.current = school;
      setWorkspaceMode("schools");
      setSchoolsSubView("luopan20");
    }
  }, []);

  const openWorkspace = useCallback((mode: FengshuiWorkspaceMode, school?: string) => {
    haptic("selection");
    setWorkspaceMode(mode);
    if (mode === "canvas") {
      setCanvasSubView("naqi");
      const target = school === "bagua" ? "bagua" : "naqi";
      lastCanvasSchoolRef.current = target;
      setEngineSchoolRequest(target);
      return;
    }
    setSchoolsSubView("luopan20");
    const target = school && LIQI_SCHOOLS.includes(school) ? school : lastLiqiSchoolRef.current;
    lastLiqiSchoolRef.current = target;
    setEngineSchoolRequest(target);
  }, []);

  // ── 轻量户型方位标注视图（归属「户型纳气画布」内可选子视图）──
  const [leftTab, setLeftTab] = useState<"base" | "naqi_rules">("base");
  const [centerTab, setCenterTab] = useState<"canvas" | "report">("canvas");
  const [unitDoorNorth, setUnitDoorNorth] = useState<string>("");
  const [entryDoorAngle, setEntryDoorAngle] = useState<string>("");
  const [markerType, setMarkerType] = useState<string>("door_qi");
  const [scale, setScale] = useState<number>(100);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [customFloorPlanImg, setCustomFloorPlanImg] = useState<string | null>(null);
  const [activeToolMode, setActiveToolMode] = useState<"normal" | "door" | "place">("normal");
  const [markerX, setMarkerX] = useState("");
  const [markerY, setMarkerY] = useState("");
  const coordinatesValid = markerX.trim() !== "" && markerY.trim() !== "" &&
    Number.isFinite(Number(markerX)) && Number.isFinite(Number(markerY)) &&
    Number(markerX) >= 0 && Number(markerX) <= 340 && Number(markerY) >= 0 && Number(markerY) <= 340;

  const center = 170;
  const [markers, setMarkers] = useState<MarkerItem[]>([]);
  const hasFloorPlan = customFloorPlanImg !== null;

  const handleAddMarker = (targetX?: number, targetY?: number, isDoor = false) => {
    if (!customFloorPlanImg) return;
    if (typeof targetX !== "number" || typeof targetY !== "number") {
      setActiveToolMode(isDoor ? "door" : "place");
      return;
    }
    const newMarker = buildFloorplanMarker(
      `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      isDoor ? "door_qi" : markerType,
      targetX,
      targetY,
      center,
      isDoor,
    );
    setMarkers((prev) => [...prev, newMarker]);
  };

  const handleClearMarkers = () => setMarkers([]);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) setCustomFloorPlanImg(String(ev.target.result));
    };
    reader.readAsDataURL(file);
  };

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!customFloorPlanImg || activeToolMode === "normal") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scaleFactor = 340 / rect.width;
    handleAddMarker(Math.round((e.clientX - rect.left) * scaleFactor), Math.round((e.clientY - rect.top) * scaleFactor), activeToolMode === "door");
    setActiveToolMode("normal");
  };

  const handleExportPng = () => { if (svgRef.current) exportFloorPlanPng(svgRef.current, markers, setToast); };
  const handleExportSvg = () => { if (svgRef.current) exportFloorPlanSvg(svgRef.current, markers, setToast); };

  const openNaqiCanvas = useCallback(() => {
    setWorkspaceMode("canvas");
    setCanvasSubView("naqi");
    setEngineSchoolRequest("naqi");
  }, []);

  const isAnnotationActive = workspaceMode === "canvas" && canvasSubView === "annotate";
  const isMainEngineVisible =
    (workspaceMode === "canvas" && canvasSubView === "naqi") ||
    (workspaceMode === "schools" && schoolsSubView === "luopan20");
  const isThreeVisible = workspaceMode === "schools" && schoolsSubView === "three";
  const isRemainderVisible = workspaceMode === "schools" && schoolsSubView === "remainder";

  const activeModeMeta = FENGSHUI_WORKSPACE_MODES.find((m) => m.id === workspaceMode) ?? FENGSHUI_WORKSPACE_MODES[0];

  const luopanPlainModel = useMemo(
    () =>
      buildLuopanPlainModel({
        workspaceMode,
        hasFloorPlan,
        markerCount: markers.length,
        entryDoorAngle,
        unitDoorNorth,
        annotationActive: isAnnotationActive,
      }),
    [workspaceMode, hasFloorPlan, markers.length, entryDoorAngle, unitDoorNorth, isAnnotationActive],
  );

  const geometryBanner = <div className="fengshui-legacy-banner" role="note">
    <div>
      <strong>户型方位标注（轻量几何）</strong>
      <p>仅按你上传的底图与点击坐标标注八卦方位；<b>不提供吉凶评级与判词</b>。
        完整纳气评分、龙虎灶台与破局危害请返回「户型纳气画布」主盘。</p>
    </div>
    <ShadcnButton variant="default" size="xs" type="button" className="fengshui-pill-btn highlight" onClick={openNaqiCanvas}>返回纳气主画布</ShadcnButton>
  </div>;
  const geometryToolbar = <LuoPanToolbar
    customFloorPlanImg={customFloorPlanImg} hasFloorPlan={hasFloorPlan} fileInputRef={fileInputRef}
    activeToolMode={activeToolMode} setActiveToolMode={setActiveToolMode} handleAddMarker={handleAddMarker}
    setMarkers={setMarkers} handleClearMarkers={handleClearMarkers} handleExportPng={handleExportPng}
    onOpenEngine={openNaqiCanvas} />;
  const geometrySidebar = <LuoPanSidebar
    leftTab={leftTab} setLeftTab={setLeftTab} hasFloorPlan={hasFloorPlan}
    setHasFloorPlan={(v: boolean) => { if (v) fileInputRef.current?.click(); }}
    setMarkers={setMarkers} unitDoorNorth={unitDoorNorth} setUnitDoorNorth={setUnitDoorNorth}
    entryDoorAngle={entryDoorAngle} setEntryDoorAngle={setEntryDoorAngle} markerType={markerType}
    setMarkerType={setMarkerType} handleAddMarker={() => { handleAddMarker(); if (phone) setGeometrySettingsOpen(false); }}
    handleClearMarkers={handleClearMarkers} handleExportPng={handleExportPng} handleExportSvg={handleExportSvg}
    onOpenEngine={openNaqiCanvas} />;
  const geometryReport = <LuoPanReport markers={markers} entryDoorAngle={entryDoorAngle}
    unitDoorNorth={unitDoorNorth} center={center} onOpenEngine={openNaqiCanvas} />;
  const geometryStage = <main className="fengshui-stage-area" aria-label="标注画布">
    {phone && <>
      <p className="fengshui-geometry-note">户型方位标注仅显示坐标方位，不提供吉凶判词。</p>
      <div className="fengshui-geometry-actions" role="toolbar" aria-label="标注画布操作">
        <ShadcnButton variant="outline" size="xs" type="button" onClick={() => fileInputRef.current?.click()}>{hasFloorPlan ? "更换户型图" : "上传户型图"}</ShadcnButton>
        <ShadcnButton variant={activeToolMode === "place" ? "default" : "outline"} size="xs" type="button" disabled={!hasFloorPlan} aria-pressed={activeToolMode === "place"}
          onClick={() => setActiveToolMode((mode) => mode === "place" ? "normal" : "place")}>放置标记</ShadcnButton>
        <ShadcnButton variant={activeToolMode === "door" ? "default" : "outline"} size="xs" type="button" disabled={!hasFloorPlan} aria-pressed={activeToolMode === "door"}
          onClick={() => setActiveToolMode((mode) => mode === "door" ? "normal" : "door")}>画入户门</ShadcnButton>
        <ShadcnButton variant="outline" size="xs" type="button" disabled={!markers.length} onClick={() => setMarkers((prev) => prev.slice(0, -1))}>撤销</ShadcnButton>
      </div>
      {activeToolMode !== "normal" && <p className="fengshui-geometry-mode" role="status">{activeToolMode === "door" ? "请点按画布放置入户门" : "请点按画布放置标记"}</p>}
    </>}
    {activeToolMode !== "normal" && <form aria-label="按坐标放置标记" style={{ display: "flex", alignItems: "end", flexWrap: "wrap", gap: 6, margin: "6px 0" }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasFloorPlan || !coordinatesValid) return;
        handleAddMarker(Number(markerX), Number(markerY), activeToolMode === "door");
        setActiveToolMode("normal");
        setMarkerX(""); setMarkerY("");
      }}>
      <span>从左上角起（0–340）</span>
      <label>横向 <ShadcnInput type="number" min={0} max={340} step="any" aria-label="画布横向坐标" value={markerX} onChange={(event) => setMarkerX(event.target.value)} style={{ width: 80 }} /></label>
      <label>纵向 <ShadcnInput type="number" min={0} max={340} step="any" aria-label="画布纵向坐标" value={markerY} onChange={(event) => setMarkerY(event.target.value)} style={{ width: 80 }} /></label>
      <ShadcnButton variant="default" size="xs" type="submit" className="pd-btn" disabled={!hasFloorPlan || !coordinatesValid}>按坐标放置</ShadcnButton>
    </form>}
    <LuoPanStage scale={scale} setScale={setScale} centerTab={centerTab} setCenterTab={setCenterTab}
      hideTabs={phone} svgRef={svgRef} customFloorPlanImg={customFloorPlanImg} activeToolMode={activeToolMode}
      handleSvgClick={handleSvgClick} markers={markers} />
    {!phone && centerTab === "report" && geometryReport}
  </main>;

  return (
    <section className="xuanyu-fengshui-super-container" aria-label="风水工作台" data-chart-kind={chart?.kind || "fengshui"}>
      <ToastNotice message={toast?.text ?? ""} tone={toast?.tone ?? "danger"} onConsumed={() => setToast(null)} />
      <DualPersonaStudioFrame
        studio="fengshui"
        title="风水罗盘"
        testId="fengshui-dual-studio"
        guideSummary={luopanPlainModel.guideLine}
        guideTone={isAnnotationActive ? "caution" : "neutral"}
        commandCenter={
          <span className="text-xs text-xy-text-secondary">
            {activeModeMeta.label}
          </span>
        }
        getSummaryText={() =>
          [
            `【风水罗盘】当前模式：${activeModeMeta.label}`,
            isAnnotationActive
              ? `户型图：${hasFloorPlan ? "已上传" : "未上传"} · 已标注 ${markers.length} 处 · 入户角 ${entryDoorAngle || "未填"} · 单元门正北 ${unitDoorNorth || "未填"}`
              : "各理气派与户型纳气结果以当前盘面实测为准。",
          ].join("\n")
        }
        aiPrompt={luopanPlainModel.aiPrompts[0]?.prompt}
        plainDeck={({ setViewMode }) => (
          <StudioPlainInsightDeck
            model={luopanPlainModel}
            onSwitchToPro={() => setViewMode("pro")}
            onPrimaryAction={isAnnotationActive ? openNaqiCanvas : undefined}
            testId="fengshui-plain-deck"
          />
        )}
      >
      <div className="fengshui-mode-bar" role="region" aria-label="风水模式切换">
        <RadioSegmentedControl<FengshuiWorkspaceMode>
          ariaLabel="风水工作模式"
          value={workspaceMode}
          options={FENGSHUI_WORKSPACE_MODES.map((m) => ({ value: m.id, label: m.label, ariaLabel: m.label }))}
          onChange={handleModeChange}
        />
        <div className="fengshui-mode-subbar">
          {workspaceMode === "canvas" ? (
            <ShadcnButton
              variant={canvasSubView === "annotate" ? "default" : "outline"}
              size="xs"
              type="button"
              aria-pressed={canvasSubView === "annotate"}
              onClick={() => {
                haptic("selection");
                setCanvasSubView((prev) => (prev === "annotate" ? "naqi" : "annotate"));
              }}
            >
              {canvasSubView === "annotate" ? "返回纳气主画布" : "轻量方位标注"}
            </ShadcnButton>
          ) : (
            <RadioSegmentedControl<SchoolsSubView>
              ariaLabel="理气视图"
              size="sm"
              value={schoolsSubView}
              options={[
                { value: "luopan20", label: "罗盘交互二十派", ariaLabel: "罗盘交互二十派" },
                { value: "three", label: "三派详盘", ariaLabel: "三派详盘" },
                { value: "remainder", label: "诸派参数专盘", ariaLabel: "诸派参数专盘" },
              ]}
              onChange={(next) => {
                haptic("selection");
                setSchoolsSubView(next);
                if (next === "luopan20") setEngineSchoolRequest(lastLiqiSchoolRef.current);
              }}
            />
          )}
        </div>
      </div>

      <div className="fengshui-workspace-pane" hidden={!isMainEngineVisible} data-testid="fengshui-pane-engine">
        <FengshuiEngineWorkspacePanel
          active={isMainEngineVisible}
          requestedSchool={engineSchoolRequest}
          onRequestedSchoolDone={() => setEngineSchoolRequest(null)}
          onSchoolActiveChange={handleEngineSchoolActive}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={!isThreeVisible} data-testid="fengshui-pane-three">
        <FengshuiThreeSchoolsPanel
          active={isThreeVisible}
          requestedSchool={threeSchoolRequest}
          onRequestedSchoolDone={() => setThreeSchoolRequest(null)}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={!isRemainderVisible} data-testid="fengshui-pane-remainder">
        <FengshuiRemainderSchoolsPanel
          active={isRemainderVisible}
          requestedSchool={remainderSchoolRequest}
          onRequestedSchoolDone={() => setRemainderSchoolRequest(null)}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={!isAnnotationActive} data-testid="fengshui-pane-geometry">
        <section className="xuanyu-fengshui-legacy" aria-label="户型方位标注画布">
          <ShadcnInput unstyled
            type="file"
            ref={fileInputRef}
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileUpload}
            aria-label="上传户型图文件"
          />

          <TechniqueVisibility.Provider value={techniqueVisible && isAnnotationActive}>
            <ResponsiveWorkbench title="方位标注" className="fengshui-geometry-workbench"
              overlayClassName="fengshui-geometry-sheet"
              mobilePresentation="map-sheet"
              peekSummary={`方位标注 · 入户${entryDoorAngle || "0"}° · 标注${markers.length}处`}
              settingsOpen={geometrySettingsOpen} onSettingsOpenChange={setGeometrySettingsOpen}
              settings={<div className="xuanyu-fengshui-super-container fengshui-geometry-settings">{geometrySidebar}{geometryBanner}</div>}
              stage={geometryStage}
              details={<div className="xuanyu-fengshui-super-container fengshui-geometry-details">{geometryReport}</div>}
              desktopContent={<>{geometryBanner}{geometryToolbar}
                <div className="fengshui-workspace-grid">{geometrySidebar}{geometryStage}</div>
                <LuoPanBottomDock activeMode={workspaceMode} onOpenWorkspace={openWorkspace}
                  onOpenGeometryReport={() => { setWorkspaceMode("canvas"); setCanvasSubView("annotate"); setCenterTab("report"); }} />
              </>} />
          </TechniqueVisibility.Provider>
        </section>
      </div>
      </DualPersonaStudioFrame>
    </section>
  );
}
