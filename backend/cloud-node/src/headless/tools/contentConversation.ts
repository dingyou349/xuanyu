import { randomUUID } from "node:crypto";
import { HeadlessError, type LocalTool, type ToolArgs } from "../toolTypes.js";
import { ensureCollection, type LocalCollections, type LocalStore } from "../store.js";
import { invalidContentInput, objectSchema, requirePrivateContent, stringSchema, textField, textList } from "./contentFields.js";

type ConversationSource = { id: string; title?: string; sourceType?: string };
export type ContentConversation = {
  id: string;
  title?: string;
  createdAt?: string;
  updatedAt?: string;
  lastMessageAt?: string;
  archived?: boolean;
  favorite?: boolean;
  model?: string;
  techniqueKeys?: string[];
  sourceRef?: ConversationSource;
  partnerRef?: ConversationSource;
};
export type ContentMessage = {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string | number;
  updatedAt?: string;
  streamStatus?: string;
};

const conversationKeys = ["id", "title", "messages", "createdAt", "updatedAt", "archived", "favorite", "model", "techniqueKeys", "sourceRef", "partnerRef"];
const messageKeys = ["id", "role", "content", "createdAt"];

function importObject(value: unknown, keys: string[], name: string): ToolArgs {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) return invalidContentInput(name);
  return value as ToolArgs;
}

function importId(value: unknown, name: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(value)) return invalidContentInput(name);
  return value;
}

function importTimestamp(value: unknown, fallback: string, name: string): string {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || value.length > 50 || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) {
    return invalidContentInput(name);
  }
  return new Date(value).toISOString();
}

function importSource(value: unknown, name: string): ConversationSource | undefined {
  if (value === undefined || value === null) return undefined;
  const source = importObject(value, ["id", "title", "sourceType"], name);
  return { id: importId(source.id, name), title: textField(source.title, name, 120), sourceType: textField(source.sourceType, name, 20) };
}

/** Import is an operator action. Existing items are never replaced. */
export async function importContentConversation(store: LocalStore, input: unknown, now: number) {
  const args = importObject(input, conversationKeys, "对话导入参数");
  const id = importId(args.id, "对话编号");
  const title = textField(args.title, "对话标题", 160, true);
  if (!Array.isArray(args.messages) || args.messages.length > 1_000) return invalidContentInput("对话消息列表");
  if ([args.archived, args.favorite].some(value => value !== undefined && typeof value !== "boolean")) return invalidContentInput("对话状态");
  const stamp = new Date(now).toISOString();
  const createdAt = importTimestamp(args.createdAt, stamp, "对话创建时间");
  const conversation: ContentConversation = {
    id, title, createdAt, updatedAt: importTimestamp(args.updatedAt, createdAt, "对话更新时间"),
    archived: args.archived === true, favorite: args.favorite === true, model: textField(args.model, "模型名", 160),
    techniqueKeys: textList(args.techniqueKeys, "技法", 12, 40),
    sourceRef: importSource(args.sourceRef, "关联档案"), partnerRef: importSource(args.partnerRef, "合盘对方"),
  };
  const messages: ContentMessage[] = [];
  const ids = new Set<string>();
  let contentBytes = 0;
  for (const row of args.messages) {
    const message = importObject(row, messageKeys, "对话消息");
    const messageId = message.id === undefined ? `message-${randomUUID()}` : importId(message.id, "消息编号");
    const { role, content } = message;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim() || content.length > 100_000 || ids.has(messageId)) {
      return invalidContentInput("对话消息");
    }
    ids.add(messageId);
    contentBytes += Buffer.byteLength(content);
    if (contentBytes > 900_000) return invalidContentInput("对话正文超过 900 KB");
    const messageTime = importTimestamp(message.createdAt, createdAt, "消息时间");
    messages.push({ id: messageId, conversationId: id, role, content, createdAt: messageTime, updatedAt: messageTime, streamStatus: "done" });
  }
  return store.update(draft => {
    const conversations = ensureCollection(draft, "conversations");
    const stored = ensureCollection(draft, "messages");
    if (Object.hasOwn(conversations, id) || messages.some(message => Object.hasOwn(stored, message.id))) {
      throw new HeadlessError(409, "E_CONVERSATION_CONFLICT", "对话或消息编号已存在");
    }
    conversations[id] = conversation;
    for (const message of messages) stored[message.id] = message;
    return { conversationId: id, title, messageCount: messages.length };
  });
}

