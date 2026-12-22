import { useMemo, useRef, useState } from "react";
import { AlertCircle, LogIn, RefreshCw, Settings, Sparkles, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SafeHtml } from "@/components/shared/SafeHtml";
import type { UserProfile } from "../../profile/profileManager";
import type { ChatMessage } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import "../ai-editorial-prose.css";
import type { AgentActionChip, AgentConversationTurn, OrchestrationResult, SynthesisCard } from "../agent/types";
import { AiAgentRun, type AiAgentActivity } from "../AiAgentRun";
import { AiComparisonCards } from "../AiComparisonCards";
import { AiEvidenceDialog, evidenceFromLink } from "../AiEvidenceDialog";
import { AiOrchestrationPanel } from "../AiOrchestrationPanel";
import { AiReviewNotes } from "../AiReviewNotes";
import { resolveCelestialChipClick } from "../celestialCitations";
import type { ChartAnchorRef } from "../provenanceContracts";
import type { TurnEvidenceEntry } from "../turnEvidence";
import { AgentFollowupBar } from "./AgentFollowupBar";
import { AgentSynthesisCard } from "./AgentSynthesisCard";
import { CelestialEntityPopover } from "./CelestialEntityPopover";
import { MobileArtifactCard } from "./MobileArtifactCard";
import type { MobileMessageActionTarget } from "./MobileMessageActionSheet";
import {
  MobileTurnOverlays,
  TurnAssistantActionBar,
  useLongPressAssistantTrigger,
} from "./MobileTurnOverlays";
import { AgentTimelineStrip } from "./AgentTimelineStrip";
import { UserTurnBubble } from "./UserTurnBubble";
import {
  buildTurnEnhancedHtml,
  buildTurnEvidenceMap,
  findTurnAssistantMessage,
  useTurnChartLinkage,
} from "./useTurnChartLinkage";
import styles from "./agent-hub.module.css";

export interface AgentTurnListProps {
  turns: AgentConversationTurn[];
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  liveOrchestration?: OrchestrationResult | null;
  mountedTechniques?: readonly string[];
  evidenceOwner?: string;
  busy: boolean;
  onFocusAnchor: (anchor?: ChartAnchorRef, kind?: string) => void;
  onRetryTurn: (turnId: string, query: string) => void;
  onEditAndResend?: (turnId: string, nextPrompt: string) => void;
  onCompareTurn?: (query: string) => void;
  onOpenSettings: () => void;
  onLogin?: () => void;
  onSaveArchive: () => void;
  onExportSummary: (card: SynthesisCard, turn: AgentConversationTurn) => void;
  onActionChip: (chip: AgentActionChip) => void;
  onSelectFollowup: (question: string) => void;
  onQuoteSnippet?: (snippet: string) => void;
  onActionFeedback?: (message: string) => void;
  onForkFromTurn?: (turnId: string) => void;
  onRewindTurn?: (turnId: string) => void;
  sessionMessages?: ChatMessage[];
  reviewingId?: string | null;
  onReviewMessage?: (msgId: string) => void;
  onRewriteMessage?: (msgId: string) => void;
  onComparisonAdopt?: (msgId: string, candidateId: string) => void;
  onComparisonJudge?: (msgId: string) => void;
  onComparisonMerge?: (msgId: string) => void;
  piActivity?: { id: string; state: AiAgentActivity } | null;
  piLive?: { text: string; reasoning: string } | null;
  onPiDecision?: (id: string, approved: boolean) => void;
  onPiRetryTurn?: (answerMsgId: string) => void;
}

