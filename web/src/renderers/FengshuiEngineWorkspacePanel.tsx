import { Button as ShadcnButton } from "@/components/ui/button";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import LiqiWorkspace, { SCHOOL_CN } from "../platform/fengshui/LiqiWorkspace.jsx";
import { FieldSelect } from "../components/shared/FieldSelect";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { CanvasFloatControls } from "../components/workbench/CanvasFloatControls";
import { usePanZoomViewport } from "../hooks/usePanZoomViewport";
import { requestQuickAsk } from "../ai/quickAskBridge";
import { useCompactViewport } from "../hooks/useCompactViewport";
import "../components/workbench/workbench-canvas.css";
import "@/styles/modules/metaphysics/metaphysics-fengshui.css";
import "@/styles/modules/metaphysics/metaphysics-ios27.css";
import fengshuiStyles from "./FengshuiEngineWorkspacePanel.module.css";
import {
  BAGUA_METHODS,
  BAGUA_TIPS,
  CENTER_OPTIONS,
  FILTERS,
  LIQI_SCHOOLS,
  MEMBER_RULE,
  MODE_OPTIONS,
  PERIOD_OPTIONS,
  SCHOOL_GROUPS,
  TAG_LABEL,
  TIPS,
  loadFengshuiSettings,
  saveFengshuiSettings,
} from "./luopan/fengshuiEngineConstants";
import { naqiPrerequisite, type FengshuiEngineVm } from "./luopan/fengshuiEngineTypes";
import { BaguaLeftPanel, NaqiLeftPanel } from "./luopan/FengshuiEngineLeftPanels";
import { BaguaPanel, NaqiJudgePanel, NaqiMissingCard } from "./luopan/FengshuiEngineAnalysisPanels";
import { FengshuiEngineCanvasStage } from "./luopan/FengshuiEngineCanvasStage";
import { useFengshuiCanvasEngine } from "./luopan/useFengshuiEngine";

export {
  LIQI_SCHOOLS,
  MODE_OPTIONS,
  SCHOOL_GROUPS,
  FILTERS,
  TIPS,
  BAGUA_TIPS,
  MEMBER_RULE,
  BAGUA_METHODS,
  CENTER_OPTIONS,
  PERIOD_OPTIONS,
  TAG_LABEL,
};

const SCHOOL_CN_MAP = SCHOOL_CN as Record<string, string>;

/**
 * 风水 · 户型纳气画布（纳气盘法 / 八卦阳宅法）与二十派罗盘理气工作台。
 * 画布派与理气派保持挂载（display:none 保活），未上传户型图或缺少必录参数时保持 fail-closed。
 */

export interface FengshuiEngineWorkspacePanelProps {
  /** 外部（风水页签/快捷坞）请求切换到某个真实流派；处理后回调清空请求。 */
  requestedSchool?: string | null;
  onRequestedSchoolDone?: () => void;
  /** 面板内流派变化时通知外层，便于同步两模式分段状态。 */
  onSchoolActiveChange?: (school: string) => void;
  /** 所在顶层页签是否可见；从隐藏页签切回时重算画布尺寸（移动端壳层 ResizeObserver 不一定派发）。 */
  active?: boolean;
  /** 外层工具条节点：风水页在非引擎页签下把流派切换塞进工具条，引擎页时交回面板渲染。 */
  workspaceSelector?: ReactNode;
}

