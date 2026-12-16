import type { StreamUsageTelemetry } from "../aiModelService";
import { readModelEvents } from "./modelSse";
import type { NativeProvider } from "./nativeProviders";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function extractOpenAIResponsesText(value: unknown): string {
  const root = asRecord(value);
  if (!root) return "";
  if (typeof root.output_text === "string" && root.output_text.trim()) {
    return root.output_text;
  }
  if (!Array.isArray(root.output)) return "";
  const chunks: string[] = [];
  for (const item of root.output) {
    const rec = asRecord(item);
    if (!rec || !Array.isArray(rec.content)) continue;
    for (const part of rec.content) {
      const partRec = asRecord(part);
      if (
        partRec &&
        (partRec.type === "output_text" || partRec.type === "text") &&
        typeof partRec.text === "string" &&
        partRec.text
      ) {
        chunks.push(partRec.text);
      }
    }
  }
  return chunks.join("");
}

export function nativeConnectionHasText(provider: NativeProvider, value: unknown): boolean {
  if (provider === "openai-responses") {
    return Boolean(extractOpenAIResponsesText(value).trim());
  }
  const root = asRecord(value);
  if (!root) return false;
  if (provider === "anthropic") {
    const validStop =
      root.stop_reason === undefined ||
      root.stop_reason === null ||
      (typeof root.stop_reason === "string" &&
        ["end_turn", "stop_sequence", "max_tokens"].includes(root.stop_reason));
    return (
      validStop &&
      Array.isArray(root.content) &&
      root.content.some((part) => {
        const partRec = asRecord(part);
        return Boolean(partRec?.type === "text" && typeof partRec.text === "string" && partRec.text.trim());
      })
    );
  }
  const candidates = Array.isArray(root.candidates) ? root.candidates : [];
  const candidate = asRecord(candidates[0]);
  const content = asRecord(candidate?.content);
  return (
    candidate?.finishReason === "STOP" &&
    Array.isArray(content?.parts) &&
    content.parts.some((part) => {
      const partRec = asRecord(part);
      return Boolean(partRec && !partRec.thought && typeof partRec.text === "string" && partRec.text.trim());
    })
  );
}

