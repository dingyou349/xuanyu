import { apiV2Stream } from "../../api";
import { streamChatCompletion } from "../../aiModelService";
import { resolveServerReasoningEffort } from "../providerTelemetry";
import { buildSmartFollowups } from "./smartFollowups";
import {
  AGENT_ENVELOPE_END_TAG,
  AGENT_ENVELOPE_START_TAG,
  buildOfflineGroundingPreviewMarkdown,
  createEnvelopeStreamStripper,
  resolveSynthesisCards,
} from "./synthesisCards";
import { buildAgentTurnContextPayload } from "./turnPayload";
import type {
  AgentTurnOutcome,
  AgentTurnRequestInput,
  SynthesisEnvelopeItem,
} from "./types";

export { buildAgentTurnContextPayload, compactSourceSignature } from "./turnPayload";

export const AGENT_ANTI_HALLUCINATION_DIRECTIVE = [
  "你是玄语「灵枢」多维度命理智能体。请严格遵守以下实算防幻觉准则：",
  "1. 仅可依据下方【实算盘面依据】中标明「已实算」的干支、星曜、宫位、格局、吉日与起课数据作答。",
  "2. 凡标注为「尚未成盘」或「待核实」的项目，必须如实说明尚未成盘或待核实，严禁编造具体度数、神煞、四化或流年干支。",
  "3. 面向用户统一使用「你」作为称谓，语言自然沉稳、层次清晰，避免堆砌无依据的恐吓断语。",
  `4. 在 Markdown 正文完全结束后的最末尾，追加唯一闭合结构化信封（标签外勿加多余代码块）：${AGENT_ENVELOPE_START_TAG}{"synthesis":[{"id":"syn-1","title":"多维合参结论","summary":"一句话总括跨体系依据","consensus":["共识点1"],"divergence":["留意点或缺失提示"]}],"followups":["追问1","追问2","追问3"]}${AGENT_ENVELOPE_END_TAG}`,
].join("\n");

export function buildAgentSystemPrompt(input: AgentTurnRequestInput): string {
  const { orchestration, extraSystemPrompt, systemPromptOverride } = input;
  const override = systemPromptOverride?.trim();
  if (override) {
    const parts = [
      override,
      override.includes(AGENT_ENVELOPE_START_TAG) ? "" : AGENT_ANTI_HALLUCINATION_DIRECTIVE,
      extraSystemPrompt?.trim() ? `【补充要求】\n${extraSystemPrompt.trim()}` : "",
    ];
    return parts.filter(Boolean).join("\n\n");
  }
  const { plan, groundedFacts, actions } = orchestration;

  const factLines = groundedFacts.map((fact) => {
    const tag =
      fact.status === "computed" ? "已实算" : fact.status === "unverified" ? "待核实" : "尚未成盘";
    const detail = fact.detail ? `\n  详细数据：${fact.detail.slice(0, 40000)}` : "";
    const sig = fact.sourceSignature ? ` [签名:${fact.sourceSignature.slice(0, 16)}]` : "";
    return `- [${tag}] ${fact.label}${sig}：${fact.summary}${detail}`;
  });

  const sections = [
    AGENT_ANTI_HALLUCINATION_DIRECTIVE,
    `【当前服务维度】${plan.intentLabel}（${plan.serviceMode}）`,
    actions.locationDisclosure ? `【坐标基准披露】${actions.locationDisclosure}` : "",
    actions.missingPartnerProfile ? "【合盘状态】当前未绑定对方档案，仅依据本人单盘作感情维度实算分析。" : "",
    actions.zeriWindow
      ? `【择吉窗口】${actions.zeriWindow.startDate} 至 ${actions.zeriWindow.endDate}（${actions.zeriWindow.days}天），首选 ${actions.zeriWindow.topPickDate || "待定"}`
      : "",
    "【实算盘面依据】",
    factLines.length ? factLines.join("\n") : "- 当前未挂载生辰盘面，请基于传统术数原理作答。",
    extraSystemPrompt?.trim() ? `【补充要求】\n${extraSystemPrompt.trim()}` : "",
  ];

  return sections.filter(Boolean).join("\n\n");
}

