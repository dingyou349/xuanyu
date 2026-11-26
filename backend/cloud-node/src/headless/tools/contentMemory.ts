import { createHash, randomUUID } from "node:crypto";
import { RECORD_ID_PATTERN } from "../sourceSchema.js";
import { ensureCollection, type LocalStore } from "../store.js";
import { HeadlessError, type LocalTool } from "../toolTypes.js";
import { invalidContentInput, listSchema, objectSchema, requireActiveContentCall, requirePrivateContent, stringSchema, textField, textList } from "./contentFields.js";

const memoryTypes = ["user", "chart", "case", "global"] as const;
const memoryStatuses = ["candidate", "confirmed"] as const;
const noMemoryChange = { status: "unchanged", id: null, changed: false };
const memoryLimit = 50;
const noteUndoCollection = "materialNoteUndo";
type MaterialNoteUndo = { id: string; revision: number };
type MaterialNoteUndoState = { revision: number; fingerprint: string; undoneAt?: number };

function fingerprint(note: object): string {
  return createHash("sha256").update(JSON.stringify(note)).digest("hex");
}

/** The operator can discard only the exact revision originally written by the tool. */
export function undoMaterialNote(store: LocalStore, { id, revision }: MaterialNoteUndo, now: number): Promise<boolean> {
  return store.update(draft => {
    const undo = Object.hasOwn(draft[noteUndoCollection] ?? {}, id)
      ? draft[noteUndoCollection]?.[id] as MaterialNoteUndoState : undefined;
    if (!undo || undo.revision !== revision) return false;
    if (undo.undoneAt !== undefined) return true;
    const notes = ensureCollection(draft, "materials");
    const note = Object.hasOwn(notes, id) ? notes[id] as { revision: number; deletedAt?: number } : undefined;
    if (!note || note.deletedAt !== undefined || note.revision !== revision || fingerprint(note) !== undo.fingerprint) return false;
    notes[id] = { ...note, deletedAt: now, revision: revision + 1, updatedAt: new Date(now).toISOString() };
    undo.undoneAt = now;
    return true;
  });
}

export type ContentMemory = {
  id: string;
  text: string;
  status: typeof memoryStatuses[number];
  enabled: boolean;
  subject: { type: typeof memoryTypes[number]; cid: string; title: string };
  source: string;
  createdAt: string;
  updatedAt: string;
};

const addMaterialNote: LocalTool = {
  name: "add_material_note", title: "新建资料笔记", level: "additive", approval: true,
  description: "保存一条带有 AI 来源标记的本机资料库笔记，可附标签和流派。",
  inputSchema: objectSchema({
    title: stringSchema(120, 1), text: stringSchema(100_000, 1), tags: listSchema(10, 20), schools: listSchema(10, 30),
  }, ["title", "text"]),
  outputSchema: objectSchema({
    id: { type: "string" }, name: { type: "string" }, chars: { type: "integer" }, undo: { type: "object" },
  }, ["id", "name", "chars"]),
  async run(args, ctx) {
    const name = textField(args.title, "标题", 120, true);
    const text = textField(args.text, "正文", 100_000, true);
    const tags = textList(args.tags, "标签", 10, 20);
    const schools = textList(args.schools, "流派", 10, 30);
    const id = `material-${randomUUID()}`;
    const now = ctx.now().toISOString();
    const record = {
      id, revision: 1, name, fileName: name, kind: "note", folderId: null, tags, schools, extractedText: text,
      searchText: [name, ...tags, ...schools, text].join(" ").toLowerCase(), createdBy: "ai-assistant",
      aiOrigin: { origin: "mcp", client: ctx.clientName.slice(0, 60), tool: "add_material_note", at: now },
      createdAt: now, updatedAt: now,
    };
    await ctx.store.update(draft => {
      requireActiveContentCall(ctx.signal);
      ensureCollection(draft, "materials")[id] = record;
      ensureCollection(draft, noteUndoCollection)[id] = { revision: record.revision, fingerprint: fingerprint(record) } satisfies MaterialNoteUndoState;
    });
    return { id, name, chars: text.length, undo: { kind: "discard-material-note", payload: { id, revision: record.revision } } };
  },
};

