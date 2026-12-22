import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ArrowDown, LoaderCircle } from "lucide-react";
import type { ChatMessage, ChatMessageModelInfo, CustomApiProfile } from "../aiModelService";
import { triggerHaptic } from "../platform/tauriBridge";
import type { AiAgentActivity } from "./AiAgentRun";
import { AiEvidenceDialog } from "./AiEvidenceDialog";
import { AiPosterModal } from "./AiPosterModal";
import { SolarTermEpoch, useSolarTerm } from "./AiSolarTermChrome";
import type { AgentActionChip, SynthesisCard } from "./agent/types";
import type { ResolvedCelestialChipPayload } from "./celestialCitations";
import { dispatchOracleProject, type OracleProjectPayload } from "./oracleBridge";
import type { ChartAnchorRef, TurnProvenanceRecord } from "./provenanceContracts";
import { AiAnswerFooter } from "./stream/AiAnswerFooter";
import { AiAssistantMessageBody, AiLiveStreamingRow, AiUserStreamRow } from "./stream/AiStreamBubble";
import {
  buildConfiguredCustomModels,
  getDynamicSubtitle,
  NOVICE_MASTER_PROMPT,
  resolveAssistantMessageContext,
  useChatStreamScroll,
  useHydratedEvidenceMap,
} from "./stream/chatStreamHelpers";
import type { RegenerateModelTarget } from "./turn/turnRegenerate";
import type { TurnEvidenceEntry } from "./turnEvidence";

export { getDynamicSubtitle, NOVICE_MASTER_PROMPT };

export interface AiCitationSelectionPayload extends ResolvedCelestialChipPayload {
  entry?: TurnEvidenceEntry;
  provenance?: TurnProvenanceRecord;
  messageId?: string;
  openEvidenceDialog?: () => void;
}

export interface AiNoModelPreview {
  title: string;
  message: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
}

export interface AiChatStreamViewProps {
  chatMessages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  streamingReasoning: string;
  streamingStartedAt?: number;
  streamingFirstTokenAt?: number;
  streamingModelInfo?: ChatMessageModelInfo | null;
  agentActivity?: React.ReactNode;
  liveAgentActivity?: AiAgentActivity | null;
  onAgentDecision?: (id: string, approved: boolean) => void;
  onProjectCitation?: (payload: OracleProjectPayload) => void;
  onSelectCitation?: (payload: AiCitationSelectionPayload) => void;
  onReopenChartFromProvenance?: (provenance: TurnProvenanceRecord) => void;
  fontSizeMode?: "normal" | "large";
  awaitingToolDecision?: boolean;
  onPromptSelect?: (prompt: string) => void;
  onSendFollowup?: (prompt: string) => void;
  opening?: ReactNode;
  waitingLabel?: string;
  chartName?: string;
  chartDate?: string;
  comparisonRunning?: boolean;
  onComparisonAdopt?: (messageId: string, candidateId: string) => void;
  onComparisonJudge?: (messageId: string) => void;
  onComparisonMerge?: (messageId: string) => void;
  onBranch?: (messageId: string) => void;
  onRewind?: (messageId: string) => void;
  onReview?: (messageId: string) => void;
  onRewrite?: (messageId: string) => void;
  reviewingId?: string | null;
  evidenceOwner?: string;
  onRetryTurn?: (messageId: string) => void;
  onRegenerateTurn?: (messageId: string, target?: RegenerateModelTarget) => void;
  onSelectVariant?: (messageId: string, index: number) => void;
  providers?: CustomApiProfile[];
  serverModels?: string[];
  serverModelWeights?: Record<string, number>;
  activeServerModel?: string;
  hasSession?: boolean;
  onOpenCustomConfig?: () => void;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
  onOpenUsage?: () => void;
  canSaveReport?: (messageId: string) => boolean;
  onSaveReport?: (messageId: string) => void;
  synthesisCardsForMessage?: (msg: ChatMessage, index: number) => SynthesisCard[] | undefined;
  structuredFollowupsForMessage?: (msg: ChatMessage, index: number) => string[] | undefined;
  noModelPreview?: AiNoModelPreview | null;
  onFocusStageAnchor?: (anchor?: ChartAnchorRef, kind?: string) => void;
  onExportSummary?: (card: SynthesisCard, msg: ChatMessage) => void;
  onActionChip?: (chip: AgentActionChip) => void;
}

