import { useEffect, useRef, useState } from "react";
import { AppModal } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Textarea } from "@/components/ui/textarea";
import {
  streamChatCompletion,
  type AiMode,
  type ChatMessage,
  type CustomApiConfig,
  type ThinkingLevel,
} from "../../aiModelService";
import { renderMarkdown } from "../../xuanshi/xuanshiMarkdown";
import "../ai-editorial-prose.css";
import { AiSendContextPreview } from "../AiSendContextPreview";
import type { AiSendContextResult } from "../aiSendContext";
import { enhanceCelestialCitationsHtml, resolveCelestialChipClick } from "../celestialCitations";
import { dispatchOracleProject } from "../oracleBridge";
import { closeStreamingInlineMd } from "../reportMarkdownNormalize";

export interface AgentHubSideDialogProps {
  open: boolean;
  draft: string;
  onDraftChange: (next: string) => void;
  baseMessages: ChatMessage[];
  sendContext: AiSendContextResult | null;
  aiMode: AiMode;
  customConfig: CustomApiConfig;
  serverModel?: string;
  thinkingLevel?: ThinkingLevel;
  onPromoteToMain?: (prompt: string) => Promise<boolean> | boolean;
  onClose: () => void;
}

export function AgentHubSideDialog({
  open,
  draft,
  onDraftChange,
  baseMessages,
  sendContext,
  aiMode,
  customConfig,
  serverModel,
  thinkingLevel,
  onPromoteToMain,
  onClose,
}: AgentHubSideDialogProps) {
  const [answer, setAnswer] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const epochRef = useRef(0);

  const cancelActive = () => {
    epochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  useEffect(() => {
    if (!open) cancelActive();
    return () => cancelActive();
  }, [open]);

  const askSide = async () => {
    const prompt = draft.trim();
    if (!prompt) return;
    cancelActive();
    const ticket = ++epochRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setError("");
    setAnswer("");

    const systemPrompt = sendContext?.systemPrompt || "你是玄语灵枢命理分析助手，请针对当前旁问简要作答。";
    const messages = [
      { role: "system" as const, content: systemPrompt },
      ...baseMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user" as const, content: prompt },
    ];

    try {
      const result = await streamChatCompletion({
        mode: aiMode === "custom" ? "custom" : "server",
        serverModel,
        customConfig: aiMode === "custom" ? customConfig : undefined,
        messages,
        signal: controller.signal,
        sampling: {
          temperature: customConfig.temperature ?? null,
          topP: null,
          thinkingLevel,
        },
        onChunk: (chunk) => {
          if (ticket === epochRef.current) setAnswer((prev) => prev + chunk);
        },
      });
      if (ticket === epochRef.current && result) {
        setAnswer((prev) => prev || result);
      }
    } catch (err) {
      if (ticket === epochRef.current && !(err instanceof Error && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "旁问请求失败，请重试。");
      }
    } finally {
      if (ticket === epochRef.current) {
        abortRef.current = null;
        setStreaming(false);
      }
    }
  };

  if (!open) return null;

  return (
    <AppModal
      open={open}
      title="旁问（不写入主线）"
      width={620}
      onClose={() => {
        cancelActive();
        onClose();
      }}
    >
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label="旁问问题"
          value={draft}
          onChange={(e) => {
            cancelActive();
            setAnswer("");
            setError("");
            onDraftChange(e.target.value);
          }}
          placeholder="输入临时旁问，仅携带当前上下文作答，不计入主线对话"
        />

        <AiSendContextPreview context={sendContext} error={null} compact />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={streaming || !draft.trim()}
            onClick={() => void askSide()}
          >
            {streaming ? "正在提问…" : error ? "重试" : "提问"}
          </Button>
          {onPromoteToMain && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!draft.trim()}
              onClick={() => {
                cancelActive();
                void onPromoteToMain(draft);
              }}
            >
              转入主线
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              cancelActive();
              setAnswer("");
              setError("");
              onClose();
            }}
          >
            关闭旁问
          </Button>
        </div>

        {error && (
          <p className="text-xs text-xy-danger" role="alert">
            {error}
          </p>
        )}

        {answer && (
          <div
            className="xy-editorial-prose is-compact max-h-80 overflow-y-auto rounded-lg border border-xy-hairline bg-xy-surface-sunken/50 p-3.5"
            data-streaming={streaming ? "true" : undefined}
            onClick={(event) => {
              const resolved = resolveCelestialChipClick(event);
              if (resolved) {
                dispatchOracleProject({ ...resolved, stayOnHome: true });
                onClose();
              }
            }}
          >
            <SafeHtml
              html={enhanceCelestialCitationsHtml(
                renderMarkdown(streaming ? closeStreamingInlineMd(answer) : answer, { escapeHtml: true }),
              )}
            />
          </div>
        )}
      </div>
    </AppModal>
  );
}
