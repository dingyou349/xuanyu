import { apiErrors } from "../errors.js";

export const PI_CHAT_MODE = "pi-v1";

const MAX_TOOLS = 12;
const MAX_ARGUMENTS = 32_768;
const MAX_SCHEMA_BYTES = 16_384;
const MAX_SCHEMA_DEPTH = 16;
const MAX_REQUEST_BYTES = 512_000;
const TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;
const CALL_ID = /^[A-Za-z0-9_-]{1,128}$/;

interface ToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

interface ToolCall {
  type: "function";
  id: string;
  function: { name: string; arguments: string };
}

type PiMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: ToolCall[]; reasoning_content?: string }
  | { role: "tool"; content: string; tool_call_id: string };

interface ToolDelta {
  index: number;
  id?: string;
  type?: "function";
  function?: { name?: string; arguments?: string };
}

export function isChatRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnly(value: Record<string, unknown>, fields: readonly string[]): boolean {
  return Object.keys(value).every((field) => fields.includes(field));
}

function boundedJson(value: unknown, depth = 1): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (depth > MAX_SCHEMA_DEPTH) return false;
  if (Array.isArray(value)) return value.every((child: unknown) => boundedJson(child, depth + 1));
  return isChatRecord(value) && Object.values(value).every((child) => boundedJson(child, depth + 1));
}

function validArguments(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_ARGUMENTS) return false;
  try { return isChatRecord(JSON.parse(value)); } catch { return false; }
}

function toolDefinition(value: unknown): ToolDefinition {
  if (!isChatRecord(value) || !hasOnly(value, ["type", "function"]) || value.type !== "function" || !isChatRecord(value.function)) {
    throw apiErrors.invalidInput();
  }
  const { name, description, parameters } = value.function;
  if (!hasOnly(value.function, ["name", "description", "parameters"]) ||
      typeof name !== "string" || !TOOL_NAME.test(name) || typeof description !== "string" || description.length > 2048 ||
      !isChatRecord(parameters) || parameters.type !== "object" || !boundedJson(parameters) ||
      Buffer.byteLength(JSON.stringify(parameters)) > MAX_SCHEMA_BYTES) {
    throw apiErrors.invalidInput();
  }
  return { type: "function", function: { name, description, parameters } };
}

function toolCall(value: unknown): ToolCall {
  if (!isChatRecord(value) || !hasOnly(value, ["type", "id", "function"]) || value.type !== "function" ||
      typeof value.id !== "string" || !CALL_ID.test(value.id) || !isChatRecord(value.function)) {
    throw apiErrors.invalidInput();
  }
  const { name, arguments: args } = value.function;
  if (!hasOnly(value.function, ["name", "arguments"]) ||
      typeof name !== "string" || !TOOL_NAME.test(name) || !validArguments(args)) {
    throw apiErrors.invalidInput();
  }
  return { id: value.id, type: "function", function: { name, arguments: args } };
}

export function parsePiChatInput(body: Record<string, unknown> & { messages: unknown[] }) {
  if (!Array.isArray(body.tools) || body.tools.length > MAX_TOOLS) throw apiErrors.invalidInput();
  const tools = body.tools.map(toolDefinition);
  const toolNames = new Set(tools.map((tool) => tool.function.name));
  if (toolNames.size !== tools.length) throw apiErrors.invalidInput();

  const pending = new Set<string>();
  const callIds = new Set<string>();
  const lastUser = body.messages.findLastIndex((value) => isChatRecord(value) && value.role === "user");
  const messages = body.messages.map((value, index): PiMessage => {
    if (!isChatRecord(value) || typeof value.content !== "string") throw apiErrors.invalidInput();
    const { role, content } = value;
    if (role === "tool") {
      const id = value.tool_call_id;
      if (!hasOnly(value, ["role", "content", "tool_call_id"]) || typeof id !== "string" || !pending.delete(id)) {
        throw apiErrors.invalidInput();
      }
      return { role, content, tool_call_id: id };
    }
    if (pending.size) throw apiErrors.invalidInput();
    if (role === "assistant") {
      const reasoning = value.reasoning_content;
      if (!hasOnly(value, ["role", "content", "tool_calls", "reasoning_content"]) ||
          ("reasoning_content" in value && (typeof reasoning !== "string" || reasoning.length > 65_536))) {
        throw apiErrors.invalidInput();
      }
      const message = { role: "assistant" as const, content, ...(typeof reasoning === "string" && reasoning ? { reasoning_content: reasoning } : {}) };
      if (!("tool_calls" in value)) return message;
      if (!Array.isArray(value.tool_calls) || value.tool_calls.length > MAX_TOOLS) throw apiErrors.invalidInput();
      const calls = value.tool_calls.map(toolCall);
      for (const call of calls) {
        if (callIds.has(call.id) || (index > lastUser && toolNames.size && !toolNames.has(call.function.name))) {
          throw apiErrors.invalidInput();
        }
        callIds.add(call.id);
        pending.add(call.id);
      }
      return { ...message, tool_calls: calls };
    }
    if ((role === "user" || role === "system") && hasOnly(value, ["role", "content"])) return { role, content };
    throw apiErrors.invalidInput();
  });
  if (pending.size || Buffer.byteLength(JSON.stringify(body)) > MAX_REQUEST_BYTES) throw apiErrors.invalidInput();
  return { messages, tools, toolNames, callIds };
}