function normalizeMessagesForTurn(
  input: AgentTurnRequestInput,
  includeSystemPrompt: boolean,
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const history = (input.history ?? [])
    .filter((msg) => msg && msg.content.trim().length > 0)
    .slice(-16)
    .map((msg) => ({ role: msg.role, content: msg.content }));
  const userTurn = { role: "user" as const, content: input.query.trim() };
  if (!includeSystemPrompt) {
    const extra = input.extraSystemPrompt?.trim();
    if (extra && !history.some((m) => (m.role as string) === "system" && m.content.includes(extra))) {
      return [{ role: "system", content: `【补充要求】\n${extra}` }, ...history, userTurn];
    }
    return [...history, userTurn];
  }
  return [{ role: "system" as const, content: buildAgentSystemPrompt(input) }, ...history, userTurn];
}

function finalizeTurnOutcome(opts: {
  input: AgentTurnRequestInput;
  markdown: string;
  reasoning: string;
  envelope: ReturnType<ReturnType<typeof createEnvelopeStreamStripper>["finish"]>["envelope"];
  serverCards?: SynthesisEnvelopeItem[] | null;
  serverFollowups?: string[] | null;
  partial: boolean;
  interruptedError?: string;
  mode: AgentTurnOutcome["mode"];
}): AgentTurnOutcome {
  const { input, markdown, reasoning, envelope, serverCards, serverFollowups, partial, interruptedError, mode } = opts;
  const resolved = resolveSynthesisCards({
    envelope,
    serverCards,
    plan: input.orchestration.plan,
    groundedFacts: input.orchestration.groundedFacts,
    secondaryCharts: input.orchestration.projection.secondaryCharts,
    actions: input.orchestration.actions,
    noModelConfigured: mode === "offline",
  });
  const followups = buildSmartFollowups({
    query: input.query,
    plan: input.orchestration.plan,
    groundedFacts: input.orchestration.groundedFacts,
    actions: input.orchestration.actions,
    llmFollowups: serverFollowups ?? envelope?.followups,
    answerMarkdown: markdown,
  });
  input.callbacks?.onSynthesis?.(resolved.cards, resolved.fallbackUsed);
  input.callbacks?.onFollowups?.(followups);
  return {
    markdown,
    ...(reasoning ? { reasoning } : {}),
    synthesisCards: resolved.cards,
    followups,
    fallbackUsed: resolved.fallbackUsed,
    partial,
    ...(interruptedError ? { interruptedError } : {}),
    mode,
  };
}

