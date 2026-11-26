import type { HeadlessTechnique, LocalTool, ToolArgs } from "./toolTypes.js";
import { HeadlessError } from "./toolTypes.js";
import { SOURCE_SCHEMA } from "./sourceSchema.js";
import { isObject } from "./execution.js";

const text = (maxLength: number) => ({ type: "string", maxLength });
const count = (minimum: number, maximum: number) => ({ type: "integer", minimum, maximum });
const object = (properties: ToolArgs = {}, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const recordSource = (args: ToolArgs) => (isObject(args.source) && args.source.kind === "record") ||
  (args.technique === "election" && isObject(args.options) && Boolean(args.options.natalRecordId));

export function baseTools(techniques: readonly HeadlessTechnique[]): LocalTool[] {
  return [{
    name: "cast_technique", title: "按来源起盘", timeoutMs: 120_000, private: recordSource,
    description: "计算档案、临时出生资料或起课时间对应的技法，返回可选择段落的正文。",
    inputSchema: object({
      technique: { type: "string", enum: techniques.map(item => item.key) },
      source: SOURCE_SCHEMA, options: { type: "object", additionalProperties: true },
      sections: { type: "array", items: text(120), maxItems: 12 }, maxChars: count(500, 60_000),
    }, ["technique", "source"]),
    outputSchema: { type: "object", required: ["key", "content", "truncated", "totalChars"],
      properties: { key: text(95), content: { type: "string" }, truncated: { type: "boolean" }, totalChars: { type: "integer" } } },
    run: (args, context) => context.web("castTechnique", args),
  }, {
    name: "resolve_place", title: "解析地名",
    inputSchema: object({ query: text(80), dateStr: text(16), limit: count(1, 10) }, ["query"]),
    run: (args, context) => context.web("resolvePlace", args),
  }, {
    name: "get_current_context", title: "读取当前模式",
    inputSchema: object(),
    run: () => ({ mode: "headless", currentPage: null, currentRecord: null, native: true }),
  }, {
    name: "get_record_detail", title: "读取档案详情", private: true,
    inputSchema: object({ recordId: text(80) }, ["recordId"]),
    run: (args, context) => {
      const record = context.store.read<ToolArgs>("records", String(args.recordId));
      if (!record || record.deletedAt != null) throw new HeadlessError(422, "E_RECORD_NOT_FOUND", "未找到本机档案");
      return record;
    },
  }, {
    name: "list_proposals", title: "查看待人工确认的提案", private: true,
    inputSchema: object({ status: { type: "string", enum: ["pending", "accepted", "rejected", "conflict", "reverted"] }, limit: count(1, 50) }),
    run(args, context) {
      const matches = context.store.list<ToolArgs>("proposals").filter(row => !args.status || row.status === args.status);
      return { total: matches.length, items: matches.sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
        .slice(0, Number(args.limit) || 20).map(({ id, kind, title, status, createdAt }) => ({ id, kind, title, status, createdAt })) };
    },
  }, {
    name: "list_actions", title: "查看本机操作记录", private: true,
    inputSchema: object({ limit: count(1, 50) }),
    run(args, context) {
      const actions = context.store.list<ToolArgs>("actions").sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
      return { total: actions.length, items: actions.slice(0, Number(args.limit) || 20)
        .map(({ id, name, title, createdAt, undoneAt }) => ({ id, name, title, createdAt, undoneAt })) };
    },
  }, {
    name: "search_materials", title: "检索本机资料", private: true,
    inputSchema: object({ query: text(100), limit: count(1, 30) }),
    run(args, context) {
      const query = String(args.query ?? "").trim().toLowerCase();
      const rows = context.store.list<ToolArgs>("materials").filter(row => row.deletedAt == null &&
        (!query || String(row.searchText ?? row.name ?? "").toLowerCase().includes(query)));
      return { total: rows.length, items: rows.slice(0, Number(args.limit) || 15)
        .map(({ id, name, kind, tags, createdAt, extractedText }) => ({ id, name, kind, tags, createdAt,
          excerpt: typeof extractedText === "string" ? extractedText.slice(0, 600) : "" })) };
    },
  }];
}
