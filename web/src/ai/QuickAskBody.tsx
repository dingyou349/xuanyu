import { Button as ShadcnButton } from "@/components/ui/button";
import type { ChatMessage } from "../aiModelService";
import { SafeHtml } from "../components/shared/SafeHtml";
import { renderMarkdown } from "../xuanshi/xuanshiMarkdown";
import { closeStreamingInlineMd, normalizeMarkdown as normalizeReportMarkdown } from "./reportMarkdownNormalize";
import { answerEvidenceMarkdown, readTurnEvidence } from "./turnEvidence";

export function QuickAskBody({
  messages,
  isStreaming,
  liveText,
  chips,
  evidenceOwner,
  error,
  onSendPrompt,
  onLogin,
  onOpenCustomConfig,
}: {
  messages: ChatMessage[];
  isStreaming: boolean;
  liveText?: string;
  chips: readonly string[];
  evidenceOwner: string;
  error: string;
  onSendPrompt: (chip: string) => void;
  onLogin?: () => void;
  onOpenCustomConfig: () => void;
}) {
  return (
    <div className="xy-quick-ask-body">
      {messages.length === 0 && !isStreaming ? (
        <div className="xy-quick-ask-empty">
          <p className="xy-quick-ask-empty-hint">
            直接输入你的问题，或从下方高频追问一键起手：
          </p>
          <div
            className="xy-quick-ask-chips flex-nowrap overflow-x-auto overscroll-x-contain snap-x snap-proximity pb-1 [-webkit-overflow-scrolling:touch]"
            data-base-ui-swipe-ignore=""
          >
            {chips.map((chip) => (
              <ShadcnButton
                key={chip}
                variant="outline"
                size="sm"
                type="button"
                className="xy-quick-ask-chip min-h-(--xy-touch) shrink-0 snap-start rounded-full px-3.5 text-xs font-medium transition-[scale,background-color,border-color] duration-(--xy-fast) ease-(--xy-ease) active:scale-[0.97]"
                onClick={() => onSendPrompt(chip)}
              >
                {chip}
              </ShadcnButton>
            ))}
          </div>
        </div>
      ) : (
        <div className="xy-quick-ask-messages" aria-live="polite">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === "user"
                  ? "xy-quick-ask-msg is-user"
                  : "xy-quick-ask-msg is-assistant"
              }
            >
              {msg.role === "assistant" ? (
                <SafeHtml
                  className="ai-markdown-body"
                  html={renderMarkdown(
                    normalizeReportMarkdown(
                      answerEvidenceMarkdown(
                        msg.content,
                        readTurnEvidence(evidenceOwner, msg.provenance?.evidenceBundleId || msg.id),
                      ),
                    ),
                    { escapeHtml: true },
                  )}
                />
              ) : (
                msg.content
              )}
            </div>
          ))}
          {isStreaming && (
            <div className="xy-quick-ask-msg is-assistant is-streaming">
              {liveText ? (
                <SafeHtml
                  className="ai-markdown-body streaming"
                  html={renderMarkdown(
                    normalizeReportMarkdown(closeStreamingInlineMd(liveText)),
                    { escapeHtml: true },
                  )}
                />
              ) : (
                "正在思考并梳理要点…"
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="xy-quick-ask-error" role="alert">
          <span>{error}</span>
          {error.includes("请先登录") && onLogin ? (
            <ShadcnButton
              variant="link"
              size="xs"
              type="button"
              className="min-h-(--xy-touch) md:min-h-7"
              onClick={onLogin}
            >
              立即登录
            </ShadcnButton>
          ) : null}
          {error.includes("自定义模型") ? (
            <ShadcnButton
              variant="link"
              size="xs"
              type="button"
              className="min-h-(--xy-touch) md:min-h-7"
              onClick={onOpenCustomConfig}
            >
              配置自定义模型
            </ShadcnButton>
          ) : null}
        </div>
      )}
    </div>
  );
}
