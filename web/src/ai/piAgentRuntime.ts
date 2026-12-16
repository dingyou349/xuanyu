import { Agent, type AgentTool, type StreamFn } from "@earendil-works/pi-agent-core";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/utils/event-stream";
import type { AssistantMessage, JsonObject, Message, Model, ToolCall } from "@earendil-works/pi-ai";
import type { AiAgentActivity, AiAgentStep } from "./AiAgentRun";
import type { AiRequestMessage } from "./aiSendContext";
import type { PiModelMessage, PiModelToolCall, PiToolDefinition } from "./piModelTransport";

export interface PiPreparedTool {
  content: string;
  label?: string;
  accept?: () => void;
  progress?: AiAgentActivity["progress"];
}

export interface PiTool extends PiToolDefinition {
  label: string;
  timeoutMs?: number;
  authorizationScope?: "external" | "local";
  authorize?: (args: unknown) => string;
  prepare: (args: unknown, signal: AbortSignal, callId: string, round: number) => Promise<PiPreparedTool>;
}

export interface PiRunOptions {
  messages: AiRequestMessage[];
  signal: AbortSignal;
  model?: string;
  tools?: PiTool[];
  reviewToolResults?: boolean;
  evidence?: ReturnType<typeof createTurnEvidence>;
  isCurrent?: () => boolean;
  denyTool?: (name: string) => boolean;
  generate: (request: {
    messages: PiModelMessage[];
    tools: PiToolDefinition[];
    signal: AbortSignal;
    onChunk: (text: string, reasoning?: string) => void;
    beforeDispatch: () => void;
  }) => Promise<{ text: string; toolCalls: PiModelToolCall[] }>;
  onActivity?: (activity: AiAgentActivity) => void;
  onText?: (text: string, reasoning: string) => void;
  onToolDispatch?: (name: string, content: string) => void;
  onToolCompleted?: (name: string) => void;
}

interface Answer {
  text: string;
  reasoning: string;
  steering: { content: string; createdAt: number }[];
  steps: AiAgentStep[];
}

export type PiTurnResult = (({ status: "complete" } & Answer)
  | ({ status: "failed"; error: unknown } & Answer)
  | ({ status: "aborted" } & Partial<Answer>)) & { unsentSteering?: string[] };

const modelPlaceholder: Model<"openai-completions"> = {
  id: "xuanyu", name: "Xuanyu", api: "openai-completions", provider: "openai", baseUrl: "",
  reasoning: false, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 131_072, maxTokens: 16_384,
};
const MAX_MODEL_CALLS = 6;
const MAX_TOOL_CALLS = 16;
const MAX_TOOL_BYTES = 96_000;
const MAX_STEERING = 4;
const changed = () => new Error("当前命盘、资料、模型或会话已变化，请重新发起问策。");

async function prepareWithTimeout<T>(parent: AbortSignal, work: (signal: AbortSignal) => Promise<T>, timeoutMs = 45_000): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  parent.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, timeoutMs);
  let rejectOnAbort: (() => void) | undefined;
  try {
    if (parent.aborted) cancel();
    if (controller.signal.aborted) throw new DOMException("工具已停止", "AbortError");
    const stopped = new Promise<never>((_resolve, reject) => {
      rejectOnAbort = () => reject(new DOMException("工具已停止", "AbortError"));
      controller.signal.addEventListener("abort", rejectOnAbort, { once: true });
    });
    return await Promise.race([stopped, work(controller.signal)]);
  } finally {
    if (rejectOnAbort) controller.signal.removeEventListener("abort", rejectOnAbort);
    parent.removeEventListener("abort", cancel);
    clearTimeout(timeout);
  }
}

function toModelMessages(messages: Message[], calls: Map<string, PiModelToolCall>): PiModelMessage[] {
  const result: PiModelMessage[] = [];
  for (const message of messages) {
    if (message.role === "system" || message.role === "user") {
      if (typeof message.content === "string" && message.content.trim()) {
        result.push({ role: message.role, content: message.content });
      }
      continue;
    }
    const content = message.content.flatMap(part => part.type === "text" ? [part.text] : []).join("");
    if (message.role === "assistant") {
      const toolCalls = message.content.flatMap(part => part.type === "toolCall" ? [calls.get(part.id) ?? part] : []);
      const reasoning = message.content.flatMap(part => part.type === "thinking" ? [part.thinking] : []).join("");
      result.push({ role: "assistant", content, ...(toolCalls.length ? { toolCalls } : {}), ...(reasoning ? { reasoning } : {}) });
    } else {
      result.push({ role: "tool", content, name: message.toolName, callId: message.toolCallId, isError: message.isError });
    }
  }
  return result;
}