export function AiChatStreamView({
  chatMessages,
  isStreaming,
  streamingText,
  streamingReasoning,
  streamingStartedAt,
  streamingFirstTokenAt,
  streamingModelInfo,
  agentActivity,
  liveAgentActivity,
  onAgentDecision,
  onProjectCitation,
  onSelectCitation,
  onReopenChartFromProvenance,
  fontSizeMode = "normal",
  awaitingToolDecision = false,
  onPromptSelect,
  onSendFollowup,
  opening,
  waitingLabel = "正在生成回答",
  chartName = "命主",
  chartDate = "命盘档案",
  comparisonRunning = false,
  onComparisonAdopt,
  onComparisonJudge,
  onComparisonMerge,
  onBranch,
  onRewind,
  onReview,
  onRewrite,
  reviewingId,
  evidenceOwner,
  onRetryTurn,
  onRegenerateTurn,
  onSelectVariant,
  providers = [],
  serverModels = [],
  serverModelWeights,
  activeServerModel,
  hasSession = false,
  onOpenCustomConfig,
  onOpenAuth,
  onOpenSubscription,
  onOpenUsage,
  canSaveReport,
  onSaveReport,
  synthesisCardsForMessage,
  structuredFollowupsForMessage,
  noModelPreview,
  onFocusStageAnchor,
  onExportSummary,
  onActionChip,
}: AiChatStreamViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [regenPopoverId, setRegenPopoverId] = useState<string | null>(null);
  const [morePopoverId, setMorePopoverId] = useState<string | null>(null);
  const [citation, setCitation] = useState<{
    owner: string;
    answerId: string;
    bundleId: string;
    provenance?: TurnProvenanceRecord;
    entry: TurnEvidenceEntry;
    trigger: HTMLElement;
  } | null>(null);
  const [openProvenanceIds, setOpenProvenanceIds] = useState<Record<string, boolean>>({});
  const [posterData, setPosterData] = useState<{ content: string; prompt?: string } | null>(null);
  const solarTerm = useSolarTerm();
  const hydratedEvidenceMap = useHydratedEvidenceMap(chatMessages, evidenceOwner);
  const firstMessageAt = chatMessages[0]?.createdAt ? new Date(chatMessages[0].createdAt) : undefined;
  const { scrollEndRef, showJumpToLatest, handleScroll, jumpToLatest } = useChatStreamScroll({
    chatMessages,
    isStreaming,
    streamingText,
    streamingReasoning,
    agentActivity,
    awaitingToolDecision,
  });

  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current); }, []);
  const handleCopy = async (id: string, text: string) => {
    triggerHaptic("selection");
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => { setCopiedId(null); copyTimerRef.current = null; }, 2000);
    } catch { /* clipboard denied */ }
  };

  const handleOpenPoster = (content: string, msgIndex: number) => {
    triggerHaptic("selection");
    let userPrompt = "";
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (chatMessages[i]?.role === "user") {
        userPrompt = chatMessages[i].content;
        break;
      }
    }
    setPosterData({ content, prompt: userPrompt });
  };

  const configuredCustomModels = buildConfiguredCustomModels(providers);
  const hasMessages = chatMessages.length > 0 || isStreaming;

  return (
    <div className={`ai-chat-stream-container${!hasMessages ? " is-opening" : ""}`} data-ai-chat-surface="1">
      <div className={`ai-messages-scroll-area font-size-${fontSizeMode}`} onScroll={handleScroll}>
        {!hasMessages && opening && <div className="ai-opening-lane">{opening}</div>}

        <div className={`ai-thread-inner${hasMessages ? "" : " is-empty"}`}>
          {hasMessages && <SolarTermEpoch state={solarTerm} at={firstMessageAt} />}

          {noModelPreview && (
            <Alert variant="default" className="my-2">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>{noModelPreview.title}</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{noModelPreview.message}</span>
                <div className="flex flex-wrap gap-2">
                  {noModelPreview.onPrimary && (
                    <ShadcnButton type="button" size="xs" variant="default" onClick={noModelPreview.onPrimary}>
                      {noModelPreview.primaryLabel || "先排出真盘概览"}
                    </ShadcnButton>
                  )}
                  {noModelPreview.onSecondary && (
                    <ShadcnButton type="button" size="xs" variant="outline" onClick={noModelPreview.onSecondary}>
                      {noModelPreview.secondaryLabel || "去设置模型 / 登录"}
                    </ShadcnButton>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {chatMessages.map((msg, index) => {
            if (msg.role === "user") {
              return (
                <AiUserStreamRow
                  key={msg.id}
                  msg={msg}
                  isStreaming={isStreaming}
                  onBranch={onBranch}
                  onRewind={onRewind}
                />
              );
            }

            const canFollowup =
              Boolean(onSendFollowup || onPromptSelect) &&
              !isStreaming &&
              index === chatMessages.length - 1;
            const structuredFollowups = canFollowup ? structuredFollowupsForMessage?.(msg, index) : undefined;
            const synthesisCards = synthesisCardsForMessage?.(msg, index);
            const resolved = resolveAssistantMessageContext({
              msg,
              index,
              chatMessages,
              isStreaming,
              evidenceOwner,
              hydratedEvidenceMap,
              canFollowup,
              structuredFollowups,
            });
            const actionsOpen = regenPopoverId === msg.id || morePopoverId === msg.id;

            return (
              <div
                key={msg.id}
                className="ai-message-row is-assistant"
                data-actions-open={actionsOpen ? "true" : undefined}
              >
                <article
                  className={`ai-bubble-assistant${resolved.agentSteps.length || resolved.toolTraces.length ? " has-steps" : ""}`}
                  aria-label="问策回答"
                >
                  <AiAssistantMessageBody
                    msg={msg}
                    bundleId={resolved.bundleId}
                    evidenceOwner={evidenceOwner}
                    evidence={resolved.evidence}
                    effectiveProvenance={resolved.effectiveProvenance}
                    provenanceOpen={Boolean(openProvenanceIds[msg.id])}
                    onToggleProvenance={() =>
                      setOpenProvenanceIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                    }
                    agentSteps={resolved.agentSteps}
                    citationContext={resolved.citationContext}
                    onOpenCitation={(entry, trigger) =>
                      setCitation({
                        owner: evidenceOwner || "guest",
                        answerId: msg.id,
                        bundleId: resolved.bundleId,
                        provenance: resolved.effectiveProvenance,
                        entry,
                        trigger,
                      })
                    }
                    onSelectCitation={onSelectCitation}
                    onProjectCitation={onProjectCitation}
                    onReopenChartFromProvenance={onReopenChartFromProvenance}
                  />

                  <AiAnswerFooter
                    msg={msg}
                    index={index}
                    isLastMessage={index === chatMessages.length - 1}
                    chatMessages={chatMessages}
                    isStreaming={isStreaming}
                    copiedId={copiedId}
                    regenOpen={regenPopoverId === msg.id}
                    moreOpen={morePopoverId === msg.id}
                    onRegenOpenChange={(nextOpen) => setRegenPopoverId(nextOpen ? msg.id : null)}
                    onMoreOpenChange={(nextOpen) => setMorePopoverId(nextOpen ? msg.id : null)}
                    variantCount={resolved.variantCount}
                    activeVariantIdx={resolved.activeVariantIdx}
                    suggestions={resolved.suggestions}
                    structuredFollowups={structuredFollowups}
                    synthesisCards={synthesisCards}
                    providers={providers}
                    configuredCustomModels={configuredCustomModels}
                    serverModels={serverModels}
                    serverModelWeights={serverModelWeights}
                    activeServerModel={activeServerModel}
                    hasSession={hasSession}
                    reviewingId={reviewingId}
                    canSaveReport={canSaveReport}
                    onCopy={handleCopy}
                    onOpenPoster={handleOpenPoster}
                    onComparisonAdopt={onComparisonAdopt}
                    onComparisonJudge={onComparisonJudge}
                    onComparisonMerge={onComparisonMerge}
                    onBranch={onBranch}
                    onReview={onReview}
                    onRewrite={onRewrite}
                    onRetryTurn={onRetryTurn}
                    onRegenerateTurn={onRegenerateTurn}
                    onSelectVariant={onSelectVariant}
                    onOpenCustomConfig={onOpenCustomConfig}
                    onOpenAuth={onOpenAuth}
                    onOpenSubscription={onOpenSubscription}
                    onOpenUsage={onOpenUsage}
                    onSaveReport={onSaveReport}
                    onPromptSelect={onPromptSelect}
                    onSendFollowup={onSendFollowup}
                    onFocusStageAnchor={onFocusStageAnchor}
                    onExportSummary={onExportSummary}
                    onActionChip={onActionChip}
                  />
                </article>
              </div>
            );
          })}

          <AiEvidenceDialog
            citation={
              citation &&
              citation.owner === (evidenceOwner || "guest") &&
              chatMessages.some((message) => message.id === citation.answerId)
                ? citation
                : null
            }
            owner={citation?.owner}
            bundleId={citation?.bundleId}
            onLocateAnchor={(anchorRef, entry) => {
              const payload: AiCitationSelectionPayload = {
                kind: anchorRef.kind,
                menu: anchorRef.menuId,
                subtab: anchorRef.subtabId,
                label: anchorRef.label || entry.label,
                anchor: anchorRef.highlightText || entry.label,
                anchorRef,
                evidenceId: entry.id,
                subjectSnapshot: citation?.provenance?.chartPremise,
                sourceMessageId: citation?.answerId,
                entry,
                provenance: citation?.provenance,
                messageId: citation?.answerId,
              };
              if (onSelectCitation) onSelectCitation(payload);
              else if (onProjectCitation) onProjectCitation(payload);
              else dispatchOracleProject(payload);
            }}
            onClose={() => setCitation(null)}
          />

          {!liveAgentActivity && agentActivity}
          {isStreaming &&
            !streamingText &&
            !streamingReasoning &&
            !agentActivity &&
            !liveAgentActivity &&
            !comparisonRunning &&
            !reviewingId && (
              <div className="ai-response-waiting" role="status">
                <LoaderCircle size={16} aria-hidden="true" /> {waitingLabel}
              </div>
            )}
          {(isStreaming || Boolean(liveAgentActivity)) &&
            (streamingText || streamingReasoning || Boolean(liveAgentActivity)) &&
            !comparisonRunning &&
            !reviewingId && (
              <AiLiveStreamingRow
                isStreaming={isStreaming}
                streamingText={streamingText}
                streamingReasoning={streamingReasoning}
                streamingStartedAt={streamingStartedAt}
                streamingFirstTokenAt={streamingFirstTokenAt}
                streamingModelInfo={streamingModelInfo}
                liveAgentActivity={liveAgentActivity}
                onAgentDecision={onAgentDecision}
              />
            )}

          <div ref={scrollEndRef} />
        </div>

        <AiPosterModal
          isOpen={Boolean(posterData)}
          onClose={() => setPosterData(null)}
          chartName={chartName}
          zodiacText={chartDate}
          messageContent={posterData?.content || ""}
          userPrompt={posterData?.prompt}
        />
      </div>
      <ShadcnButton
        unstyled
        type="button"
        className="ai-jump-latest"
        data-visible={showJumpToLatest && hasMessages ? "true" : "false"}
        aria-hidden={!(showJumpToLatest && hasMessages) || undefined}
        tabIndex={showJumpToLatest && hasMessages ? 0 : -1}
        aria-label="跳到最新消息"
        onClick={jumpToLatest}
      >
        <ArrowDown size={18} aria-hidden="true" />
      </ShadcnButton>
    </div>
  );
}
