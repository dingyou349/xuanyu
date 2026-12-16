import { useMemo, useState } from "react";
import { AlertCircle, Check, Copy, GitBranch, LogIn, RefreshCw, RotateCcw, Settings } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SafeHtml } from "@/components/shared/SafeHtml";
import type { UserProfile } from "../../profile/profileManager";
import type { ChatMessage } from "../../aiModelService";
import { renderMarkdown } from "../../xuanshi/xuanshiMarkdown";
import type { AgentActionChip, AgentConversationTurn, SynthesisCard } from "../agent/types";
import { AiAgentRun, type AiAgentActivity } from "../AiAgentRun";
import { AiComparisonCards } from "../AiComparisonCards";
import { AiEvidenceDialog, evidenceFromLink } from "../AiEvidenceDialog";
import { AiOrchestrationPanel } from "../AiOrchestrationPanel";
import { AiReviewNotes } from "../AiReviewNotes";
import { enhanceCelestialCitationsHtml, resolveCelestialChipClick } from "../celestialCitations";
import type { ChartAnchorRef } from "../provenanceContracts";
import { closeStreamingInlineMd } from "../reportMarkdownNormalize";
import { answerEvidenceMarkdown, readTurnEvidence, type TurnEvidenceEntry } from "../turnEvidence";
import { AgentFollowupBar } from "./AgentFollowupBar";
import { AgentSynthesisCard } from "./AgentSynthesisCard";
import { MobileArtifactCard } from "./MobileArtifactCard";
import { AiVoiceReadAloudControl } from "../voice/AiVoiceReadAloudControl";
import { AgentTimelineStrip } from "./AgentTimelineStrip";
import styles from "./agent-hub.module.css";

export interface AgentTurnListProps {
  turns: AgentConversationTurn[];
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  evidenceOwner?: string;
  busy: boolean;
  onFocusAnchor: (anchor?: ChartAnchorRef, kind?: string) => void;
  onRetryTurn: (query: string) => void;
  onOpenSettings: () => void;
  onLogin?: () => void;
  onSaveArchive: () => void;
  onExportSummary: (card: SynthesisCard, turn: AgentConversationTurn) => void;
  onActionChip: (chip: AgentActionChip) => void;
  onSelectFollowup: (question: string) => void;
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
  evidenceOwner = "guest",
  busy,
  onFocusAnchor,
  onRetryTurn,
  onOpenSettings,
  onLogin,
  onSaveArchive,
  onExportSummary,
  onActionChip,
  onSelectFollowup,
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