export function FengshuiEngineWorkspacePanel({
  requestedSchool = null,
  onRequestedSchoolDone,
  onSchoolActiveChange,
  active = true,
  workspaceSelector,
}: FengshuiEngineWorkspacePanelProps = {}): ReactNode {
  const initial = useMemo(loadFengshuiSettings, []);
  const [school, setSchool] = useState<string>(initial.school);
  const [lastLiqiSchool, setLastLiqiSchool] = useState<string | null>(
    LIQI_SCHOOLS.includes(initial.school) ? initial.school : null,
  );
  const [canvasEverMounted, setCanvasEverMounted] = useState<boolean>(
    initial.school === "naqi" || initial.school === "bagua",
  );
  const [canvasSettingsOpen, setCanvasSettingsOpen] = useState(false);
  const [canvasDetailsOpen, setCanvasDetailsOpen] = useState(false);
  const phone = useCompactViewport("(max-width: 767px)");
  const liqiPanZoom = usePanZoomViewport(phone, `fengshui-liqi-${school}`);
  const narrowWorkbench = useCompactViewport("(max-width: 1023px)");
  const desktopWorkbench = !phone && !narrowWorkbench;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pickingCenterRef = useRef(false);

  const isLiqi = LIQI_SCHOOLS.includes(school);
  const isCanvasSchool = school === "naqi" || school === "bagua";
  const { vm, engineRef } = useFengshuiCanvasEngine({
    canvasEverMounted,
    isCanvasSchool,
    active,
    school,
    canvasRef,
  });
  const isNaqi = (vm?.techMode ?? "naqi") !== "bagua";

  const onSchoolChange = useCallback((value: string) => {
    pickingCenterRef.current = false;
    setSchool(value);
    saveFengshuiSettings({ school: value });
    if (value === "naqi" || value === "bagua") {
      setCanvasEverMounted(true);
      engineRef.current?.setTechMode(value);
    } else if (LIQI_SCHOOLS.includes(value)) {
      setLastLiqiSchool(value);
    }
    onSchoolActiveChange?.(value);
  }, [engineRef, onSchoolActiveChange]);

  useEffect(() => {
    if (!requestedSchool) return;
    if (requestedSchool === "naqi" || requestedSchool === "bagua" || LIQI_SCHOOLS.includes(requestedSchool)) {
      onSchoolChange(requestedSchool);
    }
    onRequestedSchoolDone?.();
  }, [requestedSchool, onSchoolChange, onRequestedSchoolDone]);

  const geo = engineRef.current ? engineRef.current.buildNeijuGeoInput() : null;

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (file && engineRef.current) engineRef.current.loadImageFile(file);
    e.target.value = "";
  };

  const dis = !vm?.imgLoaded;
  const engine = engineRef.current;
  const closeForStage = () => {
    pickingCenterRef.current = false;
    setCanvasSettingsOpen(false);
    setCanvasDetailsOpen(false);
  };
  const startCustomCenter = () => {
    if (!engine || !vm?.rectActive) return;
    engine.handleKey({ key: "Escape" });
    if (engine.panMode) engine.togglePan();
    pickingCenterRef.current = true;
    engine.setStatus("请点按画布设置自定义盘心。");
    engine.emit();
    setCanvasSettingsOpen(false);
  };
  const renderScoreRing = useCallback((score: number, grade: string) => (
    <NaqiScoreRing score={score} grade={grade} />
  ), []);

  const workspaceControls = (
    <>
      <div className="sub-panel-banner">
        <h3>风水 · 户型纳气画布与二十派罗盘理气</h3>
        <p>
          户型画布支持纳气盘法与八卦阳宅法：户型图框选、门向与正北标定、纳气评分（龙虎灶台/破局危害/移动盘）
          与八卦 64 卦象（应期/排位/形神/四类象）。其余十八派理气提供左栏参数、中栏交互罗盘与右栏断事。
        </p>
      </div>
      <div className="xuanyu-pd-toolbar fengshui-engine-toolbar flex flex-wrap items-center gap-2.5">
        <div className="pd-tool-group fengshui-school-selector">
          <span className="pd-label">流派 / 画布</span>
          <FieldSelect
            ariaLabel="风水画布与理气流派"
            value={school}
            groups={SCHOOL_GROUPS.map((g) => ({ header: g.label, options: g.items }))}
            onChange={(next) => onSchoolChange(String(next))}
          />
        </div>
        {isCanvasSchool && (
          <div className="fengshui-canvas-quick-actions">
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startDrawRect(); }}>框选房屋</ShadcnButton>
            {isNaqi
              ? <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startDrawDoor(); }}>在图上画入户门方向</ShadcnButton>
              : <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startBaguaNorth(); }}>在图上画正北</ShadcnButton>}
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startPlaceMarker(); }}>放置标记</ShadcnButton>
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={!vm?.canUndo} onClick={() => engine?.undo()}>撤销</ShadcnButton>
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={!vm?.canRedo} onClick={() => engine?.redo()}>重做</ShadcnButton>
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>导出 PNG</ShadcnButton>
          </div>
        )}
        {isCanvasSchool && (
          <span className="pd-label fengshui-canvas-status" role="status" aria-label="画布状态">
            {vm?.status || "请上传户型图开始。"}
          </span>
        )}
        {isLiqi && (
          <span className="pd-label">
            理气起盘 · {SCHOOL_CN_MAP[school] || school} — 在{phone ? "参数面板" : "左栏"}设定坐向/元运即时排盘（无需户型图）
          </span>
        )}
        {workspaceSelector ? <div className="fengshui-secondary-toolbar">{workspaceSelector}</div> : null}
      </div>
    </>
  );

  return (
    <section className="technique-sub-panel fengshui-engine-workspace mt-3" aria-label="风水画布与理气工作台">
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleFile} aria-label="上传户型图文件（纳气画布）" />
      {(!desktopWorkbench || (!isCanvasSchool && !isLiqi)) && workspaceControls}

      {!phone && isCanvasSchool && isNaqi && <NaqiRealtimeSummary vm={vm} />}

      {school === "" && (
        <p role="status" className="text-[13px] text-[var(--xy-text-secondary)]">
          选择「纳气盘法 / 八卦阳宅法」进入户型图画布；或选择任一理气派进入左参数 · 中盘 · 右断事工作区。
        </p>
      )}

      {canvasEverMounted && (
        <div data-testid="fengshui-canvas-body" style={isCanvasSchool ? { marginTop: 8 } : { display: "none" }}>
          <ResponsiveWorkbench
            desktopColumns="split"
            title="风水"
            className="xuanyu-fengshui-canvas-body-grid"
            overlayClassName="fengshui-liqi-mobile-overlay"
            mobilePresentation="map-sheet"
            peekSummary={`${isNaqi ? "纳气盘法" : "八卦阳宅法"} · ${vm?.rectActive ? "房屋已框" : vm?.imgLoaded ? "待框选房屋" : "待传户型图"}${isNaqi && vm?.doorAngle != null && vm?.doorAngle !== "" ? ` · 门向${vm.doorAngle}°` : ""}`}
            preserveStage
            active={active && isCanvasSchool}
            settingsOpen={canvasSettingsOpen}
            onSettingsOpenChange={setCanvasSettingsOpen}
            detailsOpen={canvasDetailsOpen}
            onDetailsOpenChange={setCanvasDetailsOpen}
            settings={
              <div data-workbench-settings="" className="fengshui-canvas-settings">
                {desktopWorkbench && isCanvasSchool && workspaceControls}
                <div className="xuanyu-fengshui-canvas-left">
                  {isNaqi ? (
                    <NaqiLeftPanel
                      engine={engine}
                      vm={vm}
                      fileInputRef={fileInputRef}
                      phone={phone}
                      onStageAction={closeForStage}
                      onPickCenter={startCustomCenter}
                    />
                  ) : (
                    <BaguaLeftPanel
                      engine={engine}
                      vm={vm}
                      fileInputRef={fileInputRef}
                      onStageAction={closeForStage}
                    />
                  )}
                </div>
              </div>
            }
            stage={
              <div className="xuanyu-fengshui-canvas-right">
                <FengshuiEngineCanvasStage
                  engine={engine}
                  vm={vm}
                  canvasRef={canvasRef}
                  isNaqi={isNaqi}
                  phone={phone}
                  pickingCenterRef={pickingCenterRef}
                  renderScoreRing={renderScoreRing}
                />
              </div>
            }
            details={null}
            mobileDetails={
              isNaqi ? (
                <NaqiJudgePanel engine={engine} vm={vm} onStageAction={closeForStage} renderScoreRing={renderScoreRing} />
              ) : (
                <BaguaPanel engine={engine} vm={vm} />
              )
            }
          />
        </div>
      )}
      {phone && isCanvasSchool && isNaqi && <NaqiRealtimeSummary vm={vm} />}

      {lastLiqiSchool !== null && (
        <div
          className={isLiqi ? `${fengshuiStyles.liqiHost} mt-2` : fengshuiStyles.liqiHost}
          style={isLiqi ? undefined : { display: "none" }}
          data-testid="fengshui-liqi-workspace-host"
        >
          <LiqiWorkspace
            school={isLiqi ? school : lastLiqiSchool}
            active={isLiqi && active}
            geo={geo}
            renderLayout={({ params, stage, details, available }: { params: ReactNode; stage: ReactNode; details: ReactNode; available: boolean }) => (
              <ResponsiveWorkbench
                desktopColumns="standard"
                title="风水"
                className="horosa-fengshui-liqi"
                overlayClassName="fengshui-liqi-mobile-overlay"
                mobilePresentation="map-sheet"
                peekSummary={SCHOOL_CN_MAP[school] ? `理气 · ${SCHOOL_CN_MAP[school]}` : "风水理气"}
                preserveStage
                active={active && isLiqi}
                settings={desktopWorkbench ? <div data-workbench-settings="" className="fengshui-liqi-settings">{isLiqi && workspaceControls}{params}</div> : params}
                details={details}
                showDetails={available}
                stage={
                  <div className="fengshui-liqi-stage">
                    <div
                      ref={phone ? liqiPanZoom.viewportRef : undefined}
                      className="fengshui-liqi-chart-scroll xy-pan-zoom-stage"
                      role="region"
                      aria-label="理气盘面，支持缩放与拖动"
                      tabIndex={0}
                      data-zoomed={phone && liqiPanZoom.zoomed ? "true" : undefined}
                      {...(phone ? liqiPanZoom.viewportEvents : {})}
                    >
                      <div ref={phone ? liqiPanZoom.contentRef : undefined} className="xy-pan-zoom-content">{stage}</div>
                    </div>
                    {phone && (
                      <CanvasFloatControls
                        aboveSheet
                        zoomed={liqiPanZoom.zoomed}
                        onResetZoom={liqiPanZoom.resetView}
                        onQuickAsk={() => requestQuickAsk({
                          origin: "workbench",
                          prompt: `请结合当前风水「${SCHOOL_CN_MAP[school] || school}」盘面，分析格局要点与堪舆建议。`,
                        })}
                      />
                    )}
                  </div>
                }
              />
            )}
          />
        </div>
      )}
    </section>
  );
}