async function consumeAgentSseStream(
  response: Response,
  input: AgentTurnRequestInput,
  initialPhase?: string,
): Promise<AgentTurnOutcome> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("服务响应未返回可读流，请重试");
  }

  const decoder = new TextDecoder();
  const stripper = createEnvelopeStreamStripper();
  let buffer = "";
  let currentEvent = "message";
  let visibleMarkdown = "";
  let reasoning = "";
  let serverCards: SynthesisEnvelopeItem[] | null = null;
  let serverFollowups: string[] | null = null;
  let streamError: string | undefined;
  let doneSeen = false;
  let lastPhase = initialPhase ?? "";

  const processLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, "");
    if (!line) {
      currentEvent = "message";
      return;
    }
    if (line.startsWith(":")) return;
    if (line.startsWith("event:")) {
      currentEvent = line.slice(6).trim();
      return;
    }
    if (!line.startsWith("data:")) return;

    const payload = line.slice(5).trim();
    if (payload === "[DONE]") {
      doneSeen = true;
      return;
    }

    if (currentEvent === "error") {
      try {
        const parsedErr = JSON.parse(payload);
        streamError = parsedErr?.message || parsedErr?.error?.message || payload;
      } catch {
        streamError = payload || "流式输出意外中断";
      }
      return;
    }

    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(payload);
    } catch {
      return;
    }
    const parsed = parsedRaw && typeof parsedRaw === "object" ? (parsedRaw as Record<string, unknown>) : null;

    if (currentEvent === "agent" || parsed?.type) {
      if (parsed?.type === "phase" && typeof parsed.phase === "string") {
        if (parsed.phase !== lastPhase) {
          lastPhase = parsed.phase;
          input.callbacks?.onPhase?.({
            type: "phase",
            phase: parsed.phase,
            label: typeof parsed.label === "string" ? parsed.label : "正在生成合参研判",
          });
        }
        return;
      }
      if (parsed?.type === "synthesis" && Array.isArray(parsed.cards)) {
        serverCards = parsed.cards;
        return;
      }
      if (parsed?.type === "followups" && Array.isArray(parsed.items)) {
        serverFollowups = parsed.items.filter((item: unknown): item is string => typeof item === "string");
        return;
      }
    }

    if (parsed?.error) {
      const errObj = parsed.error && typeof parsed.error === "object" ? (parsed.error as Record<string, unknown>) : null;
      streamError = (typeof errObj?.message === "string" && errObj.message) || "服务返回中断";
      return;
    }

    const choices = Array.isArray(parsed?.choices) ? parsed.choices : [];
    const firstChoice = choices[0] && typeof choices[0] === "object" ? (choices[0] as Record<string, unknown>) : null;
    const delta = firstChoice?.delta && typeof firstChoice.delta === "object" ? (firstChoice.delta as Record<string, unknown>) : null;
    const contentDelta = typeof delta?.content === "string" ? delta.content : "";
    const reasoningDelta =
      typeof delta?.reasoning_content === "string"
        ? delta.reasoning_content
        : typeof delta?.reasoning === "string"
          ? delta.reasoning
          : "";

    if (reasoningDelta) reasoning += reasoningDelta;
    if (contentDelta || reasoningDelta) {
      const cleanDelta = contentDelta ? stripper.push(contentDelta) : "";
      if (cleanDelta) visibleMarkdown += cleanDelta;
      if (cleanDelta || reasoningDelta) {
        input.callbacks?.onChunk?.(cleanDelta, visibleMarkdown, reasoningDelta || undefined);
      }
    }
  };

  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimedOut = false;
  const resetIdleTimer = () => {
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { idleTimedOut = true; void reader.cancel().catch(() => {}); }, 90_000);
  };
  try {
    resetIdleTimer();
    while (true) {
      if (input.signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new DOMException("请求已取消", "AbortError");
      }
      const { value, done } = await reader.read();
      resetIdleTimer();
      if (idleTimedOut) { streamError = "云端模型长时间未继续输出，连接已超时，请重试。"; break; }
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) { processLine(line); if (streamError) break; }
      if (streamError) break;
    }
    if (!streamError && buffer.trim()) processLine(buffer);
  } catch (error) {
    if (idleTimedOut) streamError = "云端模型长时间未继续输出，连接已超时，请重试。";
    else if (input.signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      const tail = stripper.finish();
      if (tail.remainingMarkdown) visibleMarkdown += tail.remainingMarkdown;
      return finalizeTurnOutcome({ input, markdown: visibleMarkdown, reasoning, envelope: tail.envelope, serverCards, serverFollowups, partial: true, interruptedError: "已停止生成", mode: "server" });
    } else streamError = error instanceof Error ? error.message : "流式连接意外中断";
  } finally {
    if (idleTimer !== null) clearTimeout(idleTimer);
  }

  const finished = stripper.finish();
  if (finished.remainingMarkdown) {
    visibleMarkdown += finished.remainingMarkdown;
    input.callbacks?.onChunk?.(finished.remainingMarkdown, visibleMarkdown);
  }
  const partial = Boolean(streamError || !doneSeen);
  const interruptedError =
    streamError ??
    (!doneSeen ? "连接在未收到结束标记前中断，模型请求结果未知。请先查看用量记录。" : undefined);
  return finalizeTurnOutcome({
    input,
    markdown: visibleMarkdown,
    reasoning,
    envelope: finished.envelope,
    serverCards,
    serverFollowups,
    partial,
    interruptedError,
    mode: "server",
  });
}

/**
 * Execute an Agent Hub turn across Server Mode (`POST /api/v2/ai/agent/turn`),
 * Custom API / Ollama Mode (`streamChatCompletion` with identical anti-hallucination prompt & envelope stripping),
 * or No-Model Offline Grounding Preview Mode.
 */