function timestamp(value: ContentMessage["createdAt"]): number {
  return typeof value === "number" ? value : Date.parse(value ?? "") || 0;
}

export function readContentConversation(state: LocalCollections, id: string) {
  const conversations = state.conversations ?? {};
  const conversation = Object.hasOwn(conversations, id) ? conversations[id] as ContentConversation : undefined;
  if (!conversation) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "这段对话不存在");
  const messages = (Object.values(state.messages ?? {}) as ContentMessage[])
    .filter(row => row?.conversationId === id && (row.role === "user" || row.role === "assistant") && typeof row.content === "string")
    .sort((before, after) => timestamp(before.createdAt) - timestamp(after.createdAt));
  return { conversation, messages };
}

export const listConversations: LocalTool = {
  name: "list_conversations", title: "列出本机对话", level: "read", private: true,
  description: "按标题查找本机对话，返回编号及元数据。编号可用于导出或续问。",
  inputSchema: objectSchema({
    query: stringSchema(60), includeArchived: { type: "boolean", default: false },
    limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, offset: { type: "integer", minimum: 0, default: 0 },
  }),
  outputSchema: objectSchema({
    items: { type: "array", items: { type: "object" } }, total: { type: "integer" }, nextOffset: { type: ["integer", "null"] },
  }, ["items", "total", "nextOffset"]),
  async run(args, ctx) {
    requirePrivateContent(ctx.privateRead);
    const limit = args.limit ?? 20;
    const offset = args.offset ?? 0;
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
        typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) return invalidContentInput("对话分页");
    const query = textField(args.query, "查询", 60);
    const state = ctx.store.snapshot();
    let conversations = (Object.values(state.conversations ?? {}) as ContentConversation[])
      .filter(row => row?.id && (args.includeArchived === true || !row.archived));
    if (query && conversations.length) {
      const texts = conversations.map(row => [row.title, row.sourceRef?.title, row.partnerRef?.title].filter(Boolean).join(" "));
      const matches = await ctx.web<boolean[]>("scriptMatch", { texts, query });
      conversations = conversations.filter((_, index) => matches[index]);
    }
    const lastMessages = new Map<string, ContentMessage["createdAt"]>();
    for (const row of Object.values(state.messages ?? {}) as ContentMessage[]) {
      if (!row || (row.role !== "user" && row.role !== "assistant")) continue;
      if (timestamp(row.createdAt) > timestamp(lastMessages.get(row.conversationId))) lastMessages.set(row.conversationId, row.createdAt);
    }
    const listings = conversations.map(row => ({
      conversationId: row.id, title: row.title ?? "", archived: row.archived === true, favorite: row.favorite === true,
      source: row.sourceRef ? { recordId: row.sourceRef.id, kind: row.sourceRef.sourceType, title: row.sourceRef.title } : null,
      partner: row.partnerRef ? { recordId: row.partnerRef.id, title: row.partnerRef.title } : null,
      techniques: (row.techniqueKeys ?? []).slice(0, 12), model: row.model ?? "",
      lastMessageAt: lastMessages.get(row.id) ?? row.lastMessageAt ?? row.updatedAt ?? null,
    })).sort((a, b) => timestamp(b.lastMessageAt ?? undefined) - timestamp(a.lastMessageAt ?? undefined));
    return { items: listings.slice(offset, offset + limit), total: listings.length, nextOffset: offset + limit < listings.length ? offset + limit : null };
  },
};