export function piMessagesForProvider(messages: PiMessage[], model: string, endpoint: string): PiMessage[] {
  const deepSeek = /(?:^|[/:])deepseek(?:[/:.-]|$)/i.test(model) ||
    (URL.canParse(endpoint) && new URL(endpoint).hostname === "api.deepseek.com");
  if (deepSeek) return messages;
  return messages.map(message => {
    if (message.role !== "assistant" || !("reasoning_content" in message)) return message;
    const { reasoning_content: _reasoning, ...rest } = message;
    return rest;
  });
}

export function createPiToolStream(toolNames: ReadonlySet<string>, historicalIds: ReadonlySet<string>) {
  const calls = new Map<number, { id?: string; name: string; args: string }>();
  const ids = new Set(historicalIds);
  const names = [...toolNames];
  let finished = false;

  return {
    deltas(value: unknown): ToolDelta[] {
      if (value == null) return [];
      if (!Array.isArray(value) || value.length > MAX_TOOLS || (finished && value.length)) throw apiErrors.aiUnavailable();
      const result: ToolDelta[] = [];
      for (const item of value as unknown[]) {
        if (!isChatRecord(item) || typeof item.index !== "number" || !Number.isInteger(item.index) ||
            item.index < 0 || item.index >= MAX_TOOLS || (item.type != null && item.type !== "function")) {
          throw apiErrors.aiUnavailable();
        }
        const call = calls.get(item.index) ?? { name: "", args: "" };
        const clean: ToolDelta = { index: item.index };
        if (item.id != null) {
          if (typeof item.id !== "string" || !CALL_ID.test(item.id) ||
              (call.id !== item.id && (call.id !== undefined || ids.has(item.id)))) throw apiErrors.aiUnavailable();
          call.id = item.id;
          ids.add(item.id);
          clean.id = item.id;
        }
        if (item.type === "function") clean.type = "function";
        if (item.function != null) {
          if (!isChatRecord(item.function)) throw apiErrors.aiUnavailable();
          const { name, arguments: args } = item.function;
          if (name != null && typeof name !== "string") throw apiErrors.aiUnavailable();
          if (typeof name === "string" && name.length) {
            const next = call.name + name;
            if (!names.some((allowed) => allowed.startsWith(next))) throw apiErrors.aiUnavailable();
            call.name = next;
            clean.function = { name };
          }
          if (args != null) {
            if (typeof args !== "string" || call.args.length + args.length > MAX_ARGUMENTS) throw apiErrors.aiUnavailable();
            call.args += args;
            clean.function = { ...clean.function, arguments: args };
          }
        }
        if (clean.id !== undefined || clean.type !== undefined || clean.function !== undefined) {
          calls.set(item.index, call);
          result.push(clean);
        }
      }
      return result;
    },
    finish(reason: string): void {
      if (reason === "function_call" || (reason === "tool_calls") !== (calls.size > 0)) throw apiErrors.aiUnavailable();
      for (const call of calls.values()) {
        if (!call.id || !toolNames.has(call.name) || !validArguments(call.args)) throw apiErrors.aiUnavailable();
      }
      finished = true;
    },
    complete(): void {
      if (calls.size && !finished) throw apiErrors.aiUnavailable();
    },
  };
}
