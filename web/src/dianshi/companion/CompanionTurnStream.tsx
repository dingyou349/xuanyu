import React, { useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  LogIn,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Button } from "@/components/ui/button";
import { MotionCollapse } from "@/components/motion/MotionPrimitives";
import { closeStreamingInlineMd, normalizeMarkdown as normalizeReportMarkdown } from "../../ai/reportMarkdownNormalize";
import { appendStreamingNeedle } from "../../ai/stream/AiAnswerLabel";
import { AiVoiceReadAloudControl } from "../../ai/voice/AiVoiceReadAloudControl";
import "../../ai/ai-editorial-prose.css";
import { haptic } from "../../mobile/mobileHaptics";
import { copyToClipboard } from "../../platform/tauriBridge";
import { openUnifiedSettings } from "../../settings/settingsEvents";
import { renderMarkdown } from "../../xuanshi/xuanshiMarkdown";
import {
  COMPANION_PERSPECTIVES,
  type CompanionErrorState,
  type CompanionTurn,
} from "./companionTypes";

function ThinkingDisclosure({
  reasoning,
  streaming,
  startedAt,
}: {
  reasoning: string;
  streaming?: boolean;
  startedAt?: number;
}) {
  const [open, setOpen] = useState(false);
  const seconds = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 1000)) : null;

  return (
    <div className="xy-ds-comp-thinking">
      <button
        type="button"
        className="xy-ds-comp-thinking-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Brain className={`size-3.5 shrink-0 text-xy-accent${streaming ? " animate-pulse" : ""}`} aria-hidden="true" />
        <span>
          {streaming ? `正在思考整理中${seconds ? `（${seconds}s）` : ""}…` : "查看思考过程"}
        </span>
        <ChevronDown className={`ml-auto size-3.5 transition-transform${open ? " rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <MotionCollapse open={open}>
        <div className="xy-ds-comp-thinking-body">{reasoning}</div>
      </MotionCollapse>
    </div>
  );
}

export interface CompanionTurnStreamProps {
  turns: CompanionTurn[];
  streaming: boolean;
  streamingText: string;
  streamingReasoning: string;
  streamingStartedAt?: number;
  activeModelLabel: string;
  errorState: CompanionErrorState | null;
  onRetry: () => void;
  onOpenModelPicker: () => void;
  onSaveTurnToNotes: (turn: CompanionTurn) => boolean;
  onLogin?: () => void;
  onHandoffFullChat?: () => void;
}

/**
 * 灵枢伴读多轮对话流：
 * 复用主会话同款书房 Markdown 排印、可折叠思考过程、复制、语音朗读与一键存案头笔记。
 */
export function CompanionTurnStream({
  turns,
  streaming,
  streamingText,
  streamingReasoning,
  streamingStartedAt,
  activeModelLabel,
  errorState,
  onRetry,
  onOpenModelPicker,
  onSaveTurnToNotes,
  onLogin,
  onHandoffFullChat,
}: CompanionTurnStreamProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (turn: CompanionTurn) => {
    if (!turn.content.trim()) return;
    await copyToClipboard(turn.content.trim());
    haptic("light");
    setCopiedId(turn.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === turn.id ? null : prev)), 1800);
  };

  return (
    <div className="xy-ds-comp-turns" role="log" aria-live="polite">
      {turns.map((turn, idx) => {
        if (turn.role === "user") {
          return (
            <div key={turn.id} className="xy-ds-comp-user-row">
              <div className="xy-ds-comp-user-bubble">{turn.content}</div>
            </div>
          );
        }

        const perspLabel =
          COMPANION_PERSPECTIVES.find((p) => p.id === turn.perspective)?.label || "白话精讲";
        const isLastAssistant = idx === turns.length - 1;

        return (
          <article key={turn.id} className="xy-ds-comp-assistant-card" aria-label="灵枢讲解">
            <div className="xy-ds-comp-turn-meta">
              <span className="xy-ds-comp-persp-tag">{perspLabel}</span>
              {turn.modelLabel && <span className="truncate text-[11px] text-xy-text-muted">{turn.modelLabel}</span>}
              {turn.partial && <span className="text-[11px] text-xy-warning">已保留已生成段落</span>}
            </div>

            {turn.reasoning && <ThinkingDisclosure reasoning={turn.reasoning} />}

            <SafeHtml
              className="ai-markdown-body xy-editorial-prose xy-ds-comp-prose"
              html={renderMarkdown(normalizeReportMarkdown(turn.content), { escapeHtml: true })}
            />

            <div className="xy-ds-comp-turn-actions">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="xy-ds-comp-act-btn"
                onClick={() => void handleCopy(turn)}
              >
                {copiedId === turn.id ? <Check className="size-3.5 text-xy-success" /> : <Copy className="size-3.5" />}
                <span>{copiedId === turn.id ? "已复制" : "复制"}</span>
              </Button>

              <AiVoiceReadAloudControl text={turn.content} disabled={streaming} />

              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="xy-ds-comp-act-btn"
                onClick={() => {
                  haptic("light");
                  onSaveTurnToNotes(turn);
                }}
              >
                {turn.savedNote ? (
                  <BookmarkCheck className="size-3.5 text-xy-accent" />
                ) : (
                  <BookmarkPlus className="size-3.5" />
                )}
                <span>{turn.savedNote ? "已存案头" : "存案头笔记"}</span>
              </Button>

              {isLastAssistant && !streaming && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="xy-ds-comp-act-btn ml-auto"
                  onClick={() => {
                    haptic("selection");
                    onRetry();
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  <span>重讲</span>
                </Button>
              )}
            </div>
          </article>
        );
      })}

      {streaming && (
        <article className="xy-ds-comp-assistant-card is-streaming" aria-label="灵枢正在讲解">
          <div className="xy-ds-comp-turn-meta">
            <span className="xy-ds-comp-persp-tag">生成中</span>
            <span className="truncate text-[11px] text-xy-text-muted">{activeModelLabel}</span>
          </div>

          {streamingReasoning && (
            <ThinkingDisclosure reasoning={streamingReasoning} streaming startedAt={streamingStartedAt} />
          )}

          {streamingText ? (
            <SafeHtml
              className="ai-markdown-body xy-editorial-prose xy-ds-comp-prose"
              data-streaming="true"
              html={appendStreamingNeedle(
                renderMarkdown(normalizeReportMarkdown(closeStreamingInlineMd(streamingText)), {
                  escapeHtml: true,
                }),
              )}
            />
          ) : (
            <div className="xy-ds-comp-loading-row">
              <span className="xy-ds-comp-pulse-dot" aria-hidden="true" />
              <span>
                {streamingReasoning ? "正在整理思路，即将输出白话讲解…" : "灵枢正在为你整理白话讲解…"}
              </span>
            </div>
          )}
        </article>
      )}

      {errorState && !streaming && (
        <div className="xy-ds-comp-error-card" role="alert" data-testid="companion-error-card">
          <p className="m-0 text-sm leading-6">{errorState.message}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {errorState.canRetry && (
              <Button type="button" size="xs" variant="default" onClick={onRetry}>
                <RotateCcw className="size-3.5" />
                <span>重新生成</span>
              </Button>
            )}
            <Button type="button" size="xs" variant="outline" onClick={onOpenModelPicker}>
              <Cpu className="size-3.5" />
              <span>切换模型</span>
            </Button>
            {errorState.kind === "auth" && onLogin && (
              <Button type="button" size="xs" variant="outline" onClick={onLogin}>
                <LogIn className="size-3.5" />
                <span>去登录</span>
              </Button>
            )}
            {errorState.kind === "config" && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => openUnifiedSettings({ tab: "model" })}
              >
                <SlidersHorizontal className="size-3.5" />
                <span>检查模型设置</span>
              </Button>
            )}
            {onHandoffFullChat && (
              <Button type="button" size="xs" variant="ghost" onClick={onHandoffFullChat}>
                去完整问策提问
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