  const handleCopyTurn = (turnId: string, text: string) => {
    if (!text.trim()) return;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedTurnId(turnId);
      window.setTimeout(() => {
        setCopiedTurnId((curr) => (curr === turnId ? null : curr));
      }, 1800);
    }).catch(() => {});
  };

  const turnEntriesMap = useMemo(() => {
    const map = new Map<string, TurnEvidenceEntry[]>();
    for (const turn of turns) {
      if (!turn.markdown || !/【(?:本机)?依据:|[\[【]\s*E[1-9]/i.test(turn.markdown)) continue;
      const msg =
        sessionMessages.find((m) => m.role === "assistant" && (m.id === turn.id || m.id === `${turn.id}-a`)) ??
        (() => {
          const uIdx = sessionMessages.findIndex((m) => m.id === turn.id || m.id === `${turn.id}-u`);
          return uIdx >= 0 && sessionMessages[uIdx + 1]?.role === "assistant" ? sessionMessages[uIdx + 1] : undefined;
        })();
      const candidates = [msg?.id, `${turn.id}-a`, turn.id].filter((v): v is string => Boolean(v));
      let entries: TurnEvidenceEntry[] = [];
      for (const ansId of candidates) {
        const owned = readTurnEvidence(evidenceOwner, ansId);
        entries = owned.length ? owned : readTurnEvidence("guest", ansId);
        if (entries.length) break;
      }
      if (entries.length) map.set(turn.id, entries);
    }
    return map;
  }, [evidenceOwner, sessionMessages, turns]);

  return (
    <>
      {turns.map((turn, turnIdx) => {
        const msg =
          sessionMessages.find(
            (m) => m.role === "assistant" && (m.id === turn.id || m.id === `${turn.id}-a`),
          ) ??
          (() => {
            const uIdx = sessionMessages.findIndex((m) => m.id === turn.id || m.id === `${turn.id}-u`);
            return uIdx >= 0 && sessionMessages[uIdx + 1]?.role === "assistant"
              ? sessionMessages[uIdx + 1]
              : undefined;
          })();
        const userMsg = sessionMessages.find(
          (m) => m.role === "user" && (m.id === turn.id || m.id === `${turn.id}-u`),
        );
        const entries = turnEntriesMap.get(turn.id) ?? [];
        const evidenceMd =
          turn.markdown && entries.length
            ? answerEvidenceMarkdown(closeStreamingInlineMd(turn.markdown), entries)
            : turn.markdown
              ? closeStreamingInlineMd(turn.markdown)
              : "";
        const rawHtml = evidenceMd ? renderMarkdown(evidenceMd, { escapeHtml: true }) : "";
        const enhancedHtml = rawHtml
          ? enhanceCelestialCitationsHtml(rawHtml, {
              mountedTechniques: turn.plan?.recommendedTechniques.map((t) => t.key) ?? [],
              chartKind: turn.orchestration?.projection.primaryKind,
            })
          : "";

        return (
          <article key={turn.id} className={styles.turnBlock} aria-label="问策对话轮次">
            <div className={styles.userBubbleWrap}>
              <div className={styles.userBubble}>{turn.query}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-xy-text-muted">
                <span>{selfProfile?.name || "命主"}</span>
                {partnerProfile && (
                  <Badge variant="outline" size="xs">
                    合盘：{partnerProfile.name}
                  </Badge>
                )}
                {onRewindTurn && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="回退到此消息"
                    title="回退到此消息"
                    disabled={busy}
                    onClick={() => onRewindTurn(turn.id)}
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                  </Button>
                )}
                {onForkFromTurn && msg?.rewriteOf && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="从此消息创建分支"
                    title="从原稿创建分支"
                    disabled={busy}
                    onClick={() => onForkFromTurn(msg.rewriteOf!)}
                  >
                    <GitBranch className="size-3" aria-hidden="true" />
                  </Button>
                )}
                {onForkFromTurn && msg && userMsg && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="从此提问创建分支"
                    title="从此提问创建分支"
                    disabled={busy}
                    onClick={() => onForkFromTurn(userMsg.id)}
                  >
                    <GitBranch className="size-3" aria-hidden="true" />
                  </Button>
                )}
                {onForkFromTurn && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="从此消息创建分支"
                    title="从此消息创建分支"
                    disabled={busy}
                    onClick={() => onForkFromTurn(msg?.id ?? turn.id)}
                  >
                    <GitBranch className="size-3" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <div className={styles.assistantWrap}>
              <AgentTimelineStrip
                turn={turn}
                onFocusAnchor={(anchor, kind) => onFocusAnchor(anchor, kind)}
              />

              {!msg?.comparison && enhancedHtml && (
                <div
                  className={styles.markdownBody}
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
                        onClick={() => onRetryTurn(turn.query)}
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
                  const isCopied = copiedTurnId === turn.id;
                  return (
                    <div className={styles.actionRow}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        motionPreset="none"
                        aria-label={isCopied ? "已复制回答" : "复制回答"}
                        onClick={() => handleCopyTurn(turn.id, plainReplyText)}
                      >
                        {isCopied ? <Check className="size-3.5 text-xy-accent" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                        <span>{isCopied ? "已复制" : "复制"}</span>
                      </Button>
                      <AiVoiceReadAloudControl text={plainReplyText} disabled={busy} />
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        motionPreset="none"
                        aria-label="重新生成回答"
                        disabled={busy}
                        onClick={() => onRetryTurn(turn.query)}
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        <span>重试</span>
                      </Button>
                    </div>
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

      <AiEvidenceDialog
        citation={citation ? { entry: citation.entry, trigger: citation.trigger } : null}
        owner={evidenceOwner}
        bundleId={citation?.bundleId}
        onLocateAnchor={(anchor) => onFocusAnchor(anchor, anchor.kind)}
        onClose={() => setCitation(null)}
      />
    </>
  );
}