export async function runAgentTurn(input: AgentTurnRequestInput): Promise<AgentTurnOutcome> {
  if (input.mode === "offline") {
    input.callbacks?.onPhase?.({
      type: "phase",
      phase: "offline_preview",
      label: "已完成本地实算盘面速览",
    });
    const markdown = buildOfflineGroundingPreviewMarkdown(input.orchestration);
    input.callbacks?.onChunk?.(markdown, markdown);
    const { cards } = resolveSynthesisCards({
      envelope: null,
      plan: input.orchestration.plan,
      groundedFacts: input.orchestration.groundedFacts,
      secondaryCharts: input.orchestration.projection.secondaryCharts,
      actions: input.orchestration.actions,
      noModelConfigured: true,
    });
    const followups = buildSmartFollowups({
      query: input.query,
      plan: input.orchestration.plan,
      groundedFacts: input.orchestration.groundedFacts,
      actions: input.orchestration.actions,
      answerMarkdown: markdown,
    });
    input.callbacks?.onSynthesis?.(cards, true);
    input.callbacks?.onFollowups?.(followups);
    return {
      markdown,
      synthesisCards: cards,
      followups,
      fallbackUsed: true,
      partial: false,
      mode: "offline",
    };
  }

  if (input.mode === "server") {
    const agentContext = buildAgentTurnContextPayload(input);
    const messages = normalizeMessagesForTurn(input, false);
    const reasoningEffort = resolveServerReasoningEffort(input.serverModel || "", input.thinkingLevel);
    const body: Record<string, unknown> = {
      messages,
      agentContext,
      ...((!input.trial || input.allowTrialModel) && input.serverModel ? { model: input.serverModel } : {}),
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
      ...(input.topP !== undefined ? { top_p: input.topP } : {}),
      ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
    };
    input.callbacks?.onPhase?.({
      type: "phase",
      phase: "synthesizing",
      label: "已连接云端模型，正在推演思考…",
    });
    const response = await apiV2Stream("/ai/agent/turn", body, {
      signal: input.signal,
      trial: input.trial,
    });
    return consumeAgentSseStream(response, input, "synthesizing");
  }

  // Custom API / Ollama Mode using streamChatCompletion with identical directive & sliding-buffer stripper
  const messages = normalizeMessagesForTurn(input, true);
  const stripper = createEnvelopeStreamStripper();
  let visibleMarkdown = "";
  let reasoning = "";
  let sawChunk = false;
  let interruptedError: string | undefined;

  input.callbacks?.onPhase?.({
    type: "phase",
    phase: "synthesizing",
    label: "已结合实算盘面生成合参研判",
  });

  try {
    const resultText = await streamChatCompletion({
      mode: "custom",
      customConfig: input.customConfig,
      messages,
      signal: input.signal,
      task: "final",
      ...(input.routeOverride !== undefined ? { routeOverride: input.routeOverride } : {}),
      sampling: {
        temperature: input.temperature ?? input.customConfig?.temperature ?? 0.7,
        topP: input.topP ?? null,
        ...(input.thinkingLevel !== undefined ? { thinkingLevel: input.thinkingLevel } : {}),
      },
      onChunk: (delta, reasoningDelta) => {
        if (delta) sawChunk = true;
        if (reasoningDelta) reasoning += reasoningDelta;
        const cleanDelta = delta ? stripper.push(delta) : "";
        if (cleanDelta) visibleMarkdown += cleanDelta;
        if (cleanDelta || reasoningDelta) {
          input.callbacks?.onChunk?.(cleanDelta, visibleMarkdown, reasoningDelta);
        }
      },
    });
    if (!sawChunk && typeof resultText === "string" && resultText) {
      const cleanDelta = stripper.push(resultText);
      if (cleanDelta) {
        visibleMarkdown += cleanDelta;
        input.callbacks?.onChunk?.(cleanDelta, visibleMarkdown);
      }
    }
  } catch (error) {
    const aborted = Boolean(input.signal?.aborted || (error instanceof Error && error.name === "AbortError"));
    if (!aborted && !visibleMarkdown.trim()) {
      throw error;
    }
    interruptedError = aborted
      ? "已停止生成"
      : error instanceof Error
        ? error.message
        : "模型响应意外中断";
  }

  const finished = stripper.finish();
  if (finished.remainingMarkdown) {
    visibleMarkdown += finished.remainingMarkdown;
    input.callbacks?.onChunk?.(finished.remainingMarkdown, visibleMarkdown);
  }
  return finalizeTurnOutcome({
    input,
    markdown: visibleMarkdown,
    reasoning,
    envelope: finished.envelope,
    partial: Boolean(interruptedError),
    interruptedError,
    mode: "custom",
  });
}