const proposeMemory: LocalTool = {
  name: "propose_memory", title: "提议一条记忆", level: "additive", approval: true,
  description: "把记忆加入本机候选队列，等待用户确认。同一主体的相同文字只保留一条。",
  inputSchema: objectSchema({
    text: stringSchema(200, 1), subjectType: { type: "string", enum: memoryTypes, default: "global" },
    subjectRecordId: { type: "string", pattern: RECORD_ID_PATTERN, maxLength: 128 },
  }, ["text"]),
  outputSchema: objectSchema({ status: { type: "string" }, id: { type: ["string", "null"] }, changed: { type: "boolean" } }, ["status", "id"]),
  async run(args, ctx) {
    const text = textField(args.text, "记忆正文", 200, true).replace(/\s+/gu, " ");
    const type = (args.subjectType ?? "global") as ContentMemory["subject"]["type"];
    if (!memoryTypes.includes(type)) return invalidContentInput("记忆主体");
    const cid = type === "chart" || type === "case" ? textField(args.subjectRecordId, "主体档案编号", 128, true) : "";
    if (cid && !new RegExp(RECORD_ID_PATTERN).test(cid)) return invalidContentInput("主体档案编号");
    const id = `aimem:${randomUUID()}`;
    const now = ctx.now().toISOString();
    const record: ContentMemory = {
      id, text, status: "candidate", enabled: true, subject: { type, cid, title: "" }, source: "ai-tool:mcp", createdAt: now, updatedAt: now,
    };
    return ctx.store.update(draft => {
      requireActiveContentCall(ctx.signal);
      const memories = ensureCollection(draft, "memories");
      const records = Object.values(memories) as ContentMemory[];
      if (records.some(row => row.text === text && row.subject.type === type && row.subject.cid === cid)) return noMemoryChange;
      if (records.filter(row => row.status === "candidate").length >= memoryLimit) {
        throw new HeadlessError(409, "E_STORE_QUOTA", "待确认记忆已满，请先处理已有候选");
      }
      memories[id] = record;
      return { status: record.status, id };
    });
  },
};

const listMemories: LocalTool = {
  name: "list_memories", title: "读取记忆", level: "read", private: true,
  description: "读取本机已确认记忆和待确认候选。",
  inputSchema: objectSchema({
    status: { type: "string", enum: memoryStatuses }, limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
  }),
  outputSchema: objectSchema({
    items: { type: "array", items: { type: "object" } }, confirmed: { type: "integer" }, candidates: { type: "integer" },
  }, ["items", "confirmed", "candidates"]),
  async run(args, ctx) {
    requirePrivateContent(ctx.privateRead);
    const status = args.status as ContentMemory["status"] | undefined;
    const limit = args.limit ?? 50;
    if (status !== undefined && !memoryStatuses.includes(status)) return invalidContentInput("记忆状态");
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 100) return invalidContentInput("条数");
    const records = ctx.store.list<ContentMemory>("memories");
    const items = records.filter(row => !status || row.status === status)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit)
      .map(({ id, text, status: rowStatus, enabled, subject, source, updatedAt }) => ({ id, text, status: rowStatus, enabled, subject, source, updatedAt }));
    return { items, confirmed: records.filter(row => row.status === "confirmed").length, candidates: records.filter(row => row.status === "candidate").length };
  },
};

/** Candidate decisions belong to the local operator, not the MCP registry. */
export function applyContentMemory(store: LocalStore, id: string, action: "confirm" | "reject", now: number) {
  return store.update(draft => {
    const memories = ensureCollection(draft, "memories");
    const record = Object.hasOwn(memories, id) ? memories[id] as ContentMemory : undefined;
    if (!record) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "待确认记忆不存在");
    if (record.status !== "candidate") throw new HeadlessError(409, "E_PROPOSAL_CONFLICT", "这条记忆已确认");
    if (action === "reject") {
      delete memories[id];
      return { id, status: "rejected" as const };
    }
    const updated: ContentMemory = { ...record, status: "confirmed", updatedAt: new Date(now).toISOString() };
    memories[id] = updated;
    return { id, status: updated.status };
  });
}

export const contentMemoryTools = [addMaterialNote, proposeMemory, listMemories];
