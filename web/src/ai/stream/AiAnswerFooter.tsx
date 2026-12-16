import { Button as ShadcnButton } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  GitBranch,
  MoreHorizontal,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { ChatMessage, CustomApiProfile } from "../../aiModelService";
import { triggerHaptic } from "../../platform/tauriBridge";
import { AiComparisonCards } from "../AiComparisonCards";
import { AiReviewNotes } from "../AiReviewNotes";
import { AgentFollowupBar } from "../hub/AgentFollowupBar";
import { AgentSynthesisCard } from "../hub/AgentSynthesisCard";
import type { AgentActionChip, SynthesisCard } from "../agent/types";
import type { ChartAnchorRef } from "../provenanceContracts";
import type { RegenerateModelTarget } from "../turn/turnRegenerate";
import { AiInlineRecoveryBar } from "./AiInlineRecoveryBar";
import { AiRegenModelPopover, type RegenCustomModelItem } from "./AiRegenModelPopover";
import { AiVoiceReadAloudControl } from "../voice/AiVoiceReadAloudControl";

export interface AiAnswerFooterProps {
  msg: ChatMessage;
  index: number;
  isLastMessage: boolean;
  chatMessages: ChatMessage[];
  isStreaming: boolean;
  copiedId: string | null;
  regenOpen: boolean;
  moreOpen: boolean;
  onRegenOpenChange: (open: boolean) => void;
  onMoreOpenChange: (open: boolean) => void;
  variantCount: number;
  activeVariantIdx: number;
  suggestions: string[];
  structuredFollowups?: string[];
  synthesisCards?: SynthesisCard[];
  providers: CustomApiProfile[];
  configuredCustomModels: RegenCustomModelItem[];
  serverModels: string[];
  serverModelWeights?: Record<string, number>;
  activeServerModel?: string;
  hasSession: boolean;
  reviewingId?: string | null;
  canSaveReport?: (messageId: string) => boolean;
  onCopy: (id: string, text: string) => void;
  onOpenPoster: (content: string, index: number) => void;
  onComparisonAdopt?: (messageId: string, candidateId: string) => void;
  onComparisonJudge?: (messageId: string) => void;
  onComparisonMerge?: (messageId: string) => void;
  onBranch?: (messageId: string) => void;
  onReview?: (messageId: string) => void;
  onRewrite?: (messageId: string) => void;
  onRetryTurn?: (messageId: string) => void;
  onRegenerateTurn?: (messageId: string, target?: RegenerateModelTarget) => void;
  onSelectVariant?: (messageId: string, index: number) => void;
  onOpenCustomConfig?: () => void;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
  onOpenUsage?: () => void;
  onSaveReport?: (messageId: string) => void;
  onPromptSelect?: (prompt: string) => void;
  onSendFollowup?: (prompt: string) => void;
  onFocusStageAnchor?: (anchor?: ChartAnchorRef, kind?: string) => void;
  onExportSummary?: (card: SynthesisCard, msg: ChatMessage) => void;
  onActionChip?: (chip: AgentActionChip) => void;
}

