import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import {
  useCallback, useContext, useRef, useState,
  type ChangeEvent, type MouseEvent, type ReactNode,
} from "react";
import type { Chart } from "../types";
import { calculatePalaceDirection, MarkerItem } from "./luopan/luopanConstants";
import { LuoPanToolbar } from "./luopan/LuoPanToolbar";
import { LuoPanSidebar } from "./luopan/LuoPanSidebar";
import { LuoPanStage } from "./luopan/LuoPanStage";
import { LuoPanReport } from "./luopan/LuoPanReport";
import { LuoPanBottomDock } from "./luopan/LuoPanBottomDock";
import { serializeFloorPlan } from "./luopan/floorplanExport";
import { FengshuiThreeSchoolsPanel } from "./FengshuiThreeSchoolsPanel";
import { FengshuiRemainderSchoolsPanel } from "./FengshuiRemainderSchoolsPanel";
import { FengshuiEngineWorkspacePanel } from "./FengshuiEngineWorkspacePanel";
import { XQSelect } from "../components/xq-ui/XQSelect";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../pages/technique/TechniqueVisibility";
import "./luopan/fengshui-p4.css";

export { calculatePalaceDirection };

type WorkspaceTab = "engine" | "three" | "remainder" | "geometry";
type ThreeSchool = "bazhai" | "daxuankong" | "shuifa";

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string; shortLabel: string }> = [
  {
    id: "engine",
    label: "纳气盘法（引擎工作台）",
    shortLabel: "风水主盘",
  },
  {
    id: "three",
    label: "八宅 · 大玄空 · 三合（完整技法）",
    shortLabel: "三派完整技法",
  },
  {
    id: "remainder",
    label: "诸派源码工作台（十六派）",
    shortLabel: "诸派源码工作台",
  },
  {
    id: "geometry",
    label: "罗盘标注（简化几何 · 简化判定）",
    shortLabel: "罗盘标注",
  },
];

/**
 * 风水页总入口。
 *
 * 结构（P4）：
 * 1. 默认首屏 = 原版 fengshuiEngine 纳气盘工作台（真实评分/龙虎灶台/破局危害前置）；
 * 2. 三派完整技法、十六派源码工作台、简化几何画布各自独立分区，不再无层次堆叠；
 * 3. 简化画布只保留真实可用的「上传底图 + 点击坐标标注」；本画布不提供的盘法/盘面样式/吸附
 *    一律禁用并指向对应真实工作台（能力在完整技法页签与引擎画布侧）；绝不以简化报告冒充首屏。
 */
