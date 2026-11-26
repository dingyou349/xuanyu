import { streamChatCompletion } from "../aiModelService";
import { createPiRun } from "./piAgentRuntime";

/** Run a single prepared model call through Pi while preserving the caller's exact wire messages. */
export const streamAiText: typeof streamChatCompletion = async (options) => {
  const user = options.messages.find(message => message.role === "user");
  const result = await createPiRun({
    messages: [user ?? { role: "user", content: "继续当前任务。" }],
    signal: options.signal ?? new AbortController().signal,
    generate: async ({ signal, onChunk }) => ({
      text: await streamChatCompletion({
        ...options, signal,
        onChunk: (text, reasoning) => {
          if (signal.aborted) return;
          onChunk(text, reasoning);
          options.onChunk(text, reasoning);
        },
      }),
      toolCalls: [],
    }),
  }).answer;
  if (result.status === "aborted") throw new DOMException("已停止问策", "AbortError");
  if (result.status === "failed") throw result.error;
  return result.text;
};