function NaqiScoreRing({ score, grade, size = 84 }: { score: number; grade: string; size?: number }) {
  const deg = Math.max(0, Math.min(360, Math.round(Number(score) * 3.6)));
  const color = grade === "吉" ? "var(--xy-gold)" : grade === "平" ? "var(--xy-info)" : "var(--xy-danger)";
  return (
    <div
      aria-label="吉凶评分环"
      className="flex flex-none items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(${color} ${deg}deg, var(--xy-border) 0deg)`,
      }}
    >
      <div
        className="flex flex-col items-center justify-center rounded-full"
        style={{
          width: size - 20,
          height: size - 20,
          background: "var(--xy-surface)",
          color: "var(--xy-text)",
        }}
      >
        <strong>{score}</strong>
        <span className="text-xs">{grade}</span>
      </div>
    </div>
  );
}

/** 首屏实时判定条：有真实输入才显示评分/评级；否则提示暂无数据，绝不显示默认 100 分。 */
function NaqiRealtimeSummary({ vm }: { vm: FengshuiEngineVm | null }) {
  const prereq = naqiPrerequisite(vm);
  if (!prereq.ready || !prereq.na) {
    return (
      <div className="xuanyu-fs-naqi-summary is-missing">
        <NaqiMissingCard prereq={prereq} />
      </div>
    );
  }
  const na = prereq.na;
  return (
    <div className="xuanyu-fs-naqi-summary" role="status" aria-label="纳气盘实时判定">
      <NaqiScoreRing score={na.score} grade={na.grade} />
      <div className="xuanyu-fs-naqi-summary-text">
        <strong>吉凶评级：{na.grade} · {na.score} 分</strong>
        <span className="xuanyu-fs-naqi-source">纳气盘规则综合评估</span>
        {na.dragonTiger ? (
          <div><b>龙虎灶台 · {na.dragonTiger.pattern}</b>：{na.dragonTiger.text}</div>
        ) : na.dragonTigerHint ? (
          <div><b>龙虎灶台</b>：{na.dragonTigerHint}</div>
        ) : (
          <div>{vm?.summary || "已按当前标记实算；放置门窗灶水标记后自动评分。"}</div>
        )}
        {na.houseHarms && na.houseHarms.length ? (
          <div className="xuanyu-fs-naqi-harm">
            破局危害 {na.houseHarms.length} 项：{na.houseHarms.map((h) => h.label).join("、")}
          </div>
        ) : null}
      </div>
    </div>
  );
}
