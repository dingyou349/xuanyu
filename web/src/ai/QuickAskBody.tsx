import { useEffect, useRef } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { ChatMessage } from "../aiModelService";
import { SafeHtml } from "../components/shared/SafeHtml";
import { renderMarkdown } from "../xuanshi/xuanshiMarkdown";
import "./ai-editorial-prose.css";
import { enhanceCelestialCitationsHtml, resolveCelestialChipClick } from "./celestialCitations";
import { dispatchOracleProject } from "./oracleBridge";
import { closeStreamingInlineMd, normalizeMarkdown as normalizeReportMarkdown } from "./reportMarkdownNormalize";
import { answerEvidenceMarkdown, readTurnEvidence } from "./turnEvidence";

export function QuickAskBody({
  messages,
  isStreaming,
  liveText,
  chips,
  evidenceOwner,
  chartKind,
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
  chartKind?: string;
  error: string;
  onSendPrompt: (chip: string) => void;
  onLogin?: () => void;
  onOpenCustomConfig: () => void;
}) {
  const errorRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }, [error]);

  useEffect(() => {
    if (isStreaming || messages.length > 0) {
      bottomRef.current?.scrollIntoView?.({ block: "end" });
    }
  }, [isStreaming, liveText, messages.length]);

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
                <div
                  className="ai-markdown-body xy-editorial-prose is-compact"
                  onClick={(event) => {
                    const resolved = resolveCelestialChipClick(event);
                    if (resolved) dispatchOracleProject({ ...resolved, stayOnHome: false });
                  }}
                >
                  <SafeHtml
                    html={enhanceCelestialCitationsHtml(
                      renderMarkdown(
                        normalizeReportMarkdown(
                          answerEvidenceMarkdown(
                            msg.content,
                            readTurnEvidence(evidenceOwner, msg.provenance?.evidenceBundleId || msg.id),
                          ),
                        ),
                        { escapeHtml: true },
                      ),
                      chartKind ? { chartKind } : undefined,
                    )}
                  />
                </div>
              ) : (
                msg.content
              )}
            </div>
          ))}
          {isStreaming && (
            <div className="xy-quick-ask-msg is-assistant is-streaming">
              {liveText ? (
                <div className="ai-markdown-body xy-editorial-prose is-compact streaming" data-streaming="true">
                  <SafeHtml
                    html={enhanceCelestialCitationsHtml(
                      renderMarkdown(
                        normalizeReportMarkdown(closeStreamingInlineMd(liveText)),
                        { escapeHtml: true },
                      ),
                      chartKind ? { chartKind } : undefined,
                    )}
                  />
                </div>
              ) : (
                "正在思考并梳理要点…"
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div ref={errorRef} className="xy-quick-ask-error" role="alert">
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
      <div ref={bottomRef} aria-hidden="true" />
    </div>
  );
}
