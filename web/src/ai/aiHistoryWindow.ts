import type { ChatMessage } from "../aiModelService";
import type { AiAdvancedSettings } from "./aiWorkspaceStore";
import { withoutEvidenceMarkers } from "./turnEvidence";

// These are estimates used only for choosing a history window, not for billing
// or for guaranteeing that a request fits a particular provider's limit.
const MODEL_WINDOWS: ReadonlyArray<[string, number]> = [
  ["claude-", 200_000], ["gpt-6", 1_050_000], ["gpt-5", 400_000],
  ["gpt-4.1", 1_000_000], ["gpt-4o", 128_000], ["o3", 200_000], ["o4", 200_000],
  ["gemini-", 1_048_576], ["deepseek", 131_072], ["kimi", 262_144], ["k3", 262_144],
  ["qwen", 131_072], ["glm-5", 200_000], ["glm", 131_072], ["minimax", 200_000],
  ["llama", 131_072], ["mistral", 131_072], ["grok", 262_144], ["mimo", 131_072],
  ["step-5", 200_000], ["doubao", 131_072],
];

export function estimateModelContextWindow(model?: string): number {
  const name = (model || "").trim().toLowerCase();
  return MODEL_WINDOWS.find(([match]) => name.includes(match))?.[1] ?? 128_000;
}

export function estimateHistoryTokens(text: string): number {
  const value = String(text || "").trim();
  let cjk = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if ((code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) ||
        (code >= 0xff00 && code <= 0xffef)) cjk++;
  }
  return Math.ceil(cjk / 1.6 + (value.length - cjk) / 4);
}

function historyBudgetForModel(model?: string): number {
  const name = (model || "").trim().toLowerCase();
  const windowSize = MODEL_WINDOWS.find(([match]) => name.includes(match))?.[1];
  return windowSize ? Math.max(4000, Math.min(16000, Math.round(windowSize * 0.1))) : 6000;
}

export function historyMessageContent(message: ChatMessage, includeSources = false): string {
  const name = (value: unknown) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const self = name(message.mountedSources?.self);
  const partner = name(message.mountedSources?.partner);
  const source = includeSources && message.role === "user" && self
    ? `【该历史提问挂载：本人 ${self}${partner ? ` · 对方 ${partner}` : ""}；与本轮挂载区分】\n` : "";
  const content = message.role === "assistant" ? withoutEvidenceMarkers(message.content) : message.content;
  return source + (message.partial ? `[该回答因中断未完成。]\n${content}` : content);
}

export function selectHistory(messages: ChatMessage[], prompt: string, settings: AiAdvancedSettings, model?: string) {
  const body = messages.filter(message => message && (message.role === "user" || message.role === "assistant")
    && !((message.comparison || message.orchestration) && !message.content.trim()));
  let selected = body;
  let budget: number | null = null;
  if (settings.historyMode === "fixed") {
    const limit = Math.max(0, settings.historyMessageLimit - 1);
    selected = limit ? body.slice(-limit) : [];
  } else if (settings.historyMode === "window") {
    budget = settings.historyTokenBudget ?? historyBudgetForModel(model);
    let tokens = estimateHistoryTokens(prompt);
    // The current question counts toward the floor and ceiling and is always
    // sent, even when it exceeds the configured budget.
    let count = 1;
    let start = body.length;
    for (let i = body.length - 1; i >= 0; i--) {
      const next = estimateHistoryTokens(historyMessageContent(body[i], settings.sourceContextInjectionEnabled));
      if (count >= settings.historyMaxKeep || (count >= settings.historyMinKeep && tokens + next > budget)) break;
      tokens += next;
      count++;
      start = i;
    }
    selected = body.slice(start);
    if (start > 0 && selected[0]?.role !== "user") {
      const firstQuestion = selected.findIndex(message => message.role === "user");
      if (firstQuestion > 0) selected = selected.slice(firstQuestion);
    }
  }
  return {
    messages: selected,
    droppedCount: body.length - selected.length,
    budget,
    estimatedTokens: estimateHistoryTokens(prompt) + selected.reduce((total, item) => total + estimateHistoryTokens(historyMessageContent(item, settings.sourceContextInjectionEnabled)), 0),
  };
}