export function LuoPanDial({ chart }: { chart?: Chart } = {}): ReactNode {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("engine");
  const [geometrySettingsOpen, setGeometrySettingsOpen] = useState(false);
  const phone = useCompactViewport("(max-width: 767px)");
  const techniqueVisible = useContext(TechniqueVisibility);
  // 跨分区快捷入口：请求真实工作台切到指定流派（由工作台自己消费并回清）。
  const [engineSchoolRequest, setEngineSchoolRequest] = useState<string | null>(null);
  const [remainderSchoolRequest, setRemainderSchoolRequest] = useState<string | null>(null);
  const [threeSchoolRequest, setThreeSchoolRequest] = useState<ThreeSchool | null>(null);

  const openWorkspace = useCallback((tab: WorkspaceTab, school?: string) => {
    setWorkspaceTab(tab);
    if (tab === "engine" && school) setEngineSchoolRequest(school);
    if (tab === "remainder" && school) setRemainderSchoolRequest(school);
    if (tab === "three" && school) setThreeSchoolRequest(school as ThreeSchool);
  }, []);

  // ── 简化几何画布（次级页签；本画布不提供的盘法一律禁用并指向真实工作台）──
  // 左栏 tabs（基础 / 纳气盘说明）
  const [leftTab, setLeftTab] = useState<"base" | "naqi_rules">("base");
  // 中心页签（画布 / 判定）
  const [centerTab, setCenterTab] = useState<"canvas" | "report">("canvas");
  // 输入一律空值起步：不得预置 58.5 / 120.0 等示例角度冒充真实数据。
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

  // 标记的方位必须由坐标真实计算，禁止写死方位字符串。
  const makeMarker = (
    id: string,
    typeLabel: string,
    x: number,
    y: number,
    markerKind: string,
    isDoor = false
  ): MarkerItem => {
    const calc = calculatePalaceDirection(x, y, center, center);
    const isShui = markerKind === "toilet" || (!isDoor && calc.status === "shui");
    const isQi = isDoor || markerKind === "door_qi" || markerKind === "bedroom" || calc.status === "qi";
    return {
      id,
      type: typeLabel,
      x,
      y,
      direction: `${calc.dir} ${calc.palace}`,
      status: isShui ? "shui" : isQi ? "qi" : "neutral",
    };
  };

  // 冷启动不得预置任何标记。
  const [markers, setMarkers] = useState<MarkerItem[]>([]);

  const hasFloorPlan = customFloorPlanImg !== null;

  /**
   * 放置入口：无坐标 = 进入「点击画布放置」模式（不再随机生成坐标）；
   * 有坐标 = 按真实点击坐标落点。
   */
  const handleAddMarker = (targetX?: number, targetY?: number, isDoor = false) => {
    if (!customFloorPlanImg) return;
    if (typeof targetX !== "number" || typeof targetY !== "number") {
      setActiveToolMode(isDoor ? "door" : "place");
      return;
    }
    const x = targetX;
    const y = targetY;

    const typeLabel = isDoor
      ? "入户门 (气)"
      : markerType === "door_qi"
        ? "入户门 (气)"
        : markerType === "bedroom"
          ? "主卧 (纳气)"
          : markerType === "kitchen"
            ? "厨房 (火位)"
            : markerType === "toilet"
              ? "卫生间 (水位)"
              : markerType === "balcony"
                ? "阳台 (纳气口)"
                : "客厅 (聚气)";

    const newMarker = makeMarker(
      `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      typeLabel,
      x,
      y,
      isDoor ? "door_qi" : markerType,
      isDoor
    );
    setMarkers((prev) => [...prev, newMarker]);
  };

  const handleClearMarkers = () => {
    setMarkers([]);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          setCustomFloorPlanImg(String(ev.target.result));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!customFloorPlanImg || activeToolMode === "normal") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // 底图以 340 逻辑坐标绘制；响应式缩放下按真实 rect 宽度折算。
    const scaleFactor = 340 / rect.width;
    const x = Math.round((e.clientX - rect.left) * scaleFactor);
    const y = Math.round((e.clientY - rect.top) * scaleFactor);
    handleAddMarker(x, y, activeToolMode === "door");
    setActiveToolMode("normal");
  };

  const handleExportPng = () => {
    if (!svgRef.current) return;
    try {
      const svgData = serializeFloorPlan(svgRef.current, markers);
      const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 680;
        canvas.height = 680;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#080e18";
          ctx.fillRect(0, 0, 680, 680);
          ctx.drawImage(img, 0, 0, 680, 680);
          const pngUrl = canvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.download = `fengshui-plan-${Date.now()}.png`;
          a.href = pngUrl;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
      };
      img.src = url;
    } catch {
      alert("PNG 导出异常，请检查浏览器权限。");
    }
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    try {
      const svgData = serializeFloorPlan(svgRef.current, markers);
      const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const a = document.createElement("a");
      a.download = `fengshui-plan-${Date.now()}.svg`;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert("SVG 导出异常，请检查浏览器权限。");
    }
  };

  const workspaceSelector = <div className="fengshui-workspace-selector">
    <XQSelect<WorkspaceTab>
      ariaLabel="风水工作台"
      value={workspaceTab}
      options={WORKSPACE_TABS.map((tab) => ({ value: tab.id, label: tab.label, shortLabel: tab.shortLabel }))}
      onChange={setWorkspaceTab}
    />
  </div>;

  const openEngine = () => setWorkspaceTab("engine");
  const geometryBanner = <div className="fengshui-legacy-banner" role="note">
    <div>
      <strong>简化几何画布（简化判定）</strong>
      <p>仅按真实上传的底图与点击坐标标注方位；<b>不提供吉凶评级/判词</b>。
        真实纳气评分、龙虎灶台与破局危害请使用「纳气盘法（引擎工作台）」。</p>
    </div>
    <ShadcnButton unstyled type="button" className="fengshui-pill-btn highlight" onClick={openEngine}>打开纳气盘工作台</ShadcnButton>
  </div>;
  const geometryMethods = <div className="fengshui-legacy-methods" role="group" aria-label="简化画布盘法">
    <span className="is-active">纳气盘法（简化几何）</span>
    <ShadcnButton unstyled type="button" disabled title="本简化画布不绘制八宅盘；请使用「八宅 · 大玄空 · 三合（完整技法）」页签">八宅盘法（用完整技法页签）</ShadcnButton>
    <ShadcnButton unstyled type="button" disabled title="本简化画布不绘制玄空飞星；请使用「纳气盘法（引擎工作台）」并选择玄空飞星">玄空飞星盘法（用引擎工作台）</ShadcnButton>
    <ShadcnButton unstyled type="button" disabled title="本简化画布不带罗盘工具；请使用「诸派源码工作台」的罗盘工具">综合廿四山罗盘（用源码工作台）</ShadcnButton>
  </div>;
  const geometryToolbar = <LuoPanToolbar
    customFloorPlanImg={customFloorPlanImg} hasFloorPlan={hasFloorPlan} fileInputRef={fileInputRef}
    activeToolMode={activeToolMode} setActiveToolMode={setActiveToolMode} handleAddMarker={handleAddMarker}
    setMarkers={setMarkers} handleClearMarkers={handleClearMarkers} handleExportPng={handleExportPng}
    onOpenEngine={openEngine} />;
  const geometrySidebar = <LuoPanSidebar
    leftTab={leftTab} setLeftTab={setLeftTab} hasFloorPlan={hasFloorPlan}
    setHasFloorPlan={(v: boolean) => { if (v) fileInputRef.current?.click(); }}
    setMarkers={setMarkers} unitDoorNorth={unitDoorNorth} setUnitDoorNorth={setUnitDoorNorth}
    entryDoorAngle={entryDoorAngle} setEntryDoorAngle={setEntryDoorAngle} markerType={markerType}
    setMarkerType={setMarkerType} handleAddMarker={() => { handleAddMarker(); if (phone) setGeometrySettingsOpen(false); }}
    handleClearMarkers={handleClearMarkers} handleExportPng={handleExportPng} handleExportSvg={handleExportSvg}
    onOpenEngine={openEngine} />;
  const geometryReport = <LuoPanReport markers={markers} entryDoorAngle={entryDoorAngle}
    unitDoorNorth={unitDoorNorth} center={center} onOpenEngine={openEngine} />;
  const geometryStage = <main className="fengshui-stage-area" aria-label="标注画布">
    {phone && <>
      <p className="fengshui-geometry-note">简化几何标注仅显示方位，不提供吉凶判词。</p>
      <div className="fengshui-geometry-actions" role="toolbar" aria-label="标注画布操作">
        <ShadcnButton unstyled type="button" onClick={() => fileInputRef.current?.click()}>{hasFloorPlan ? "更换户型图" : "上传户型图"}</ShadcnButton>
        <ShadcnButton unstyled type="button" disabled={!hasFloorPlan} aria-pressed={activeToolMode === "place"}
          onClick={() => setActiveToolMode((mode) => mode === "place" ? "normal" : "place")}>放置标记</ShadcnButton>
        <ShadcnButton unstyled type="button" disabled={!hasFloorPlan} aria-pressed={activeToolMode === "door"}
          onClick={() => setActiveToolMode((mode) => mode === "door" ? "normal" : "door")}>画入户门</ShadcnButton>
        <ShadcnButton unstyled type="button" disabled={!markers.length} onClick={() => setMarkers((prev) => prev.slice(0, -1))}>撤销</ShadcnButton>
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
      <ShadcnButton unstyled type="submit" className="pd-btn" disabled={!hasFloorPlan || !coordinatesValid}>按坐标放置</ShadcnButton>
    </form>}
    <LuoPanStage scale={scale} setScale={setScale} centerTab={centerTab} setCenterTab={setCenterTab}
      hideTabs={phone} svgRef={svgRef} customFloorPlanImg={customFloorPlanImg} activeToolMode={activeToolMode}
      handleSvgClick={handleSvgClick} markers={markers} />
    {!phone && centerTab === "report" && geometryReport}
  </main>;

  return (
    <section className="horosa-fengshui-super-container" aria-label="风水工作台" data-chart-kind={chart?.kind || "fengshui"}>
      {workspaceTab !== "engine" && <div className="fengshui-secondary-toolbar">{workspaceSelector}</div>}

      <div className="fengshui-workspace-pane" hidden={workspaceTab !== "engine"} data-testid="fengshui-pane-engine">
        <FengshuiEngineWorkspacePanel
          active={workspaceTab === "engine"}
          requestedSchool={engineSchoolRequest}
          onRequestedSchoolDone={() => setEngineSchoolRequest(null)}
          workspaceSelector={workspaceSelector}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={workspaceTab !== "three"} data-testid="fengshui-pane-three">
        <FengshuiThreeSchoolsPanel
          active={workspaceTab === "three"}
          requestedSchool={threeSchoolRequest}
          onRequestedSchoolDone={() => setThreeSchoolRequest(null)}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={workspaceTab !== "remainder"} data-testid="fengshui-pane-remainder">
        <FengshuiRemainderSchoolsPanel
          active={workspaceTab === "remainder"}
          requestedSchool={remainderSchoolRequest}
          onRequestedSchoolDone={() => setRemainderSchoolRequest(null)}
        />
      </div>

      <div className="fengshui-workspace-pane" hidden={workspaceTab !== "geometry"} data-testid="fengshui-pane-geometry">
        <section className="horosa-fengshui-legacy" aria-label="风水简化几何画布">
          {/* 隐藏的文件上传 input */}
          <ShadcnInput unstyled
            type="file"
            ref={fileInputRef}
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileUpload}
            aria-label="上传户型图文件"
          />

          <TechniqueVisibility.Provider value={techniqueVisible && workspaceTab === "geometry"}>
            <ResponsiveWorkbench title="罗盘标注" className="fengshui-geometry-workbench"
              overlayClassName="fengshui-geometry-sheet"
              settingsOpen={geometrySettingsOpen} onSettingsOpenChange={setGeometrySettingsOpen}
              settings={<div className="horosa-fengshui-super-container fengshui-geometry-settings">{geometrySidebar}{geometryBanner}{geometryMethods}</div>}
              stage={geometryStage}
              details={<div className="horosa-fengshui-super-container fengshui-geometry-details">{geometryReport}</div>}
              desktopContent={<>{geometryBanner}{geometryMethods}{geometryToolbar}
                <div className="fengshui-workspace-grid">{geometrySidebar}{geometryStage}</div>
                <LuoPanBottomDock activeTab={workspaceTab} onOpenWorkspace={openWorkspace}
                  onOpenGeometryReport={() => { setWorkspaceTab("geometry"); setCenterTab("report"); }} />
              </>} />
          </TechniqueVisibility.Provider>
        </section>
      </div>
    </section>
  );
}