export function AiAnswerFooter({
  msg,
  index,
  isLastMessage,
  chatMessages,
  isStreaming,
  copiedId,
  regenOpen,
  moreOpen,
  onRegenOpenChange,
  onMoreOpenChange,
  variantCount,
  activeVariantIdx,
  suggestions,
  structuredFollowups,
  synthesisCards,
  providers,
  configuredCustomModels,
  serverModels,
  serverModelWeights,
  activeServerModel,
  hasSession,
  reviewingId,
  canSaveReport,
  onCopy,
  onOpenPoster,
  onComparisonAdopt,
  onComparisonJudge,
  onComparisonMerge,
  onBranch,
  onReview,
  onRewrite,
  onRetryTurn,
  onRegenerateTurn,
  onSelectVariant,
  onOpenCustomConfig,
  onOpenAuth,
  onOpenSubscription,
  onOpenUsage,
  onSaveReport,
  onPromptSelect,
  onSendFollowup,
  onFocusStageAnchor,
  onExportSummary,
  onActionChip,
}: AiAnswerFooterProps) {
  const canSaveThisReport = Boolean(msg.content.trim() && onSaveReport && canSaveReport?.(msg.id));
  const hasMoreActions = Boolean(msg.content) || Boolean(onBranch) || canSaveThisReport;

  return (
    <>
      <AiInlineRecoveryBar
        msg={msg}
        isLastMessage={isLastMessage}
        isStreaming={isStreaming}
        providers={providers}
        configuredCustomModels={configuredCustomModels}
        serverModels={serverModels}
        activeServerModel={activeServerModel}
        hasSession={hasSession}
        onRetryTurn={onRetryTurn}
        onRegenerateTurn={onRegenerateTurn}
        onOpenCustomConfig={onOpenCustomConfig}
        onOpenAuth={onOpenAuth}
        onOpenSubscription={onOpenSubscription}
        onOpenUsage={onOpenUsage}
      />

      {msg.comparison && (
        <AiComparisonCards
          comparison={msg.comparison}
          busy={isStreaming}
          onAdopt={(id) => onComparisonAdopt?.(msg.id, id)}
          onJudge={() => onComparisonJudge?.(msg.id)}
          onMerge={() => onComparisonMerge?.(msg.id)}
        />
      )}
      {msg.rewriteOf && <p className="ai-review-link">按审阅重写稿</p>}
      {msg.supersededBy && chatMessages.some((item) => item.id === msg.supersededBy) && (
        <p className="ai-review-link">已按审阅重写；后续对话使用新稿</p>
      )}
      {reviewingId === msg.id && (
        <p className="ai-review-link" role="status">
          正在审阅…
        </p>
      )}
      {msg.review && (
        <AiReviewNotes
          review={msg.review}
          replaced={Boolean(msg.supersededBy && chatMessages.some((item) => item.id === msg.supersededBy))}
          busy={isStreaming}
          onRerun={() => onReview?.(msg.id)}
          onRewrite={() => onRewrite?.(msg.id)}
        />
      )}

      {synthesisCards && synthesisCards.length > 0 && (
        <div className="mt-2">
          <AgentSynthesisCard
            cards={synthesisCards}
            turnMarkdown={msg.content}
            onFocusAnchor={(anchor, kind) => onFocusStageAnchor?.(anchor, kind)}
            onSaveArchive={() => onSaveReport?.(msg.id)}
            onExportSummary={(card) => onExportSummary?.(card, msg)}
            onActionChip={(chip) => onActionChip?.(chip)}
          />
        </div>
      )}

      {(Boolean(msg.content) || onBranch || onRegenerateTurn) && (
        <div className="ai-bubble-actions">
          {variantCount > 1 && onSelectVariant && (
            <div className="xy-ai-variant-pager" aria-label="回答版本切换">
              <ShadcnButton
                type="button"
                variant="ghost"
                size="icon-xs"
                className="xy-ai-variant-btn"
                aria-label="上一版本回答"
                disabled={isStreaming || activeVariantIdx <= 0}
                onClick={() => onSelectVariant(msg.id, activeVariantIdx - 1)}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </ShadcnButton>
              <span className="xy-ai-variant-count xy-telemetry-num">
                {activeVariantIdx + 1}/{variantCount}
              </span>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="icon-xs"
                className="xy-ai-variant-btn"
                aria-label="下一版本回答"
                disabled={isStreaming || activeVariantIdx >= variantCount - 1}
                onClick={() => onSelectVariant(msg.id, activeVariantIdx + 1)}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </ShadcnButton>
            </div>
          )}

          {Boolean(msg.content) && (
            <>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="ai-bubble-btn"
                onClick={() => onCopy(msg.id, msg.content)}
                aria-label={copiedId === msg.id ? "已复制" : "复制全文"}
                title={copiedId === msg.id ? "已复制" : "复制全文"}
              >
                {copiedId === msg.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copiedId === msg.id ? "已复制" : "复制"}
              </ShadcnButton>
              <AiVoiceReadAloudControl text={msg.content} disabled={isStreaming} />
            </>
          )}

          {onRegenerateTurn &&
            !msg.comparison &&
            !msg.orchestration &&
            msg.interruption?.state !== "uncertain" && (
              <>
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label="重新生成回答"
                  disabled={isStreaming}
                  onClick={() => onRegenerateTurn(msg.id, { kind: "current" })}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  重答
                </ShadcnButton>

                <AiRegenModelPopover
                  messageId={msg.id}
                  open={regenOpen}
                  onOpenChange={onRegenOpenChange}
                  disabled={isStreaming}
                  hasSession={hasSession}
                  serverModels={serverModels}
                  serverModelWeights={serverModelWeights}
                  activeServerModel={activeServerModel}
                  configuredCustomModels={configuredCustomModels}
                  onRegenerateTurn={onRegenerateTurn}
                  onOpenAuth={onOpenAuth}
                  onOpenCustomConfig={onOpenCustomConfig}
                />
              </>
            )}

          {hasMoreActions && (
            <Popover open={moreOpen} onOpenChange={onMoreOpenChange}>
              <PopoverTrigger
                render={
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="ai-bubble-btn is-icon-only"
                    aria-label="更多操作"
                    title="更多操作"
                  />
                }
              >
                <MoreHorizontal size={14} aria-hidden="true" />
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="start"
                sideOffset={6}
                className="xy-ai-more-menu w-48 gap-0.5 p-1.5"
                aria-label="本条回答更多操作"
              >
                {Boolean(msg.content) && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="xy-ai-more-item justify-start text-left"
                    aria-label="生成典藏命书海报"
                    onClick={() => {
                      onMoreOpenChange(false);
                      onOpenPoster(msg.content, index);
                    }}
                  >
                    <BookMarked size={14} aria-hidden="true" />
                    <span>命书海报</span>
                  </ShadcnButton>
                )}
                {Boolean(msg.content) && onReview && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="xy-ai-more-item justify-start text-left"
                    aria-label="审阅本条回答"
                    disabled={isStreaming}
                    onClick={() => {
                      onMoreOpenChange(false);
                      onReview(msg.id);
                    }}
                  >
                    <ShieldCheck size={14} aria-hidden="true" />
                    <span>审阅</span>
                  </ShadcnButton>
                )}
                {canSaveThisReport && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="xy-ai-more-item justify-start text-left"
                    aria-label={msg.partial ? "保存报告草稿" : "保存为案例报告"}
                    disabled={isStreaming}
                    onClick={() => {
                      onMoreOpenChange(false);
                      onSaveReport?.(msg.id);
                    }}
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>{msg.partial ? "存为草稿" : "存为报告"}</span>
                  </ShadcnButton>
                )}
                {onBranch && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="xy-ai-more-item justify-start text-left"
                    aria-label="从此消息创建分支"
                    disabled={isStreaming}
                    onClick={() => {
                      onMoreOpenChange(false);
                      onBranch(msg.id);
                    }}
                  >
                    <GitBranch size={14} aria-hidden="true" />
                    <span>创建分支</span>
                  </ShadcnButton>
                )}
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}

      {structuredFollowups && structuredFollowups.length > 0 ? (
        <div className="mt-2">
          <AgentFollowupBar
            followups={structuredFollowups}
            disabled={isStreaming}
            onSelectFollowup={(sug) => {
              triggerHaptic("selection");
              if (onSendFollowup) onSendFollowup(sug);
              else onPromptSelect?.(sug);
            }}
          />
        </div>
      ) : suggestions.length > 0 ? (
        <section className="xy-ai-followups ai-followup-suggestions-bar" aria-label="继续追问">
          <div className="xy-ai-followups-chips">
            {suggestions.map((sug) => (
              <ShadcnButton
                key={sug}
                type="button"
                variant="ghost"
                size="xs"
                className="ai-followup-chip"
                onClick={() => {
                  triggerHaptic("selection");
                  if (onSendFollowup) onSendFollowup(sug);
                  else onPromptSelect?.(sug);
                }}
              >
                <span>{sug}</span>
                <ArrowUpRight size={12} className="xy-ai-followup-arrow" aria-hidden="true" />
              </ShadcnButton>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