/** Read standard multiline SSE; a terminal status is required before text is complete. */
export async function readNativeStream(
  response: Response,
  provider: NativeProvider,
  onChunk: (text: string, reasoning: string) => void,
  abortIfNeeded: () => void,
  touch: () => void,
  onUsage?: (usage: StreamUsageTelemetry) => void,
): Promise<string> {
  let result = "";
  let terminal = false;
  let stopReason = "";
  let anthropicInputTokens: number | undefined;
  const emit = (text: unknown, reasoning: boolean) => {
    if (typeof text !== "string" || !text) return;
    abortIfNeeded();
    if (!reasoning) {
      result += text;
      if (result.length > 2_000_000) throw new Error("模型输出超过本机处理上限，回答未完成");
    }
    onChunk(reasoning ? "" : text, reasoning ? text : "");
  };

  await readModelEvents(response, { abortIfNeeded, touch }, (raw, event) => {
    if (raw === "[DONE]") {
      if (provider === "openai-responses" && result.trim()) {
        terminal = true;
        if (!stopReason) stopReason = "completed";
      }
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("模型返回了无效的流式数据，回答未完成");
    }
    const item = asRecord(parsed);
    const itemError = asRecord(item?.error);
    if (event === "error" || item?.type === "error" || item?.error) {
      const detail =
        typeof itemError?.message === "string"
          ? itemError.message
          : typeof item?.message === "string"
            ? item.message
            : "";
      throw new Error(detail ? `模型服务返回错误：${detail}` : "模型服务返回错误，回答未完成");
    }

    if (provider === "openai-responses") {
      const eventType = typeof item?.type === "string" ? item.type : event;
      if (eventType === "response.output_text.delta") {
        emit(item?.delta, false);
        return;
      }
      if (
        eventType === "response.reasoning_summary_text.delta" ||
        eventType === "response.reasoning_text.delta"
      ) {
        emit(item?.delta, true);
        return;
      }
      if (eventType === "response.output_text.done" && !result && typeof item?.text === "string") {
        emit(item.text, false);
        return;
      }
      const itemResponse = asRecord(item?.response);
      if (eventType === "response.completed") {
        if (!result) {
          const fallback = extractOpenAIResponsesText(itemResponse ?? item);
          if (fallback) emit(fallback, false);
        }
        const usage = asRecord(itemResponse?.usage ?? item?.usage);
        if (usage) {
          const details = asRecord(usage.output_tokens_details);
          onUsage?.({
            ...(typeof usage.input_tokens === "number" ? { promptTokens: usage.input_tokens } : {}),
            ...(typeof usage.output_tokens === "number" ? { completionTokens: usage.output_tokens } : {}),
            ...(typeof details?.reasoning_tokens === "number"
              ? { reasoningTokens: details.reasoning_tokens }
              : {}),
            ...(typeof usage.total_tokens === "number" ? { totalTokens: usage.total_tokens } : {}),
          });
        }
        stopReason = "completed";
        terminal = true;
        return;
      }
      if (eventType === "response.incomplete") {
        const usage = asRecord(itemResponse?.usage ?? item?.usage);
        if (usage) {
          onUsage?.({
            ...(typeof usage.input_tokens === "number" ? { promptTokens: usage.input_tokens } : {}),
            ...(typeof usage.output_tokens === "number" ? { completionTokens: usage.output_tokens } : {}),
            ...(typeof usage.total_tokens === "number" ? { totalTokens: usage.total_tokens } : {}),
          });
        }
        const incompleteDetails = asRecord(itemResponse?.incomplete_details);
        stopReason =
          typeof incompleteDetails?.reason === "string" && incompleteDetails.reason
            ? incompleteDetails.reason
            : "max_output_tokens";
        terminal = true;
        return;
      }
      if (eventType === "response.failed") {
        const respError = asRecord(itemResponse?.error);
        const detail = typeof respError?.message === "string" ? respError.message : "";
        throw new Error(detail ? `模型服务返回错误：${detail}` : "模型服务返回错误，回答未完成");
      }
      return;
    }

    if (provider === "anthropic") {
      const msgRec = asRecord(item?.message);
      const msgUsage = asRecord(msgRec?.usage);
      if (item?.type === "message_start" && typeof msgUsage?.input_tokens === "number") {
        anthropicInputTokens = msgUsage.input_tokens;
        onUsage?.({ promptTokens: anthropicInputTokens });
      }
      const contentBlock = asRecord(item?.content_block);
      if (item?.type === "content_block_start" && contentBlock) {
        if (contentBlock.type === "tool_use") {
          throw new Error("模型请求了尚未接入的工具，回答未完成");
        }
        if (contentBlock.type === "text") emit(contentBlock.text, false);
        if (contentBlock.type === "thinking") emit(contentBlock.thinking, true);
      }
      const deltaRec = asRecord(item?.delta);
      if (item?.type === "content_block_delta" && deltaRec) {
        if (deltaRec.type === "text_delta") emit(deltaRec.text, false);
        if (deltaRec.type === "thinking_delta") emit(deltaRec.thinking, true);
      }
      if (item?.type === "message_delta") {
        if (typeof deltaRec?.stop_reason === "string") {
          stopReason = deltaRec.stop_reason;
        }
        const usageRec = asRecord(item?.usage);
        if (typeof usageRec?.output_tokens === "number") {
          const out = usageRec.output_tokens;
          onUsage?.({
            ...(anthropicInputTokens !== undefined ? { promptTokens: anthropicInputTokens } : {}),
            completionTokens: out,
            ...(anthropicInputTokens !== undefined ? { totalTokens: anthropicInputTokens + out } : {}),
          });
        }
      }
      if (item?.type === "message_stop") terminal = true;
      return;
    }

    // Gemini stream
    const promptFeedback = asRecord(item?.promptFeedback);
    if (promptFeedback?.blockReason) throw new Error("模型未接受本次输入，回答未完成");
    const um = asRecord(item?.usageMetadata);
    if (um) {
      onUsage?.({
        ...(typeof um.promptTokenCount === "number" ? { promptTokens: um.promptTokenCount } : {}),
        ...(typeof um.candidatesTokenCount === "number" ? { completionTokens: um.candidatesTokenCount } : {}),
        ...(typeof um.thoughtsTokenCount === "number" ? { reasoningTokens: um.thoughtsTokenCount } : {}),
        ...(typeof um.totalTokenCount === "number" ? { totalTokens: um.totalTokenCount } : {}),
      });
    }
    const candidates = Array.isArray(item?.candidates) ? item.candidates : [];
    const candidate = asRecord(candidates[0]);
    const content = asRecord(candidate?.content);
    for (const part of Array.isArray(content?.parts) ? content.parts : []) {
      const partRec = asRecord(part);
      if (partRec?.functionCall || partRec?.function_call) {
        throw new Error("模型请求了尚未接入的工具，回答未完成");
      }
      emit(partRec?.text, partRec?.thought === true);
    }
    if (
      typeof candidate?.finishReason === "string" &&
      candidate.finishReason !== "FINISH_REASON_UNSPECIFIED"
    ) {
      stopReason = candidate.finishReason;
      terminal = true;
    }
  });

  if (!terminal || !stopReason) throw new Error("模型连接中断，请重试");
  if (stopReason === "max_tokens" || stopReason === "MAX_TOKENS" || stopReason === "max_output_tokens") {
    throw new Error("模型达到输出上限，回答未完成");
  }
  const ok =
    provider === "openai-responses"
      ? stopReason === "completed"
      : provider === "anthropic"
        ? ["end_turn", "stop_sequence"].includes(stopReason)
        : stopReason === "STOP";
  if (!ok) {
    throw new Error("模型未正常完成回答，请检查模型服务或重试");
  }
  if (!result.trim()) throw new Error("模型没有返回正文，请检查模型服务后重试");
  return result;
}
