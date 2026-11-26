import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AI_MAX_CONTENT_LENGTH, resolveAiConfig } from "../../ai/config.js";
import { createAiTextCompletion, type ChatMessage } from "../../services/aiProvider.js";
import { ensureCollection } from "../store.js";
import { HeadlessError, type LocalTool } from "../toolTypes.js";
import { readContentConversation, type ContentMessage } from "./contentConversation.js";
import { invalidContentInput, objectSchema, requireActiveContentCall, requirePrivateContent, stringSchema, textField } from "./contentFields.js";

export type HeadlessModel = { selection: string; profileName: string; providerType: string; model: string; current: boolean };

export type ContentModelChannel = {
  listModels(): readonly HeadlessModel[];
  complete(input: { selection: string; messages: readonly ChatMessage[]; signal?: AbortSignal }):
    Promise<{ content: string; usage?: Record<string, number> | null }>;
};

export function localContentModelFromEnv(env: NodeJS.ProcessEnv = process.env, fetcher?: typeof fetch): ContentModelChannel | undefined {
  if (env.HOROSA_HEADLESS_MODEL_ALLOW_CONVERSATIONS !== "1" && env.HOROSA_HEADLESS_MODEL_ALLOW_SCHEDULER !== "1") return undefined;
  const config = resolveAiConfig({
    NODE_ENV: env.NODE_ENV,
    HOROSA_AI_BASE_URL: env.HOROSA_HEADLESS_MODEL_BASE_URL,
    HOROSA_AI_API_KEY: env.HOROSA_HEADLESS_MODEL_API_KEY,
    HOROSA_AI_MODEL: env.HOROSA_HEADLESS_MODEL_MODEL,
    HOROSA_AI_PROVIDER_LABEL: env.HOROSA_HEADLESS_MODEL_LABEL,
    HOROSA_AI_TIMEOUT_MS: env.HOROSA_HEADLESS_MODEL_TIMEOUT_MS,
    HOROSA_AI_TOKEN_LIMIT_FIELD: env.HOROSA_HEADLESS_MODEL_TOKEN_LIMIT_FIELD,
    HOROSA_AI_ALLOW_LOOPBACK_HTTP: env.HOROSA_HEADLESS_MODEL_ALLOW_LOOPBACK_HTTP,
  });
  if (!config || `local::${config.model}`.length > 160) return undefined;
  const model: HeadlessModel = Object.freeze({
    selection: `local::${config.model}`, profileName: config.label, providerType: "openai-compatible", model: config.model, current: true,
  });
  const complete = createAiTextCompletion({ fetch: fetcher });
  return {
    listModels: () => [model],
    complete({ selection, messages, signal }) {
      if (selection !== model.selection) return invalidContentInput("模型选择");
      return complete(config, messages, signal);
    },
  };
}

function latestHistory(messages: readonly ContentMessage[], question: string): ChatMessage[] {
  const history: ChatMessage[] = [];
  let remainingChars = 32_000 - question.length;
  for (const message of messages.slice(-24).reverse()) {
    if (message.content.length > remainingChars) break;
    history.push({ role: message.role, content: message.content });
    remainingChars -= message.content.length;
  }
  return [...history.reverse(), { role: "user", content: question }];
}

export function createContentModelTools(channel: ContentModelChannel | undefined): LocalTool[] {
  return [{
    name: "list_models", title: "列出模型", level: "read",
    description: "列出本机无头服务已获授权的模型，可以把 selection 传给续问工具。",
    inputSchema: objectSchema({}),
    outputSchema: objectSchema({ items: { type: "array", items: { type: "object" } } }, ["items"]),
    run() {
      return { items: (channel?.listModels() ?? []).map(({ selection, profileName, providerType, model, current }) =>
        ({ selection, profileName, providerType, model, current })) };
    },
  }, {
    name: "chat_in_conversation", title: "在已有对话中续问", level: "additive", approval: true, private: true, timeoutMs: 180_000,
    description: "用已授权的模型续问已有的本机对话，保存本轮问题和回答并标记外部 AI 来源。最多发送最近 24 条对话消息，共 32000 字符。",
    enabled: () => channel !== undefined,
    inputSchema: objectSchema({ conversationId: stringSchema(80, 1), question: stringSchema(2000, 1), model: stringSchema(160) }, ["conversationId", "question"]),
    outputSchema: objectSchema({
      content: { type: "string" }, conversationId: { type: "string" }, model: { type: "string" }, providerType: { type: "string" },
      messageIds: { type: "array", items: { type: "string" } }, usage: { type: ["object", "null"] },
    }, ["content", "conversationId", "model", "providerType", "messageIds", "usage"]),
    async run(args, ctx) {
      requirePrivateContent(ctx.privateRead);
      if (!channel) throw new HeadlessError(409, "E_HEADLESS_UNAVAILABLE", "本机续问需要已授权的模型配置");
      const conversationId = textField(args.conversationId, "对话编号", 80, true);
      const question = textField(args.question, "问题", 2000, true);
      const selection = textField(args.model, "模型选择", 160);
      const models = channel.listModels();
      const aliases = models.filter(item => item.model === selection);
      const selected = selection
        ? models.find(item => item.selection === selection) ?? (aliases.length === 1 ? aliases[0] : undefined)
        : models.find(item => item.current) ?? models[0];
      if (!selected) return invalidContentInput("模型选择");
      const original = readContentConversation(ctx.store.snapshot(), conversationId);
      const messages = latestHistory(original.messages, question);
      requireActiveContentCall(ctx.signal);
      let answer: Awaited<ReturnType<ContentModelChannel["complete"]>>;
      try {
        answer = await channel.complete({ selection: selected.selection, messages, signal: ctx.signal });
        if (typeof answer.content !== "string" || answer.content.length > AI_MAX_CONTENT_LENGTH || !answer.content.trim()) {
          throw Error("Invalid model response");
        }
      } catch {
        requireActiveContentCall(ctx.signal);
        throw new HeadlessError(502, "E_STREAM_ERROR", "模型未能完成续问");
      }
      const messageIds = await ctx.store.update(draft => {
        requireActiveContentCall(ctx.signal);
        const current = readContentConversation(draft, conversationId);
        if (!isDeepStrictEqual(current, original)) throw new HeadlessError(409, "E_CONVERSATION_CHANGED", "对话在续问期间已更新，请重新提交");
        const messages = ensureCollection(draft, "messages");
        const stamp = ctx.now().toISOString();
        const provenance = {
          conversationId, createdAt: stamp, updatedAt: stamp, streamStatus: "done", origin: "mcp",
          client: ctx.clientName.slice(0, 60), createdBy: "ai-assistant",
        };
        const userId = `message-${randomUUID()}`;
        const answerId = `message-${randomUUID()}`;
        messages[userId] = { ...provenance, id: userId, role: "user", content: question };
        messages[answerId] = { ...provenance, id: answerId, role: "assistant", content: answer.content };
        return [userId, answerId];
      });
      return { content: answer.content, conversationId, model: selected.model, providerType: selected.providerType, usage: answer.usage ?? null, messageIds };
    },
  }];
}
