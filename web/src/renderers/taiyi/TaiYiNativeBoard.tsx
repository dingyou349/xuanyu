import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import type { Chart } from "../../types";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { CanvasFloatControls } from "../../components/workbench/CanvasFloatControls";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildTaiyiProSummary } from "./taiyiPlainInsights";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { usePanZoomViewport } from "../../hooks/usePanZoomViewport";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import "../../components/workbench/workbench-canvas.css";
import { ToastNotice } from "../../components/shared";
import { TaiyiBoardSvg, TAIYI_MARK_LEGEND } from "./TaiyiBoardSvg";
import { TaiyiLifeBoard } from "./TaiyiLifeBoard";
import { TaiyiDeckTabs } from "./TaiyiDeckTabs";
import { TaiyiCaseSaveModal, TaiyiSettingsRail } from "./TaiyiSettingsRail";
import { useTaiyiWorkspace } from "./useTaiyiWorkspace";
import { displayText, type TaiyiChartInput, type TaiyiSearchContext } from "./taiyiTypes";
import "./taiyi-native-board.css";

export type { TaiyiSearchContext };

export interface TaiYiNativeBoardProps {
  chart?: TaiyiChartInput;
  zeriMode?: boolean;
  renderZeriSearch?: (readContext: () => TaiyiSearchContext) => ReactNode;
  onWorkspaceChange?(current: Chart): void;
}

