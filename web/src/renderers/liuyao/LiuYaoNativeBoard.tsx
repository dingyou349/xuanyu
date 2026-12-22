import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { StudioWorkspaceShell } from "@/components/workbench";
import { useStudioBooleanPreference, useStudioPreferences } from "@/hooks/useStudioPreferences";
import { requestQuickAsk } from "@/ai/quickAskBridge";
import type { Params } from "../../types";
import * as liuyaoSchoolsModule from "../../platform/liuyao/liuyaoSchools.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import { scheduleDeferredSideEffect } from "../../platform/deferredIdleWork";
import {
  describeGuazhanGtRead,
  describeGuazhanGtSave,
  readGuazhanGtSnapshot,
  saveGuazhanGtSnapshot,
} from "../../ai/original/mantic/guazhanGtSnapshot";
import { AppModal } from "../../components/ui/adaptive-dialog";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { LIUYAO_LINE_NAMES } from "./LiuYaoCastControls";
import { LiuYaoCoinRitualStage } from "./LiuYaoCoinRitualStage";
import { LiuYaoCommandBar } from "./LiuYaoCommandBar";
import { guaCiEntries } from "./LiuYaoGuaCiPanel";
import { LiuYaoHexagramBoard } from "./LiuYaoHexagramBoard";
import { LiuYaoPlainDeck, type LiuYaoPlainTab } from "./LiuYaoPlainDeck";
import { LiuYaoProDeck } from "./LiuYaoProDeck";
import { LiuYaoSettingsRail } from "./LiuYaoSettingsRail";
import { LiuYaoShenShaOptions } from "./LiuYaoShenShaOptions";
import { LiuYaoYaoInspectorCard } from "./LiuYaoYaoInspectorCard";
import {
  downloadLiuYaoExportTxt,
  LIUYAO_HIGHLIGHT_YONGSHEN_KEY,
  LIUYAO_WUXING_TINT_KEY,
  type LiuYaoGtStatus,
  type PanelTabKey,
} from "./liuyaoBoardHelpers";
import { pickDefaultFocusYao } from "./liuyaoPlainCopy";
import { buildLiuYaoSnapshotText } from "./liuyaoSnapshotText";
import type { LiuYaoBoardChart, LiuYaoSettings } from "./liuyaoTypes";
import { useLiuYaoAnchorFocus } from "./useLiuYaoAuxHooks";
import { useLiuYaoWorkspace, type LiuYaoWorkspaceCallbackParams } from "./useLiuYaoWorkspace";
import "./liuyao-workspace.css";
import "@/styles/modules/liuyao/liuyao-studio.css";
import "@/styles/modules/liuyao/liuyao-ios27.css";

const DESKTOP_QUERY = RESPONSIVE_QUERIES.shellDesktop;

function useDesktopWorkspace(): boolean {
  return useMediaQuery(DESKTOP_QUERY, true);
}