function toPiMessage(message: AiRequestMessage, timestamp: number, model: Model<"openai-completions">): Message {
  if (message.role === "assistant") {
    return { role: "assistant", content: [{ type: "text", text: message.content }], api: model.api,
      provider: model.provider, model: model.id, timestamp, stopReason: "stop", usage: emptyUsage() };
  }
  return { role: message.role, content: message.content, timestamp };
}

function emptyUsage(): AssistantMessage["usage"] {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
}

/** Pi owns the loop. Horosa provides model I/O, scoped context and local tool execution. */
export function createPiRun(options: PiRunOptions) {
  const model = { ...modelPlaceholder, id: options.model || modelPlaceholder.id };
  const definitions = options.tools ?? [];
  const declared = new Map(definitions.map(tool => [tool.name, tool]));
  const callMetadata = new Map<string, PiModelToolCall>();
  const decisions = new Map<string, (approved: boolean) => void>();
  const steps = new Map<string, AiAgentStep>();
  const queued = new Map<number, string>();
  const steering: Answer["steering"] = [];
  const toolNamesThisRound = new Set<string>();
  let phase: AiAgentActivity["phase"] = "connecting";
  let progress: AiAgentActivity["progress"];
  let requestCount = 0;
  let toolCount = 0;
  let toolBytes = 0;
  let steeringCount = 0;
  let text = "";
  let reasoning = "";
  let previouslyDisplayed = { text: "", reasoning: "" };
  let fault: { error: unknown } | undefined;
  let settled = false;

  function notify(next: AiAgentActivity["phase"] = phase) {
    phase = next;
    const stopped = next === "stopped" || next === "error";
    if (stopped) {
      for (const step of steps.values()) {
        if (step.state === "ready") steps.set(step.id, { ...step, state: "error", detail: "未发送" });
      }
    }
    const visible = [...steps.values()].map(step => stopped ? {
      id: step.id, label: step.label, state: step.state === "approval" ? "error" as const : step.state, detail: step.detail,
    } : step);
    options.onActivity?.({ phase, steps: visible, steeringPending: queued.size > 0, ...(progress ? { progress } : {}) });
  }

  function showStep(step: AiAgentStep, next: AiAgentActivity["phase"] = "working") {
    steps.set(step.id, step);
    notify(next);
  }

  function checkScope(signal: AbortSignal) {
    if (signal.aborted || options.signal.aborted) throw new DOMException("已停止问策", "AbortError");
    if (options.isCurrent?.() === false) throw changed();
  }

  function waitForDecision(id: string, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false);
    return new Promise(resolve => {
      const finish = (approved: boolean) => {
        decisions.delete(id);
        signal.removeEventListener("abort", abort);
        resolve(approved);
      };
      const abort = () => finish(false);
      decisions.set(id, finish);
      signal.addEventListener("abort", abort, { once: true });
    });
  }

  const toolEvidence = new Map<string, TurnEvidenceEntry[]>();
  const dispatchedTools = new Set<string>();
  const tools: AgentTool[] = definitions.map(tool => ({
    name: tool.name, label: tool.label, description: tool.description, parameters: tool.parameters,
    execute: async (id, args, signal = options.signal) => {
      const step = { id, label: tool.label };
      showStep({ ...step, state: "preparing" });
      try {
        checkScope(signal);
        if (options.denyTool?.(tool.name)) {
          showStep({ ...step, state: "denied", detail: "本机规则已拒绝" });
          return { content: [{ type: "text", text: "本机规则已拒绝执行此工具。" }], details: undefined, isError: true };
        }
        const input = callMetadata.get(id)?.arguments ?? args;
        if (tool.authorize) {
          const preview = tool.authorize(input);
          const decision = waitForDecision(id, signal);
          const isLocalWrite = tool.authorizationScope === "local";
          showStep(
            { ...step, state: "approval", preview, ...(isLocalWrite ? { localWrite: true } : { external: true }) },
            "approval",
          );
          const approved = await decision;
          checkScope(signal);
          if (!approved) {
            showStep({ ...step, state: "denied" });
            return {
              content: [{ type: "text", text: isLocalWrite ? "用户未批准写入本机数据。" : "用户未批准向外部服务发送这些参数。" }],
              details: undefined,
              isError: true,
            };
          }
          showStep({ ...step, state: "preparing" });
        }
        const prepared = await prepareWithTimeout(signal, scoped => tool.prepare(input, scoped, id, requestCount), tool.timeoutMs);
        checkScope(signal);
        const content = prepared.content;
        const bytes = new TextEncoder().encode(content).byteLength;
        if (!content.trim() || bytes + toolBytes > MAX_TOOL_BYTES) throw new Error("工具结果为空或超过本轮发送预算。");
        const label = prepared.label ?? step.label;
        if (options.reviewToolResults) {
          const next = waitForDecision(id, signal);
          showStep({ id, label, state: "approval", preview: content }, "approval");
          const approved = await next;
          checkScope(signal);
          if (!approved) {
            showStep({ id, label, state: "denied" });
            return { content: [{ type: "text", text: "用户未批准发送这项工具结果。请只使用已确认的信息。" }], details: undefined, isError: true };
          }
        }
        prepared.accept?.();
        if (prepared.progress) progress = prepared.progress;
        toolBytes += bytes;
        if (options.evidence && !prepared.progress) toolEvidence.set(id, options.evidence.addTool(tool.name, label, content));
        showStep(options.reviewToolResults
          ? { id, label, state: "approved", preview: content }
          : { id, label, state: "ready" });
        return { content: [{ type: "text", text: content }], details: undefined };
      } catch (error) {
        showStep({ ...step, state: "error", detail: signal.aborted ? "已停止" : "工具未取得可发送的内容" });
        // The tool error is sent to the model. Keep private error details on device.
        throw new Error("该工具未取得可用结果。请说明缺失，勿猜测盘面。", { cause: error });
      }
    },
  }));

  const streamFn: StreamFn = (_model, context, streamOptions) => {
    const stream = createAssistantMessageEventStream();
    const signal = streamOptions?.signal ?? options.signal;
    const partial: AssistantMessage = { ...toPiMessage({ role: "assistant", content: "" }, Date.now(), model) as AssistantMessage,
      content: [], stopReason: "pending" };
    if (text.trim()) previouslyDisplayed = { text, reasoning };
    text = "";
    reasoning = "";
    options.onText?.("", "");
    notify("connecting");
    stream.push({ type: "start", partial });
    let closed = false;
    function fail(reason: "error" | "aborted") {
      if (closed) return;
      closed = true;
      signal.removeEventListener("abort", stop);
      partial.stopReason = reason;
      partial.errorMessage = "问策生成中断";
      stream.push({ type: "error", reason, error: partial });
    }
    const stop = () => fail("aborted");
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) stop();

    function publish(delta: string, reasoningDelta = "") {
      if (closed || signal.aborted) return;
      if (delta) {
        text += delta;
        stream.push({ type: "text_delta", contentIndex: 0, delta, partial });
      }
      if (reasoningDelta) {
        reasoning += reasoningDelta;
        stream.push({ type: "thinking_delta", contentIndex: 1, delta: reasoningDelta, partial });
      }
      if (delta || reasoningDelta) {
        if (phase !== "answering") notify("answering");
        options.onText?.(text, reasoning);
      }
    }

    void (async () => {
      try {
        checkScope(signal);
        toolNamesThisRound.clear();
        requestCount += 1;
        const advertised = requestCount < MAX_MODEL_CALLS
          ? definitions.map(({ name, description, parameters }) => ({ name, description, parameters })) : [];
        const messages = toModelMessages(context.messages, callMetadata);
        const evidence = messages.flatMap(message => message.role === "tool" && !message.isError
          ? toolEvidence.get(message.callId) ?? [] : []);
        const beforeDispatch = () => {
          checkScope(signal);
          options.evidence?.markDispatched(evidence);
          let changedActivity = false;
          for (const message of context.messages) {
            if (message.role !== "user") continue;
            const content = queued.get(message.timestamp);
            if (content === undefined) continue;
            steering.push({ content, createdAt: message.timestamp });
            queued.delete(message.timestamp);
            changedActivity = true;
          }
          for (const message of messages) {
            if (message.role !== "tool" || message.isError) continue;
            if (!dispatchedTools.has(message.callId)) {
              dispatchedTools.add(message.callId);
              options.onToolDispatch?.(message.name, message.content);
              options.onToolCompleted?.(message.name);
            }
            const step = steps.get(message.callId);
            if (step?.state !== "ready") continue;
            steps.set(step.id, { ...step, state: "sent" });
            changedActivity = true;
          }
          if (changedActivity) notify();
        };
        const reply = await options.generate({ messages: addEvidenceGuide(messages, evidence), tools: advertised, signal, onChunk: publish, beforeDispatch });
        checkScope(signal);
        if (reply.toolCalls.length > 8 || (reply.toolCalls.length && !advertised.length)) throw new Error("模型超过本轮工具调用上限。");
        const advertisedNames = new Set(advertised.map(tool => tool.name));
        const checkedCalls: ToolCall[] = [];
        for (const call of reply.toolCalls) {
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(call.id) || callMetadata.has(call.id) ||
              !advertisedNames.has(call.name) || toolNamesThisRound.has(call.name)) {
            throw new Error("模型返回无法识别或重复的工具调用，已停止本轮。");
          }
          callMetadata.set(call.id, call);
          toolNamesThisRound.add(call.name);
          checkedCalls.push({ type: "toolCall", id: call.id, name: call.name, arguments: call.arguments as JsonObject,
            ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}) });
        }
        if (toolCount + checkedCalls.length > MAX_TOOL_CALLS) throw new Error("本轮工具次数已达上限。");
        toolCount += checkedCalls.length;
        partial.content = [...(reply.text ? [{ type: "text" as const, text: reply.text }] : []),
          ...(reasoning ? [{ type: "thinking" as const, thinking: reasoning }] : []), ...checkedCalls];
        partial.stopReason = checkedCalls.length ? "toolUse" : "stop";
        text = reply.text;
        closed = true;
        signal.removeEventListener("abort", stop);
        stream.push({ type: "done", reason: partial.stopReason, message: partial });
      } catch (error) {
        if (closed) return;
        fault = { error };
        fail(signal.aborted ? "aborted" : "error");
      }
    })();
    return stream;
  };

  const transcript = options.messages.map((message, index) => toPiMessage(message, index, model));
  const agent = new Agent({
    initialState: { model, tools, messages: transcript.slice(0, -1) }, streamFn, toolExecution: "sequential",
    steeringMode: "all", identity: { attribution: null },
    finishTurn: async () => requestCount >= MAX_MODEL_CALLS || fault ? { action: "end" } : undefined,
  });
  const unsubscribe = agent.subscribe(event => {
    if (event.type === "tool_execution_end" && event.isError && !steps.has(event.toolCallId)) {
      showStep({ id: event.toolCallId, label: declared.get(event.toolName)?.label ?? "工具调用", state: "error", detail: "工具参数无效" });
    }
  });
  function collectUnsentSteering(): { unsentSteering?: string[] } {
    if (!queued.size) return {};
    const unsentSteering = [...queued.values()];
    queued.clear();
    return { unsentSteering };
  }

  const abort = () => agent.abort();
  options.signal.addEventListener("abort", abort, { once: true });
  const answer = (async (): Promise<PiTurnResult> => {
    try {
      checkScope(options.signal);
      if (!transcript.length || transcript.at(-1)?.role !== "user") throw new Error("问策需要一条用户消息。");
      await agent.prompt(transcript.at(-1)!);
      if (fault) throw fault.error;
      checkScope(options.signal);
      if (!text.trim()) throw new Error("模型没有返回正文，请检查模型服务后重试");
      const unsent = collectUnsentSteering();
      notify("complete");
      return { status: "complete", text, reasoning, steering, steps: [...steps.values()], ...unsent };
    } catch (error) {
      const unsent = collectUnsentSteering();
      const partial = text.trim() || !previouslyDisplayed.text ? { text, reasoning } : previouslyDisplayed;
      if (options.signal.aborted) {
        notify("stopped");
        return { status: "aborted", ...unsent, ...(partial.text || partial.reasoning || steering.length || steps.size
          ? { ...partial, steering, steps: [...steps.values()] } : {}) };
      }
      notify("error");
      return { status: "failed", error: fault?.error ?? error, ...partial, steering, steps: [...steps.values()], ...unsent };
    } finally {
      settled = true;
      options.signal.removeEventListener("abort", abort);
      unsubscribe();
    }
  })();

  return {
    answer,
    decide(id: string, approved: boolean) {
      const pending = decisions.get(id);
      if (!pending || options.signal.aborted || settled) return false;
      if (options.isCurrent?.() === false) {
        fault = { error: changed() };
        notify("error");
        pending(false);
        agent.abort();
        return false;
      }
      pending(approved);
      return true;
    },
    steer(input: string) {
      const content = input.trim();
      if (!definitions.length || !content || content.length > 2_000 || settled || options.signal.aborted ||
          steeringCount >= MAX_STEERING || requestCount >= MAX_MODEL_CALLS || options.isCurrent?.() === false) return false;
      const timestamp = Date.now() + steeringCount++;
      queued.set(timestamp, content);
      agent.steer({ role: "user", content, timestamp });
      notify();
      return true;
    },
  };
}
import { addEvidenceGuide, type createTurnEvidence, type TurnEvidenceEntry } from "./turnEvidence";
