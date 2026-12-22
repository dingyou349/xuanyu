import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { ChevronDown, Cloud } from "lucide-react";
import { resolveProviderIconForConfig } from "../../../../shared/ai/model-capabilities";
import type { ChatMessageModelInfo } from "../../aiModelService";
import { estimateHistoryTokens } from "../aiHistoryWindow";
import { formatElapsedDuration } from "../messageVariants";
import { ProviderBrandIcon } from "../ProviderBrandIcon";
import { computeTokensPerSecond, formatTokenCount, formatTokenSpeed } from "../providerTelemetry";
import type { TurnProvenanceRecord } from "../provenanceContracts";

const STREAMING_NEEDLE_HTML =
  '<span class="xy-streaming-needle inline-block h-[1.05em] w-[2px] align-[-0.15em] ml-[3px] rounded-full bg-xy-accent animate-pulse motion-reduce:animate-none" aria-hidden="true"></span>';

const STREAMING_EVIDENCE_TOKEN_RE = /\u0000XYEV(\d+)\u0000/g;

export function sanitizeStreamingEvidence(raw: string): string {
  if (!raw) return "";
  const evidenceIndices = new Map<string, number>();
  const keep: string[] = [];
  let text = raw.replace(/(```[\s\S]*?(?:```|$))|(`[^`\n]*`)/g, (match) => {
    keep.push(match);
    return `\u0000E${keep.length - 1}\u0000`;
  });

  text = text.replace(/【(?:本(?:机(?:依(?:据(?::[^】\n]*)?)?)?)?|依(?:据(?::[^】\n]*)?)?)?$/, "");
  text = text.replace(/[\[【]E[\d,，、\s]*$/, "");

  text = text.replace(/【(?:本机)?依据:([^】\n]{1,80})】/g, (_, id: string) => {
    if (!evidenceIndices.has(id)) evidenceIndices.set(id, evidenceIndices.size + 1);
    const index = evidenceIndices.get(id)!;
    return `\u0000XYEV${index}\u0000`;
  });
  text = text.replace(/[\[【]\s*(E[1-9][0-9]?(?:\s*[,，、]\s*E?[1-9][0-9]?)*)\s*[\]】](?!\()/gi, (_, expr: string) => {
    const nums = expr
      .split(/[,，、]/)
      .map((part) => part.trim().replace(/^e/i, ""))
      .filter((part) => /^[1-9][0-9]?$/.test(part));
    if (!nums.length) return _;
    return nums.map((num) => `\u0000XYEV${num}\u0000`).join("");
  });

  return text.replace(/\u0000E(\d+)\u0000/g, (_, idx) => keep[Number(idx)] ?? "");
}

export function hydrateStreamingEvidenceHtml(html: string): string {
  if (!html) return "";
  return html.replace(
    STREAMING_EVIDENCE_TOKEN_RE,
    (_, num: string) =>
      `<sup class="xy-streaming-evidence font-mono text-[10.5px] text-xy-text-muted opacity-80 ml-0.5">[依据 ${num}]</sup>`,
  );
}

export function appendStreamingNeedle(html: string): string {
  if (!html) return STREAMING_NEEDLE_HTML;
  const match = html.match(
    /(<\/(?:p|li|h[1-6]|td|th)>)(?=(?:\s|<\/(?:ul|ol|blockquote|table|tbody|thead)>)*$)/i,
  );
  if (match && match.index !== undefined) {
    return `${html.slice(0, match.index)}${STREAMING_NEEDLE_HTML}${html.slice(match.index)}`;
  }
  return `${html}${STREAMING_NEEDLE_HTML}`;
}

export function AnswerLabel({
  createdAt,
  streaming = false,
  startedAt,
  firstTokenAt,
  liveOutputText,
  liveReasoningText,
  modelInfo,
  provenance,
  provenanceOpen = false,
  onToggleProvenance,
}: {
  createdAt?: number;
  streaming?: boolean;
  startedAt?: number;
  firstTokenAt?: number;
  liveOutputText?: string;
  liveReasoningText?: string;
  modelInfo?: ChatMessageModelInfo;
  provenance?: TurnProvenanceRecord;
  provenanceOpen?: boolean;
  onToggleProvenance?: () => void;
}) {
  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(() =>
    streaming && startedAt ? Math.max(0, Date.now() - startedAt) : 0,
  );

  useEffect(() => {
    if (!streaming || !startedAt) return undefined;
    setLiveElapsedMs(Math.max(0, Date.now() - startedAt));
    const timer = window.setInterval(() => {
      setLiveElapsedMs(Math.max(0, Date.now() - startedAt));
    }, 150);
    return () => window.clearInterval(timer);
  }, [streaming, startedAt]);

  const timeText = createdAt
    ? new Date(createdAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
    : null;

  const modelName = modelInfo?.model?.trim();
  const providerPrefix =
    modelInfo?.provider === "server"
      ? "云端"
      : modelInfo?.providerName?.trim() || "";
  const attributionLabel = modelName
    ? providerPrefix && !modelName.toLowerCase().includes(providerPrefix.toLowerCase())
      ? `${providerPrefix} · ${modelName}`
      : modelName
    : providerPrefix;
  const brandIcon =
    modelInfo?.providerIcon ??
    (modelName ? resolveProviderIconForConfig({ model: modelName, name: providerPrefix }) : undefined);
  const durationText = streaming
    ? formatElapsedDuration(startedAt ? liveElapsedMs : undefined)
    : formatElapsedDuration(modelInfo?.durationMs);

  const liveTokens = streaming
    ? estimateHistoryTokens(`${liveOutputText || ""}\n${liveReasoningText || ""}`)
    : 0;
  const liveGenMs = streaming && firstTokenAt ? Math.max(200, (startedAt ? startedAt + liveElapsedMs : Date.now()) - firstTokenAt) : 0;
  const liveSpeedText = streaming && liveTokens > 0 && liveGenMs > 0
    ? formatTokenSpeed(computeTokensPerSecond(liveTokens, liveGenMs))
    : null;

  const completedSpeedText = !streaming ? formatTokenSpeed(modelInfo?.tokensPerSecond) : null;
  const ttftText = !streaming && modelInfo?.firstTokenMs !== undefined ? `首字 ${formatElapsedDuration(modelInfo.firstTokenMs)}` : null;
  const hasUsage = !streaming && (modelInfo?.promptTokens !== undefined || modelInfo?.completionTokens !== undefined);
  const approxPrefix = modelInfo?.usageEstimated ? "~" : "";
  const completedTitle = [
    completedSpeedText,
    ttftText,
    hasUsage && modelInfo?.promptTokens !== undefined ? `输入 ${approxPrefix}${modelInfo.promptTokens.toLocaleString()}` : null,
    hasUsage && modelInfo?.completionTokens !== undefined ? `输出 ${approxPrefix}${modelInfo.completionTokens.toLocaleString()}` : null,
    hasUsage && modelInfo?.reasoningTokens !== undefined ? `思考 ${modelInfo.reasoningTokens.toLocaleString()}` : null,
    hasUsage ? (modelInfo?.usageEstimated ? "估算" : "实测") : null,
  ]
    .filter(Boolean)
    .join(" · ") || undefined;
  const streamingTitle = [
    liveSpeedText,
    liveTokens > 0 ? `已输出 ~${formatTokenCount(liveTokens)}` : null,
  ]
    .filter(Boolean)
    .join(" · ") || undefined;

  const displayLabel = attributionLabel || "灵枢";
  const provenanceLabel = (() => {
    if (!provenance) return "";
    const techCount = provenance.mountedTechniques.length;
    const matCount = provenance.materialNames?.length ?? 0;
    const traceCount = provenance.toolTraces?.length ?? 0;
    const parts: string[] = [];
    if (techCount > 0) parts.push(`${techCount} 技法`);
    if (matCount > 0) parts.push(`${matCount} 资料`);
    if (parts.length === 0 && traceCount > 0) parts.push(`${traceCount} 步工具`);
    return parts.join(" · ") || "推演依据";
  })();

  return (
    <div className="ai-answer-label">
      <div className="xy-ai-answer-model-chip" title={displayLabel}>
        {brandIcon ? (
          <ProviderBrandIcon icon={brandIcon} size="sm" />
        ) : modelInfo?.provider === "server" ? (
          <Cloud size={12} aria-hidden="true" />
        ) : (
          <span className={`xy-ai-answer-dot${streaming ? " is-live" : ""}`} aria-hidden="true" />
        )}
        <span className="xy-ai-answer-model-name">{displayLabel}</span>
        {streaming && (brandIcon || modelInfo?.provider === "server") && (
          <span className="xy-ai-answer-dot is-live" aria-hidden="true" />
        )}
      </div>
      {streaming ? (
        <span className="ai-oracle-header-meta xy-telemetry-num" title={streamingTitle}>
          <span>{durationText ? `生成中 · ${durationText}` : "生成中"}</span>
        </span>
      ) : (
        <div className="ml-auto flex items-center gap-2">
          <span className="ai-oracle-header-meta xy-telemetry-num" title={completedTitle}>
            <span>{[durationText, timeText].filter(Boolean).join(" · ")}</span>
          </span>
          {provenance && onToggleProvenance && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-ai-provenance-toggle xy-telemetry-num inline-flex cursor-pointer items-center gap-1 rounded-sm border border-xy-hairline bg-transparent px-1.5 py-0.5 text-[11px] font-normal text-xy-text-muted max-md:min-h-(--xy-touch) max-md:px-2.5 pointer-coarse:min-h-(--xy-touch) transition-[border-color,color,background-color] duration-(--xy-fast) hover:border-xy-border-strong hover:bg-xy-surface-sunken hover:text-xy-text"
              aria-expanded={provenanceOpen}
              aria-label={`查看本轮解读依据（${provenanceLabel}）`}
              onClick={onToggleProvenance}
            >
              <span>{provenanceLabel}</span>
              <ChevronDown
                size={11}
                aria-hidden="true"
                className={`transition-[transform] duration-(--xy-fast) ${provenanceOpen ? "rotate-180" : ""}`}
              />
            </ShadcnButton>
          )}
        </div>
      )}
    </div>
  );
}