export function LiuYaoNativeBoard<P extends object = Params>({ chart, onWorkspaceChange, onSaveParams }: {
  chart?: LiuYaoBoardChart<P>;
  onWorkspaceChange?: (updatedParams: LiuYaoWorkspaceCallbackParams<P>) => void;
  onSaveParams?: (updatedParams: LiuYaoWorkspaceCallbackParams<P> | null) => void;
}) {
  const panelId = useId();
  const [workspacePhase, setWorkspacePhase] = useState<"reading" | "ritual">("reading");
  const [plainTab, setPlainTab] = useState<LiuYaoPlainTab>("summary");
  const [selectedYaoPos, setSelectedYaoPos] = useState<number | null>(null);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const settingsTriggerRef = useRef<HTMLElement | null>(null);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTabKey>("overview");
  const [exportStatus, setExportStatus] = useState("");
  const [resetForSource, setResetForSource] = useState<string | null>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const [shenshaForSource, setShenshaForSource] = useState<string | null>(null);
  const shenshaButtonRef = useRef<HTMLButtonElement>(null);

  const ws = useLiuYaoWorkspace({
    chart, onWorkspaceChange, onSaveParams, workspacePhase, resetForSource, shenshaForSource,
  });

  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } = useStudioPreferences("liuyao");
  const [wuxingTint, setWuxingTint] = useStudioBooleanPreference(LIUYAO_WUXING_TINT_KEY, true);
  const [highlightYongShen, setHighlightYongShen] = useStudioBooleanPreference(LIUYAO_HIGHLIGHT_YONGSHEN_KEY, true);
  const [questionDraft, setQuestionDraft] = useState<string>(() => String(ws.params.question ?? ws.options.question ?? ""));

  const desktop = useDesktopWorkspace();
  const phone = useCompactViewport("(max-width: 767px)");
  const canPinSidebar = desktop && workspacePhase === "reading" && (viewMode === "pro" || isWideDesktop);
  const isPinnedLeft = canPinSidebar && pinnedSidebar;
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(desktop);

  useEffect(() => { if (phone && ws.randomRunning) setMobileSettingsOpen(false); }, [phone, ws.randomRunning]);
  useEffect(() => {
    setResetForSource(null);
    setShenshaForSource(null);
    setSelectedYaoPos(null);
  }, [ws.sourceKey]);
  useEffect(() => setSettingsOpen(desktop), [desktop]);

  const [gtStatus, setGtStatus] = useState<LiuYaoGtStatus>(() => {
    const status = describeGuazhanGtRead(readGuazhanGtSnapshot());
    return { tone: status.tone, text: status.text };
  });
  const setGtStatusIfChanged = (next: LiuYaoGtStatus) => {
    setGtStatus((prev) => (prev.tone === next.tone && prev.text === next.text ? prev : next));
  };

  const hasSettledMoving = !!ws.computed.cast?.moving.length;
  const guaCi = useMemo(
    () => guaCiEntries({ castLines: ws.computed.cast?.lines, result: ws.result, guaName: ws.computed.cast?.guaName }),
    [ws.computed.cast?.lines, ws.computed.cast?.guaName, ws.result],
  );

  useEffect(() => {
    if (ws.renderAiGeneration !== ws.aiEditGeneration.current) return;
    const invalidateCurrent = () => {
      ws.mountedAiSignature.current = null;
      ws.invalidateOwnAiSnapshot();
      invalidateTechniqueSnapshot("guazhan-gt");
    };
    if (ws.randomRunning) { invalidateCurrent(); return; }
    if (!ws.computed.ok || !ws.result) {
      invalidateCurrent();
      const base = describeGuazhanGtRead(readGuazhanGtSnapshot());
      const reason = ws.computed.error ? `未成盘：${ws.computed.error}；` : "";
      setGtStatusIfChanged({ tone: base.tone, text: `${reason}${base.text}` });
      return;
    }
    const activeSignature = ws.aiResultSignature;
    const buildFinalSnapshot = () => {
      const snapshotText = buildLiuYaoSnapshotText({
        result: ws.result, cast: ws.computed.cast, nongli: ws.computed.nongli, context: ws.computed.context,
        params: ws.effectiveParams, castMode: ws.castMode, settings: ws.settings, doctrine: ws.doctrine,
      });
      if (!snapshotText) return "";
      return questionDraft.trim() ? `所问之事：${questionDraft.trim()}\n${snapshotText}` : snapshotText;
    };
    const cancelDeferred = scheduleDeferredSideEffect(() => {
      const finalSnapshotText = buildFinalSnapshot();
      if (!finalSnapshotText) {
        invalidateCurrent();
        setGtStatusIfChanged({ tone: "bad", text: "未写入：文本快照为空（引擎结果不完整）" });
        return;
      }
      const gtSaved = saveGuazhanGtSnapshot({ analysis: ws.result, cast: ws.computed.cast, context: ws.computed.context, settings: ws.settings });
      if (gtSaved.status !== "written") invalidateTechniqueSnapshot("guazhan-gt");
      setGtStatusIfChanged(describeGuazhanGtSave(gtSaved));
      if (!activeSignature) {
        ws.mountedAiSignature.current = null;
        ws.invalidateOwnAiSnapshot();
        return;
      }
      saveManticSnapshot("sixyao", () => finalSnapshotText, "装卦", { sourceSignature: activeSignature });
      ws.mountedAiSignature.current = activeSignature;
      ws.lastPublishedAiSignature.current = activeSignature;
    });
    if (!activeSignature) {
      return cancelDeferred;
    }
    const unregister = registerAiSnapshot("liuyao.hexagram", () => {
      if (ws.renderAiGeneration !== ws.aiEditGeneration.current) return null;
      const text = buildFinalSnapshot();
      if (!text) return null;
      return {
        id: "liuyao.hexagram",
        title: "六爻纳甲装卦（传统纳甲实算）",
        text,
        sourceSignature: activeSignature,
      };
    });
    return () => {
      cancelDeferred();
      unregister();
    };
  }, [ws.computed, ws.result, ws.effectiveParams, ws.castMode, ws.doctrine, ws.settings, ws.aiSourceSignature, ws.aiResultSignature, ws.renderAiGeneration, ws.randomRunning, questionDraft]);

  const canExport = Boolean(ws.computed.ok && ws.result && !ws.randomRunning);
  const exportResult = () => {
    if (!canExport || !ws.result) { setExportStatus("暂无数据：当前无六爻结果可导出。"); return; }
    try {
      downloadLiuYaoExportTxt({
        result: ws.result, cast: ws.computed.cast, nongli: ws.computed.nongli, context: ws.computed.context,
        effectiveParams: ws.effectiveParams, settings: ws.settings,
      });
      setExportStatus("已生成六爻真实结果 TXT");
    } catch (error) {
      setExportStatus(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleAskAiPrompt = (prompt: string) => requestQuickAsk({ origin: "workbench", prompt });
  const effectiveSelectedPos = selectedYaoPos ?? pickDefaultFocusYao(ws.analysis);
  const currentAskType = ws.settings?.askType || "self";

  useLiuYaoAnchorFocus(ws.analysis, setSelectedYaoPos, () => setWorkspacePhase("reading"));

  const commandBar = (
    <LiuYaoCommandBar
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      phone={phone}
      workspacePhase={workspacePhase}
      onToggleRitual={() => setWorkspacePhase((prev) => (prev === "ritual" ? "reading" : "ritual"))}
      currentAskType={currentAskType}
      onAskTypeChange={(nextValue) => ws.setOption("askType", nextValue)}
      highlightYongShen={highlightYongShen}
      onToggleHighlightYongShen={() => setHighlightYongShen(!highlightYongShen)}
      wuxingTint={wuxingTint}
      onToggleWuxingTint={() => setWuxingTint(!wuxingTint)}
      hasSaveableResult={ws.computed.ok && !ws.currentSettings.invalid && !ws.randomRunning}
      randomRunning={ws.randomRunning}
      onQuickTime={() => ws.quickCast("time")}
      onToggleRandom={ws.toggleRandom}
      onQuickYarrow={() => ws.quickCast("yarrow")}
      canPinSidebar={canPinSidebar}
      isPinnedLeft={isPinnedLeft}
      onTogglePin={togglePinnedSidebar}
      settingsDrawerOpen={settingsDrawerOpen}
      onOpenSettingsDrawer={(trigger) => {
        if (trigger) settingsTriggerRef.current = trigger;
        setSettingsDrawerOpen(true);
      }}
    />
  );

  const questionBanner = (
    <div className="liuyao-question-strip">
      <span className="liuyao-question-label" aria-hidden="true">✦ 所问</span>
      <ShadcnInput unstyled type="text" className="liuyao-question-input" aria-label="六爻所问之事" value={questionDraft} onChange={(e) => setQuestionDraft(e.target.value)} placeholder={phone ? "记下此刻所问之事…" : "记下此刻心中所问之事（同步带入简明与 AI 解卦）…"} />
    </div>
  );

  const renderYaoInspector = (compact = false) =>
    ws.shown.ok && ws.analysis && !ws.randomPreview ? (
      <LiuYaoYaoInspectorCard
        compact={compact}
        analysis={ws.analysis}
        context={ws.shown.context}
        settings={ws.settings}
        selectedPos={effectiveSelectedPos}
        viewMode={viewMode}
        question={questionDraft}
        onSelectPos={setSelectedYaoPos}
        onAskAi={handleAskAiPrompt}
        onOpenDetails={compact ? () => setMobileDetailsOpen(true) : undefined}
      />
    ) : null;

  const stageNode = (
    <div className="xy-liuyao-stage" data-testid="liuyao-stage" role="region" aria-label="六爻卦盘与动爻">
      {(ws.castError || (!ws.randomPreview && !ws.computed.ok && ws.castMode !== "empty")) && (
        <p role="alert" className="xy-liuyao-alert">{ws.castError || ws.computed.error || "六爻计算失败"}</p>
      )}
      <LiuYaoHexagramBoard
        ok={ws.shown.ok}
        analysis={ws.analysis}
        cast={ws.shown.cast}
        nongli={ws.shown.nongli}
        emptyReason={ws.shown.error}
        preview={ws.randomPreview}
        selectedPos={ws.shown.ok && !ws.randomPreview ? effectiveSelectedPos : null}
        onSelectYao={setSelectedYaoPos}
        highlightYongShen={highlightYongShen}
        wuxingTint={wuxingTint}
        questionBanner={questionBanner}
        action={phone ? (
          <ShadcnButton type="button" size="sm" variant={ws.randomRunning ? "default" : "outline"} onClick={ws.toggleRandom}>
            {typeof ws.randomTarget === "number" ? `停止${LIUYAO_LINE_NAMES[ws.randomTarget]}爻` : ws.randomRunning ? "停止随机" : "再摇一卦"}
          </ShadcnButton>
        ) : undefined}
      />
      {phone && renderYaoInspector(true)}
    </div>
  );

  const ritualStageNode = (
    <LiuYaoCoinRitualStage
      question={questionDraft}
      onQuestionChange={setQuestionDraft}
      askType={currentAskType}
      onAskTypeChange={(nextValue) => ws.setOption("askType", nextValue)}
      coinFace={ws.settings?.coinFace === "alt" ? "alt" : "standard"}
      randomAlgo={ws.settings?.randomAlgo === "yarrow" ? "yarrow" : "coins"}
      hasExistingReading={ws.computed.ok}
      onCompleteRitual={({ lines, moving, coinFaces, question }) => {
        setQuestionDraft(question);
        if (coinFaces && ws.settings?.randomAlgo !== "yarrow") ws.castCoinDraft(coinFaces);
        else ws.castManualDraft({ lines, moving });
        setSelectedYaoPos(null);
        setWorkspacePhase("reading");
      }}
      onUseTimeCast={() => { ws.quickCast("time"); setSelectedYaoPos(null); setWorkspacePhase("reading"); }}
      onCancel={() => setWorkspacePhase("reading")}
    />
  );

  const deckContentNode = (
    <div className="liuyao-deck-column">
      {renderYaoInspector(false)}
      {viewMode === "plain" ? (
        <div className="xy-liuyao-deck liuyao-plain-deck-shell" data-testid="liuyao-deck" aria-label="六爻简明解读甲板">
          <LiuYaoPlainDeck
            ok={ws.shown.ok} error={ws.shown.error} analysis={ws.analysis} context={ws.shown.context}
            settings={ws.settings} cast={ws.shown.cast} guaCiEntries={guaCi} activeTab={plainTab}
            onTabChange={setPlainTab} selectedPos={effectiveSelectedPos} onSelectYao={setSelectedYaoPos}
            question={questionDraft} onAskAi={handleAskAiPrompt} onSwitchToPro={() => setViewMode("pro")}
          />
        </div>
      ) : (
        <LiuYaoProDeck
          panelId={panelId} panelTab={panelTab} onPanelTabChange={setPanelTab} desktop={desktop} phone={phone}
          shown={ws.shown} draft={ws.current.draft} gender={ws.gender} castInputs={ws.castInputs}
          settings={ws.settings} randomRunning={ws.randomRunning} selectedYaoPos={selectedYaoPos}
          onSelectYaoPos={setSelectedYaoPos} guaCi={guaCi}
        />
      )}
    </div>
  );

  const settingsRailNode = (
    <LiuYaoSettingsRail
      ws={ws}
      settingsOpen={settingsOpen}
      onSettingsOpenChange={setSettingsOpen}
      hasSettledMoving={hasSettledMoving}
      onOpenShenSha={() => setShenshaForSource(ws.sourceKey)}
      onOpenReset={() => setResetForSource(ws.sourceKey)}
      shenshaButtonRef={shenshaButtonRef}
      resetButtonRef={resetButtonRef}
      canExport={canExport}
      onExport={exportResult}
      exportStatus={exportStatus}
      gtStatus={gtStatus}
    />
  );

  const mobilePeekSummary = ws.shown.ok && ws.analysis
    ? `${ws.analysis.gua?.name || ws.shown.cast?.guaName || "本卦"}${ws.analysis.dongBian?.bianGua?.name ? ` → ${ws.analysis.dongBian.bianGua.name}` : " · 静卦"}`
    : "六爻排盘";

  return (
    <section
      className={`technique-sub-panel xy-liuyao liuyao-studio-root${viewMode === "pro" ? " is-pro" : " is-plain"}`}
      aria-label="六爻纳甲真实排盘"
      data-layout={desktop ? "desktop" : "mobile"}
      data-mode={viewMode}
    >
      {phone ? (
        <div className="liuyao-mobile-shell">
          {commandBar}
          {workspacePhase === "ritual" ? ritualStageNode : (
            <ResponsiveWorkbench
              desktopColumns="standard" title="六爻" className="xy-liuyao-workspace"
              workspaceTestId="liuyao-workspace" workspaceLayout="mobile"
              overlayClassName="xy-liuyao liuyao-studio-root technique-sub-panel xy-liuyao-mobile-overlay"
              peekSummary={mobilePeekSummary} settingsOpen={mobileSettingsOpen}
              onSettingsOpenChange={setMobileSettingsOpen} detailsOpen={mobileDetailsOpen}
              onDetailsOpenChange={setMobileDetailsOpen} desktopStageFirst
              stage={stageNode} details={deckContentNode} settings={settingsRailNode}
            />
          )}
        </div>
      ) : (
        <StudioWorkspaceShell
          className={`liuyao-studio-shell${workspacePhase === "ritual" ? " is-ritual-active" : ""}`}
          dataMode={viewMode} dataTestId="liuyao-workspace" commandBar={commandBar}
          stage={workspacePhase === "ritual" ? ritualStageNode : stageNode}
          deck={workspacePhase === "ritual" ? undefined : deckContentNode}
          settings={settingsRailNode} pinnedSidebar={isPinnedLeft}
          settingsDrawerOpen={settingsDrawerOpen} onSettingsDrawerClose={() => setSettingsDrawerOpen(false)}
          settingsDrawerTitle="六爻起卦与流派设置" settingsDrawerAriaLabel="六爻起卦与流派设置抽屉"
          settingsDrawerClassName="xy-liuyao liuyao-studio-root liuyao-settings-drawer"
          settingsFinalFocus={() => settingsTriggerRef.current}
          pinnedAriaLabel="六爻固定参数栏" stageAriaLabel="六爻卦盘主舞台" deckAriaLabel="六爻信息甲板"
        />
      )}
      <LiuYaoShenShaOptions
        open={shenshaForSource === ws.sourceKey}
        settings={ws.settings}
        onClose={() => setShenshaForSource(null)}
        finalFocus={() => shenshaButtonRef.current}
        setOption={ws.setOption}
        setMember={ws.setShenShaMember}
      />
      <AppModal
        open={resetForSource === ws.sourceKey}
        title="恢复默认断卦设置？" okText="恢复默认" cancelText="取消"
        onClose={() => setResetForSource(null)}
        finalFocus={() => resetButtonRef.current}
        onOk={() => {
          if (resetForSource !== ws.sourceKey) return;
          ws.setSettingsByUser(() => liuyaoSchoolsModule.normalizeLiuyaoSettings(null) as LiuYaoSettings);
          setResetForSource(null);
        }}
      >
        全部断卦设置将重置为出厂默认：流派、取法、神煞、显示与起卦习惯，以及占测事项、用神手选和本命年支。当前卦象不变。
      </AppModal>
    </section>
  );
}