export function TaiYiNativeBoard({
  chart,
  zeriMode = false,
  renderZeriSearch,
  onWorkspaceChange,
}: TaiYiNativeBoardProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const ws = useTaiyiWorkspace({ chart, zeriMode, phone, onWorkspaceChange });
  const panZoom = usePanZoomViewport(phone, `taiyi-${ws.sourceKey}`);
  const { pan, isLifeStyle, juText } = ws;

  return (
    <ResultShell
      kind="taiyi"
      className="taiyi-native-board"
      ariaLabel="太乙神数真实排盘"
      title="太乙神数"
      state={
        ws.corruptCase
          ? { error: "已保存太乙盘面与参数不一致，请检查设置并重新起盘。", alertClassName: "taiyi-native-alert" }
          : !pan
            ? ws.backendPending && ws.hasDate
              ? { loading: true, loadingText: "正在读取太乙结果…" }
              : {
                  error: ws.backendError || ws.computedError || "太乙结果没有可显示的盘面",
                  alertClassName: "taiyi-native-alert",
                }
            : null
      }
    >
      <ToastNotice message={ws.caseMessage} tone="success" onConsumed={() => ws.setCaseMessage("")} />
      <DualPersonaStudioFrame
        studio="taiyi"
        title={zeriMode ? "太乙择日" : "太乙神数"}
        testId="taiyi-dual-studio"
        guideSummary={ws.taiyiPlainModel.guideLine}
        commandCenter={
          <span className="xy-telemetry-num text-xs text-xy-text-secondary">
            {isLifeStyle ? pan?.zhao || "十二宫命法盘" : juText || "太乙十六宫"}
            {!isLifeStyle && pan?.homeCal != null ? ` · 主${displayText(pan.homeCal)} / 客${displayText(pan.awayCal)}` : ""}
          </span>
        }
        getSummaryText={() =>
          buildTaiyiProSummary({
            pan,
            juText,
            victory: ws.victory,
            geju: ws.geju,
            snapshotLines: ws.derivedSuccess?.snapshot,
          })
        }
        aiPrompt={ws.taiyiPlainModel.aiPrompts[0]?.prompt}
        plainDeck={({ setViewMode }) => (
          <StudioPlainInsightDeck
            model={ws.taiyiPlainModel}
            onSwitchToPro={() => setViewMode("pro")}
            onFocusItem={(idx) => {
              const parsed = Number(idx);
              if (Number.isInteger(parsed) && parsed >= 0) ws.selectPalace(parsed);
            }}
            selectedFocusId={ws.selectedPalace !== null ? String(ws.selectedPalace) : null}
            testId="taiyi-plain-deck"
          />
        )}
      >
        {!zeriMode && (
          <TechniqueQuickFunctions
            kind="taiyi"
            label="太乙"
            save
            hasResult={ws.canSaveCase && !ws.caseBusy}
            onSave={ws.openCase}
            actions={[
              { label: "起盘", onClick: ws.recalculate },
              { label: "此刻起局", onClick: ws.plotNow },
            ]}
          />
        )}
        <ResponsiveWorkbench
          desktopColumns="standard"
          desktopFill
          title={zeriMode ? "太乙择日" : "太乙"}
          className="taiyi-native-workspace"
          overlayClassName="taiyi-native-mobile-overlay"
          mobilePresentation={zeriMode ? "sheet" : "map-sheet"}
          peekSummary={
            pan
              ? isLifeStyle
                ? `十二宫命法盘${pan.zhao ? ` · ${pan.zhao}` : ""}`
                : [juText, pan.homeCal ? `主${displayText(pan.homeCal)}` : "", pan.awayCal ? `客${displayText(pan.awayCal)}` : ""]
                    .filter(Boolean)
                    .join(" · ")
              : undefined
          }
          showDetails={Boolean(pan)}
          detailsOpen={ws.detailsOpen}
          onDetailsOpenChange={(open) => {
            if (open) ws.palaceTrigger.current = null;
            ws.setDetailsOpen(open);
          }}
          detailsFinalFocus={() => (ws.palaceTrigger.current?.isConnected ? ws.palaceTrigger.current : null)}
          settings={
            <TaiyiSettingsRail
              sourceKey={ws.sourceKey}
              zeriMode={zeriMode}
              renderZeriSearch={renderZeriSearch}
              timePlace={ws.timePlace}
              activeCastPlace={ws.activeCastPlace}
              onCastPlaceChange={ws.setCastPlaceValue}
              onApplyCastPlace={ws.applyCastPlaceValue}
              sex={ws.sex}
              onSexChange={ws.setSex}
              style={ws.style}
              isLifeStyle={isLifeStyle}
              onStyleChange={ws.setStyle}
              timeBasis={ws.timeBasis}
              onTimeBasisChange={ws.setTimeBasis}
              after23={ws.after23}
              lateZi={ws.lateZi}
              onAfter23Change={ws.setAfter23}
              gameTheory={ws.gameTheory}
              onGameTheoryChange={ws.setGameTheory}
              showBoardMark={ws.showBoardMark}
              onShowBoardMarkChange={ws.setShowBoardMark}
              tn={ws.tn}
              onTnChange={ws.setTn}
              yearBound={ws.yearBound}
              onYearBoundChange={ws.setYearBound}
              dayConst={ws.dayConst}
              onDayConstChange={ws.setDayConst}
              school={ws.school}
              onSchoolAxisChange={ws.setSchoolAxis}
              canSaveCase={ws.canSaveCase}
              onRecalculate={ws.recalculate}
              onOpenCase={ws.openCase}
            />
          }
          stage={
            pan ? (
              <main className="taiyi-native-stage" data-testid="taiyi-stage" aria-label="太乙排盘舞台">
                <Card as="section" size="sm" className="taiyi-native-stage-card min-w-0 gap-0 py-0">
                  <SectionHeader
                    className="taiyi-stage-head"
                    titleAs="h3"
                    title={isLifeStyle ? "十二宫命法盘" : "太乙十六宫"}
                    description={isLifeStyle ? pan.zhao : juText}
                  />
                  <div data-testid={ws.display.degraded ? "taiyi-backend-degraded" : "taiyi-backend-ok"}>
                    {ws.display.degraded && !isLifeStyle && (
                      <ResultFeedback
                        className="taiyi-native-meta px-3 pb-1"
                        loading={ws.backendPending && !ws.restoredCase}
                        loadingText="正在读取完整结果，当前显示本地基盘。"
                        status={!ws.backendPending ? "当前显示本地基盘，方位与判读以完整结果为准。" : undefined}
                      />
                    )}
                  </div>
                  <div
                    ref={phone ? panZoom.viewportRef : undefined}
                    className="taiyi-native-chart-viewport xy-pan-zoom-stage"
                    data-zoomed={phone && panZoom.zoomed ? "true" : undefined}
                    {...(phone ? panZoom.viewportEvents : {})}
                  >
                    <div ref={phone ? panZoom.contentRef : undefined} className="xuanyu-taiyi-board-host xy-pan-zoom-content">
                      {isLifeStyle ? (
                        <TaiyiLifeBoard pan={pan} pending={ws.backendPending && !ws.restoredCase} />
                      ) : (
                        <TaiyiBoardSvg
                          pan={pan}
                          showBoardMark={ws.showBoardMark}
                          selectedPalace={ws.selectedPalace}
                          onSelectPalace={ws.selectPalace}
                          gejuList={ws.geju}
                        />
                      )}
                    </div>
                    {phone && (
                      <CanvasFloatControls
                        aboveSheet
                        zoomed={panZoom.zoomed}
                        onResetZoom={panZoom.resetView}
                        onNow={!zeriMode ? ws.plotNow : undefined}
                        onQuickAsk={() =>
                          requestQuickAsk({
                            origin: "workbench",
                            prompt:
                              ws.selectedPalace !== null && pan?.palace16?.[ws.selectedPalace]?.palace
                                ? `请结合当前太乙盘，解读「${pan.palace16[ws.selectedPalace].palace}」的星神临宫与主客吉凶。`
                                : undefined,
                          })
                        }
                      />
                    )}
                  </div>
                  {!isLifeStyle && (
                    <footer className="taiyi-stage-footer">
                      {[
                        ["主算", pan.homeCal],
                        ["客算", pan.awayCal],
                        ["定算", pan.setCal],
                      ].map(([label, value]) => (
                        <KeyValueRow key={String(label)} className="taiyi-stage-metric" label={String(label)} value={displayText(value)} />
                      ))}
                      {ws.showBoardMark && (
                        <ul className="taiyi-stage-legend" aria-label="盘面图例">
                          {TAIYI_MARK_LEGEND.map(({ mark, name, color }) => (
                            <li key={mark}>
                              <b style={{ color }} aria-hidden="true">
                                {mark}
                              </b>
                              {name}
                            </li>
                          ))}
                        </ul>
                      )}
                    </footer>
                  )}
                </Card>
              </main>
            ) : null
          }
          details={
            pan ? (
              <TaiyiDeckTabs
                deckRef={ws.deckRef}
                phone={phone}
                pan={pan}
                style={ws.style}
                yearBound={ws.yearBound}
                dayConst={ws.dayConst}
                isLifeStyle={isLifeStyle}
                timeBasis={ws.timeBasis}
                after23={ws.after23}
                timePlace={ws.timePlace}
                latitude={ws.latitude}
                longitude={ws.longitude}
                juText={juText}
                dun={ws.dun}
                gameLabel={ws.gameLabel}
                schoolBasis={ws.schoolBasis}
                backendPending={ws.backendPending}
                derived={ws.derived}
                derivedSuccess={ws.derivedSuccess}
                shuli={ws.shuli}
                geju={ws.geju}
                victory={ws.victory}
                shiJing={ws.shiJing}
                heShen={ws.heShen}
                shenSuanEntries={ws.shenSuanEntries}
                branch12={ws.branch12}
                palace16={ws.palace16}
                visibleTabs={ws.visibleTabs}
                activeTab={ws.activeTab}
                onActiveTabChange={ws.setActiveTab}
                palaceDetail={ws.palaceDetail}
                onSelectPalace={ws.selectPalace}
                onClearPalace={() => {
                  ws.setSelectedPalace(null);
                  if (phone) ws.setDetailsOpen(false);
                }}
              />
            ) : null
          }
        />
      </DualPersonaStudioFrame>
      {!zeriMode && ws.quickError && (
        <p className="taiyi-native-alert" role="alert">
          {ws.quickError}
        </p>
      )}
      <TaiyiCaseSaveModal
        open={ws.caseOpen}
        busy={ws.caseBusy}
        canSaveCase={ws.canSaveCase}
        caseName={ws.caseName}
        caseNotes={ws.caseNotes}
        caseError={ws.caseError}
        timePlace={ws.timePlace}
        latitude={ws.latitude}
        longitude={ws.longitude}
        onCaseNameChange={ws.setCaseName}
        onCaseNotesChange={ws.setCaseNotes}
        onClose={() => ws.setCaseOpen(false)}
        onSave={() => void ws.saveCase()}
      />
    </ResultShell>
  );
}