export function AgentTurnList({
  turns,
  selfProfile,
  partnerProfile,
  liveOrchestration = null,
  mountedTechniques = [],
  evidenceOwner = "guest",
  busy,
  onFocusAnchor,
  onRetryTurn,
  onEditAndResend,
  onCompareTurn,
  onOpenSettings,
  onLogin,
  onSaveArchive,
  onExportSummary,
  onActionChip,
  onSelectFollowup,
  onQuoteSnippet,
  onActionFeedback,
  onForkFromTurn,
  onRewindTurn,
  sessionMessages = [],
  reviewingId = null,
  onReviewMessage,
  onRewriteMessage,
  onComparisonAdopt,
  onComparisonJudge,
  onComparisonMerge,
  piActivity = null,
  piLive = null,
  onPiDecision,
  onPiRetryTurn,
}: AgentTurnListProps) {
  const [citation, setCitation] = useState<{
    entry: TurnEvidenceEntry;
    trigger: HTMLElement;
    bundleId: string;
  } | null>(null);
  const [expandedStepsIds, setExpandedStepsIds] = useState<Record<string, boolean>>({});
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [sheetTarget, setSheetTarget] = useState<MobileMessageActionTarget | null>(null);
  const [posterTurn, setPosterTurn] = useState<AgentConversationTurn | null>(null);
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const listRootRef = useRef<HTMLDivElement>(null);
  const turnSignature = turns.map((t) => `${t.id}:${t.markdown?.length ?? 0}`).join("|");
  const linkage = useTurnChartLinkage(listRootRef, turnSignature);
  const longPressAssistant = useLongPressAssistantTrigger((turn) => setSheetTarget({ kind: "assistant", turn }));
  const effectiveOrchestration = [...turns].reverse().find((t) => t.orchestration)?.orchestration ?? liveOrchestration;

  const handleCopyTurn = (turnId: string, text: string, notice?: string) => {
    if (!text.trim()) return;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedTurnId(turnId);
      if (notice) onActionFeedback?.(notice);
      window.setTimeout(() => {
        setCopiedTurnId((curr) => (curr === turnId ? null : curr));
      }, 1800);
    }).catch(() => {});
  };

  const turnEntriesMap = useMemo(
    () => buildTurnEvidenceMap(turns, sessionMessages, evidenceOwner),
    [evidenceOwner, sessionMessages, turns],
  );

  const allEvidenceEntries = useMemo(() => Array.from(turnEntriesMap.values()).flat(), [turnEntriesMap]);

  return (
    <div ref={listRootRef} className="flex flex-col gap-5">
      {linkage.reverseHighlight && linkage.reverseMatchCount > 0 ? (
        <div className={styles.reverseSyncBar} role="status" aria-live="polite">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
            <span>
              右侧已定位「<strong>{linkage.reverseHighlight.label}</strong>」，在当前解读中照亮 {linkage.reverseMatchCount} 处关联段落
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="outline" size="xs" onClick={() => onSelectFollowup(linkage.reverseHighlight!.promptHint)}>
              追问此盘
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="清除关联高亮" onClick={linkage.clearReverseHighlight}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {turns.map((turn, turnIdx) => {
        const msg = findTurnAssistantMessage(sessionMessages, turn.id);
        const userMsg = sessionMessages.find(
          (m) => m.role === "user" && (m.id === turn.id || m.id === `${turn.id}-u`),
        );
        const entries = turnEntriesMap.get(turn.id) ?? [];
        const enhancedHtml = buildTurnEnhancedHtml({ turn, entries, liveOrchestration, mountedTechniques });

        return (
          <article key={turn.id} className={styles.turnBlock} aria-label="问策对话轮次">
            <UserTurnBubble
              turnId={turn.id}
              query={turn.query}
              partnerProfile={partnerProfile}
              busy={busy}
              copied={copiedTurnId === `${turn.id}-q`}
              msg={msg}
              userMsg={userMsg}
              editRequested={editingTurnId === turn.id}
              onEditRequestHandled={() => setEditingTurnId(null)}
              onLongPress={() => setSheetTarget({ kind: "user", turn })}
              onCopy={() => handleCopyTurn(`${turn.id}-q`, turn.query)}
              onEditAndResend={onEditAndResend}
              onRewindTurn={onRewindTurn}
              onForkFromTurn={onForkFromTurn}
            />

            <div className={styles.assistantWrap}>
              <AgentTimelineStrip
                turn={turn}
                onFocusAnchor={(anchor, kind) => onFocusAnchor(anchor, kind)}
              />

              {!msg?.comparison && enhancedHtml && (
                <div
                  className={`${styles.markdownBody} xy-editorial-prose`}
                  data-streaming={turn.status === "streaming" ? "true" : undefined}
                  onMouseOver={linkage.handleProseMouseOver}
                  onMouseOut={linkage.handleProseMouseOut}
                  onFocus={linkage.handleProseFocus}
                  {...longPressAssistant.bindTouch(turn)}
                  onClick={(event) => {
                    if (entries.length) {
                      const hit = evidenceFromLink(event, entries);
                      if (hit) {
                        setCitation({ ...hit, bundleId: msg?.id ?? `${turn.id}-a` });
                        return;
                      }
                    }
                    const resolved = resolveCelestialChipClick(event);
                    if (resolved) {
                      const isMobile = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
                      const chip = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.xy-celestial-chip") : null;
                      if (isMobile && chip) {
                        haptic("selection");
                        linkage.openForChip(chip, true);
                        return;
                      }
                      linkage.closePopoverNow();
                      onFocusAnchor(resolved.anchorRef, resolved.kind);
                    }
                  }}
                >
                  <SafeHtml html={enhancedHtml} />
                </div>
              )}

              {(turn.status === "error" || turn.status === "partial") && turn.errorMessage && (
                <Alert variant={turn.status === "error" ? "destructive" : "default"}>
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertTitle>{turn.status === "error" ? "推演遇到中断" : "回答未完全结束"}</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                    <span>{turn.errorMessage}</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => onRetryTurn(turn.id, turn.query)}
                      >
                        <RefreshCw className="size-3" aria-hidden="true" />
                        <span>重新推演</span>
                      </Button>
                      {/401|登录|授权/.test(turn.errorMessage) && onLogin && (
                        <Button type="button" variant="default" size="xs" onClick={onLogin}>
                          <LogIn className="size-3" aria-hidden="true" />
                          <span>重新登录</span>
                        </Button>
                      )}
                      <Button type="button" variant="ghost" size="xs" onClick={onOpenSettings}>
                        <Settings className="size-3" aria-hidden="true" />
                        <span>切换模型</span>
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              {msg?.partial && (
                <p className="text-[11px] text-xy-warning" role="status">
                  未完成 · {msg.interruption?.state === "stopped" ? "用户停止" : "回答中断（已保留残稿）"}
                </p>
              )}
              {!busy && msg?.interruption && msg.interruption.state !== "uncertain" && turnIdx === turns.length - 1 && onPiRetryTurn && (
                <div>
                  <Button type="button" variant="outline" size="xs" onClick={() => onPiRetryTurn(msg.id)}>
                    重试本轮
                  </Button>
                </div>
              )}
              {msg?.agentSteps && msg.agentSteps.length > 0 && (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-expanded={Boolean(expandedStepsIds[msg.id])}
                    onClick={() => setExpandedStepsIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                  >
                    工具步骤 · {msg.agentSteps.length}
                  </Button>
                  {expandedStepsIds[msg.id] && (
                    <section className="ai-agent-run" aria-label="工具问策">
                      <ol className="ai-agent-run__timeline" role="list" aria-label="工具步骤">
                        {msg.agentSteps.map((step, i) => (
                          <li key={`${step.label}-${i}`} className="ai-agent-run__step" data-state={step.state}>
                            <span className="ai-agent-run__rail" aria-hidden="true" />
                            <div className="ai-agent-run__step-body">
                              <div className="ai-agent-run__step-heading">
                                <strong>{step.label}</strong>
                                <span className="ai-agent-run__step-status">
                                  {step.state === "sent" ? "已纳入请求" : step.state === "approved" ? "已允许" : step.state === "denied" ? "已拒绝" : "失败"}
                                </span>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>
              )}

              {msg?.orchestration && <AiOrchestrationPanel data={msg.orchestration} />}

              {msg?.comparison && (
                <AiComparisonCards
                  comparison={msg.comparison}
                  busy={busy}
                  onAdopt={(id) => onComparisonAdopt?.(msg.id, id)}
                  onJudge={() => onComparisonJudge?.(msg.id)}
                  onMerge={() => onComparisonMerge?.(msg.id)}
                  onFocusAnchor={onFocusAnchor}
                />
              )}

              {msg?.rewriteOf && <p className="text-[11px] text-xy-text-muted">按审阅重写稿</p>}
              {msg?.supersededBy && sessionMessages.some((m) => m.id === msg.supersededBy) && (
                <p className="text-[11px] text-xy-text-muted">已按审阅重写；后续对话使用新稿</p>
              )}
              {msg && reviewingId === msg.id && (
                <p className="text-[11px] text-xy-text-secondary" role="status">正在审阅…</p>
              )}
              {msg?.review && (
                <AiReviewNotes
                  review={msg.review}
                  replaced={Boolean(msg.supersededBy && sessionMessages.some((m) => m.id === msg.supersededBy))}
                  busy={busy}
                  onRerun={() => onReviewMessage?.(msg.id)}
                  onRewrite={() => onRewriteMessage?.(msg.id)}
                />
              )}

              {turn.orchestration && turn.status !== "streaming" && (
                <MobileArtifactCard
                  turn={turn}
                  onFocusStage={(kind) => onFocusAnchor(undefined, kind)}
                />
              )}

              {turn.synthesisCards.length > 0 && (
                <AgentSynthesisCard
                  cards={turn.synthesisCards}
                  turnMarkdown={turn.markdown}
                  onFocusAnchor={onFocusAnchor}
                  onSaveArchive={onSaveArchive}
                  onExportSummary={(card) => onExportSummary(card, turn)}
                  onActionChip={onActionChip}
                />
              )}

              {turn.status !== "streaming" &&
                (Boolean(turn.markdown?.trim()) || turn.synthesisCards.length > 0) && (() => {
                  const plainReplyText =
                    turn.markdown?.trim() ||
                    turn.synthesisCards
                      .map((c) => [c.title, c.summary, ...c.consensus, ...c.divergence].filter(Boolean).join("。"))
                      .join("\n");
                  return (
                    <TurnAssistantActionBar
                      turn={turn}
                      plainReplyText={plainReplyText}
                      isCopied={copiedTurnId === turn.id}
                      busy={busy}
                      selfProfile={selfProfile}
                      msgId={msg?.id}
                      onCopy={() => handleCopyTurn(turn.id, plainReplyText)}
                      onRetry={() => onRetryTurn(turn.id, turn.query)}
                      onOpenSnippets={() => setSheetTarget({ kind: "assistant", turn, initialMode: "snippets" })}
                      onOpenPoster={() => setPosterTurn(turn)}
                      onForkFromTurn={onForkFromTurn}
                      onCompareTurn={onCompareTurn}
                      onReviewMessage={onReviewMessage}
                    />
                  );
                })()}

              {turn.followups.length > 0 && (
                <AgentFollowupBar
                  followups={turn.followups}
                  disabled={busy}
                  onSelectFollowup={onSelectFollowup}
                />
              )}
            </div>
          </article>
        );
      })}

      {(piActivity || piLive?.text) && (
        <article className={styles.turnBlock} aria-label="工具问策实时进度">
          <div className={styles.assistantBubble}>
            {piActivity && (
              <div role="region" aria-label="工具问策">
                {piActivity.state.phase === "approval" && (
                  <p className="mb-1 text-xs font-medium text-xy-text">待确认工具内容</p>
                )}
                <AiAgentRun activity={piActivity.state} onDecision={onPiDecision} />
              </div>
            )}
            {piLive?.text && <div className={styles.markdownBody}>{piLive.text}</div>}
          </div>
        </article>
      )}

      <CelestialEntityPopover
        preview={linkage.preview}
        orchestration={effectiveOrchestration}
        evidence={allEvidenceEntries}
        onMouseEnter={linkage.keepPopoverOpen}
        onMouseLeave={linkage.scheduleClose}
        onFocusAnchor={onFocusAnchor}
        onAskEntity={onSelectFollowup}
        onClose={linkage.closePopoverNow}
      />

      <AiEvidenceDialog
        citation={citation ? { entry: citation.entry, trigger: citation.trigger } : null}
        owner={evidenceOwner}
        bundleId={citation?.bundleId}
        onLocateAnchor={(anchor) => onFocusAnchor(anchor, anchor.kind)}
        onClose={() => setCitation(null)}
      />

      <MobileTurnOverlays
        sheetTarget={sheetTarget}
        posterTurn={posterTurn}
        selfProfile={selfProfile}
        busy={busy}
        onCloseSheet={() => setSheetTarget(null)}
        onClosePoster={() => setPosterTurn(null)}
        onOpenPoster={(turn) => setPosterTurn(turn)}
        onEditUserTurn={(turnId) => setEditingTurnId(turnId)}
        onCopyText={handleCopyTurn}
        onRewindTurn={onRewindTurn}
        onForkFromTurn={onForkFromTurn}
        onRetryTurn={onRetryTurn}
        onQuoteSnippet={onQuoteSnippet}
        onActionFeedback={onActionFeedback}
      />
    </div>
  );
}
