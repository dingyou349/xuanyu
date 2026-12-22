import React from "react";
import { ArrowLeft, FlaskConical, RotateCcw, Upload, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { SegmentedControl } from "../components/ui/segmented-control";
import { TabNavigation } from "../components/ui/tab-navigation";
import { LidianScriptToggle } from "../pages/lidian/LidianScriptToggle";
import { excludedKeys, techniqueLabelOf } from "./claimDraft";
import { claimFileBase } from "./claimText";
import { ArchiveLockSection, ReproHowToBox } from "./VerifyAuditPanels";
import { VerifyCaseOutcomeTab } from "./VerifyCaseOutcomeTab";
import { VerifyClaimList } from "./VerifyClaimList";
import { ExcludeCasesDialog, ReviseLockedDialog, TrashBinDialog, VersionsHistoryDialog } from "./VerifyDialogs";
import { VerifyPremiseEditor } from "./VerifyPremiseEditor";
import { VerifyResults } from "./VerifyResults";
import { VerifyStarterGallery } from "./VerifyStarterGallery";
import { downloadVerifyJson } from "./verifyFileActions";
import { VERIFY_PRESETS } from "./verifyPresets";
import { exportVerifyBundle } from "./verifyStore";
import { useVerifyWorkspace, type VerifyMainTab, type VerifyMobilePane } from "./useVerifyWorkspace";
import styles from "./verify-proof-desk.module.css";
import "./verify-workspace.css";

export interface VerifyWorkspaceProps {
  onBackToLidian?: () => void;
  onOpenDianjiPage?: () => void;
}

export function VerifyWorkspace({ onBackToLidian, onOpenDianjiPage }: VerifyWorkspaceProps) {
  const ws = useVerifyWorkspace(onOpenDianjiPage);
  const { selected, activeClaim } = ws;

  return (
    <div className="xy-verify-root" data-testid="verify-workspace">
      <header className="xy-verify-header">
        <div className="flex items-center gap-2.5">
          {onBackToLidian && (
            <Button variant="ghost" size="xs" onClick={onBackToLidian} aria-label="返回历典">
              <ArrowLeft className="size-3.5" />
              <span>历典</span>
            </Button>
          )}
          <FlaskConical className="size-5 text-xy-accent" />
          <h1 className="xy-verify-title">验证</h1>
        </div>
        <LidianScriptToggle />
      </header>

      <div className="xy-verify-nav">
        <TabNavigation<VerifyMainTab>
          aria-label="验证工作区切换"
          value={ws.mainTab}
          onValueChange={ws.setMainTab}
          items={[
            { value: "claims", label: `命题验证 (${ws.claims.length})` },
            { value: "outcomes", label: "事盘回访统计" },
          ]}
        />
        {ws.mainTab === "claims" && (
          <div className="flex flex-wrap items-center gap-2">
            <input ref={ws.importInputRef} type="file" accept=".json,.claim.json,.verify.json" hidden aria-hidden="true" onChange={ws.handleImportFile} />
            <input ref={ws.certInputRef} type="file" accept=".json" hidden aria-hidden="true" onChange={ws.handleVerifyCertificate} />
            <input ref={ws.sampleInputRef} type="file" accept=".csv,.tsv,.json,.jsonl" hidden aria-hidden="true" onChange={ws.handleSampleFile} />
            <Button size="xs" variant="outline" onClick={() => ws.importInputRef.current?.click()}>
              <Upload className="size-3.5" /> 导入命题 / 断语包
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => { ws.setTrashError(""); ws.setTrashDeleteId(null); ws.setTrashOpen(true); }}
            >
              <RotateCcw className="size-3.5" /> 回收站
            </Button>
          </div>
        )}
      </div>

      <div className="xy-verify-body">
        {ws.mainTab === "outcomes" ? (
          <VerifyCaseOutcomeTab />
        ) : (
          <>
            <div className="xy-verify-banner" data-testid="verify-library-stats">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 xy-telemetry-num">
                <span>断语库共 <strong>{ws.libStats.totalClaims}</strong> 条</span>
                <span>已预注册锁定 <strong>{ws.libStats.lockedClaims}</strong> 条</span>
                <span>
                  累计检验命题 <strong>{ws.libStats.totalTestedStatements}</strong> 次（显著 <strong>{ws.libStats.significantStatements}</strong> 次）
                </span>
              </div>
              <details className="text-[11px] text-xy-text-muted">
                <summary className="cursor-pointer select-none">统计检验与审计详情</summary>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 xy-telemetry-num">
                  <span>看结果后修订 <strong>{ws.libStats.revisedAfterSeeingResult}</strong> 次</span>
                  <span>α=0.01 偶然假阳性期望 ≈ <strong>{ws.libStats.expectedFalsePositivesAt01}</strong> 次</span>
                  <span>反抽屉效应审计：所有锁定与修订留档计入总检验数</span>
                </div>
              </details>
            </div>

            {ws.statusMsg && (
              <div
                role="status"
                className={`mb-4 flex items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                  ws.statusMsg.tone === "error"
                    ? "border-xy-danger bg-xy-surface text-xy-danger"
                    : ws.statusMsg.tone === "ok"
                      ? "border-xy-accent bg-xy-accent-soft text-xy-text"
                      : "border-xy-border-strong bg-xy-surface text-xy-text-secondary"
                }`}
              >
                <span>{ws.statusMsg.text}</span>
                <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭提示" onClick={() => ws.setStatusMsg(null)}>
                  <X className="size-3.5" />
                </Button>
              </div>
            )}

            <VerifyStarterGallery
              busy={Boolean(ws.runningId)}
              onQuickTry={ws.handleQuickTryPreset}
            />

            <div className={styles.deskWrap} data-testid="verify-proof-desk">
              <div className={styles.mobilePaneNav} data-testid="verify-mobile-pane-switch">
                <SegmentedControl<VerifyMobilePane>
                  ariaLabel="验证工作区分栏"
                  value={ws.mobilePane}
                  onValueChange={ws.setMobilePane}
                  options={[
                    { value: "list", label: `断语库 (${ws.claims.length})` },
                    { value: "editor", label: "编辑命题" },
                    { value: "evidence", label: "裁决证据" },
                  ]}
                />
              </div>
              <div className={`${styles.deskGrid}${ws.listCollapsed ? ` ${styles.deskGridCollapsed}` : ""}`}>
                <div className={`${styles.paneSlot}${ws.mobilePane !== "list" ? ` ${styles.mobilePaneHidden}` : ""}`}>
                  <VerifyClaimList
                    claims={ws.claims}
                    selectedId={selected?.id || ""}
                    onSelect={(id) => { ws.setSelectedId(id); ws.setMobilePane("editor"); }}
                    onCreate={ws.handleCreateBlank}
                    collapsed={ws.listCollapsed}
                    onToggleCollapse={() => ws.setListCollapsed((v) => !v)}
                    runningId={ws.runningId}
                    draftIds={ws.draftIds}
                    clearToken={ws.clearToken}
                    presetsSection={
                      <div className="mt-1 border-t border-xy-border pt-2.5">
                        <div className="mb-1.5 text-[11px] font-semibold text-xy-text-muted">示例与模板</div>
                        <div className="flex flex-col gap-1.5">
                          <button type="button" className="xy-verify-preset-item" onClick={ws.handleCreateExample}>
                            <div className="font-semibold text-xy-text">从一个例子开始（八字伤官）</div>
                            <div className="text-[11px] text-xy-text-muted">带完整判据的示例，点「先试 60 人」即可体验</div>
                          </button>
                          {VERIFY_PRESETS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className="xy-verify-preset-item"
                              onClick={() => ws.handleCreatePreset(p.name, p.claim)}
                            >
                              <div className="font-semibold text-xy-text">{p.name}</div>
                              <div className="text-[11px] leading-relaxed text-xy-text-muted">{p.summary}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    }
                  />
                </div>

                {selected && activeClaim ? (
                  <>
                    <div className={`${styles.paneSlot}${ws.mobilePane !== "editor" ? ` ${styles.mobilePaneHidden}` : ""}`}>
                      <VerifyPremiseEditor
                        entry={selected}
                        claim={activeClaim}
                        dirty={ws.dirty}
                        draftConflict={ws.draftConflict}
                        techOptions={ws.techOptions}
                        running={Boolean(ws.runningId)}
                        runningHere={ws.runningId === selected.id}
                        progress={ws.progress}
                        canUndo={ws.undoStack.past.length > 0}
                        canRedo={ws.undoStack.future.length > 0}
                        uploadedFileName={ws.uploadedFileName}
                        onEdit={ws.handleEditClaim}
                        onRename={ws.handleRename}
                        onSaveDraft={() => { ws.setPendingRunAfterSave(null); ws.setReviseDialogOpen(true); }}
                        onDiscardDraft={ws.handleDiscardDraft}
                        onUndo={ws.handleUndo}
                        onRedo={ws.handleRedo}
                        onRun={ws.handleRunRequest}
                        onStop={() => ws.abortRef.current?.abort()}
                        onLockNow={ws.handleLockNow}
                        onFocusArchive={() => ws.archiveRef.current?.focus()}
                        onOpenSource={selected.source ? ws.handleOpenSource : undefined}
                        onDuplicate={ws.handleDuplicate}
                        onExportClaim={() => downloadVerifyJson(`${claimFileBase(selected.title, selected.id)}.claim.json`, activeClaim)}
                        onExportBundle={() => downloadVerifyJson(`${claimFileBase(selected.title, selected.id)}.verify.json`, exportVerifyBundle(selected, ws.anonymizeExport))}
                        onImportTrigger={() => ws.importInputRef.current?.click()}
                        onOpenVersions={() => ws.setVersionsOpen(true)}
                        onDelete={ws.handleDelete}
                        onPickSampleFile={() => ws.sampleInputRef.current?.click()}
                      />
                    </div>

                    <div className={`${styles.paneSlot}${ws.mobilePane !== "evidence" ? ` ${styles.mobilePaneHidden}` : ""}`}>
                      <section className={styles.columnCard} aria-label="裁决与证据链" data-testid="verify-evidence-column">
                        <h2 className={styles.kicker}>裁决与证据链</h2>
                        {ws.enrichedRun ? (
                          <VerifyResults
                            run={ws.enrichedRun}
                            stale={ws.resultsStale}
                            phrases={ws.phrases}
                            techName={techniqueLabelOf}
                            excluded={excludedKeys(activeClaim)}
                            onExclude={(keys, names) => { ws.setExcludeDlg({ keys, names }); ws.setExcludeReason(""); }}
                            onOpenCase={ws.handleOpenCase}
                            refsFor={selected.lastRun ? ws.firstStId : ""}
                          />
                        ) : (
                          <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-6 text-center text-xs text-xy-text-muted">
                            尚未运行此命题。先点中栏「先试 60 人」核对判据命中，再点「运行」锁定并出正式裁决。
                          </div>
                        )}
                        <ReproHowToBox
                          title={selected.title}
                          onExportClaim={() => downloadVerifyJson(`${claimFileBase(selected.title, selected.id)}.claim.json`, activeClaim)}
                          onVerifyCertificate={() => ws.certInputRef.current?.click()}
                        />
                        <ArchiveLockSection
                          entry={selected}
                          archiveRef={ws.archiveRef}
                          anonymizeExport={ws.anonymizeExport}
                          onToggleAnonymize={ws.setAnonymizeExport}
                          onExportBundle={() => downloadVerifyJson(`${claimFileBase(selected.title, selected.id)}.verify.json`, exportVerifyBundle(selected, ws.anonymizeExport))}
                          onOpenVersions={() => ws.setVersionsOpen(true)}
                        />
                      </section>
                    </div>
                  </>
                ) : (
                  <div className={`${styles.columnCard} col-span-2 items-center py-12 text-center text-xs text-xy-text-muted`}>
                    选择左侧断语，或点击「新建」开始验证。
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <ReviseLockedDialog
        open={ws.reviseDialogOpen}
        reason={ws.reviseReason}
        onOpenChange={(open) => { ws.setReviseDialogOpen(open); if (!open) ws.setPendingRunAfterSave(null); }}
        onReasonChange={ws.setReviseReason}
        onConfirm={ws.handleConfirmRevision}
      />
      <ExcludeCasesDialog
        open={Boolean(ws.excludeDlg)}
        keys={ws.excludeDlg?.keys || []}
        names={ws.excludeDlg?.names || {}}
        reason={ws.excludeReason}
        onOpenChange={(open) => { if (!open) ws.setExcludeDlg(null); }}
        onReasonChange={ws.setExcludeReason}
        onConfirm={ws.handleConfirmExclude}
      />
      <VersionsHistoryDialog
        open={ws.versionsOpen}
        entry={selected}
        techOptions={ws.techOptions}
        onOpenChange={ws.setVersionsOpen}
        onCreateFromVersion={ws.handleCreateFromVersion}
      />
      <TrashBinDialog
        open={ws.trashOpen}
        trash={ws.trash}
        trashError={ws.trashError}
        trashDeleteId={ws.trashDeleteId}
        onOpenChange={ws.setTrashOpen}
        onRestore={ws.handleRestoreTrash}
        onAskPermanentDelete={(id) => { ws.setTrashDeleteId(id); ws.setTrashError(""); }}
        onCancelPermanentDelete={() => { ws.setTrashDeleteId(null); ws.setTrashError(""); }}
        onConfirmPermanentDelete={ws.handleConfirmPermanentDelete}
      />
    </div>
  );
}
