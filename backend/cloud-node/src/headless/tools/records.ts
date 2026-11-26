import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { ensureCollection, type LocalCollections, type LocalStore } from "../store.js";
import { HeadlessError, type LocalTool, type ToolArgs } from "../toolTypes.js";

type RecordKind = "chart" | "case";
type Relation = { cid: string; type?: string; note?: string };
export interface LocalRecordInput extends Record<string, unknown> {
  id: string;
  kind: RecordKind;
  title: string;
  time?: string;
  payload?: unknown;
  settings?: Record<string, unknown>;
  notes?: string;
  tags?: string[];
  archived?: boolean;
  starred?: boolean;
  pinned?: boolean | "top" | "bottom";
  relations?: Relation[];
  deletedAt?: number | null;
}
export interface LocalRecord extends LocalRecordInput {
  revision: number;
  createdAt: number;
  updatedAt: number;
}
type RecordRevision = { at: number; record: LocalRecord };
type RecordTarget = { id: string; revision: number; appliedRevision?: number };
type RelationTarget = RecordTarget & { links: { index: number; relation: Relation }[] };
type ProposalHeader = {
  id: string;
  title: string;
  reason?: string;
  createdAt: number;
  decidedAt?: number;
  revertedAt?: number;
  status: "pending" | "accepted" | "rejected" | "conflict" | "reverted";
};
export type LocalRecordProposal = ProposalHeader & (
  | { kind: "record-unlink"; targets: [RelationTarget, RelationTarget] }
  | { kind: "record-restore"; target: RecordTarget & { deletedAt: number } }
);
export type RecordProposalResult = { ok: true; proposal: LocalRecordProposal } |
  { ok: false; code: string; message: string; proposal?: LocalRecordProposal };

export const RECORDS_COLLECTION = "records";
export const RECORD_REVISIONS_COLLECTION = "recordRevisions";
const proposalsCollection = "proposals";
const copyUndoCollection = "recordCopyUndo";
export const LOCAL_RECORD_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;
const recordIdSchema = { type: "string", pattern: LOCAL_RECORD_ID_PATTERN.source, maxLength: 80 };
const oneDay = 24 * 60 * 60 * 1000;
const revisionLimit = 10;
const revisionInterval = 5 * 60_000;
const pendingProposalLimit = 50;

function own<T>(collection: Record<string, unknown> | undefined, id: string): T | undefined {
  return collection && Object.hasOwn(collection, id) ? collection[id] as T : undefined;
}

function recordId(value: unknown): string {
  if (typeof value !== "string" || !LOCAL_RECORD_ID_PATTERN.test(value))
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案编号无效");
  return value;
}

function hasTrashDate(record: LocalRecord): record is LocalRecord & { deletedAt: number } {
  return typeof record.deletedAt === "number";
}

function findRecord(draft: LocalCollections, id: string): LocalRecord {
  const record = own<LocalRecord>(draft[RECORDS_COLLECTION], id);
  if (!record) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "未找到所选档案");
  return record;
}

function recordContents(record: LocalRecordInput): LocalRecordInput {
  const { createdAt: _createdAt, updatedAt: _updatedAt, revision: _revision, ...contents } = record;
  return contents as LocalRecordInput;
}

function validateRecord(record: LocalRecordInput): void {
  if (!record || typeof record !== "object" || Array.isArray(record) ||
      (record.kind !== "chart" && record.kind !== "case") || typeof record.title !== "string" || !record.title.trim()) {
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案需要编号、类别和标题");
  }
  recordId(record.id);
  if (record.time !== undefined && typeof record.time !== "string")
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案的出生时间或起课时间无效");
  if (record.tags !== undefined && (!Array.isArray(record.tags) || record.tags.some(tag => typeof tag !== "string")))
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案的标签列表无效");
  if (record.deletedAt != null && (!Number.isSafeInteger(record.deletedAt) || record.deletedAt < 0))
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案的删除时间无效");
  if (record.relations !== undefined && (!Array.isArray(record.relations) ||
      record.relations.some(edge => !edge || typeof edge.cid !== "string" || !LOCAL_RECORD_ID_PATTERN.test(edge.cid))))
    throw new HeadlessError(400, "E_ARGS_INVALID", "档案的关联列表无效");
}

/** The host can import or update explicitly supplied records using the same revisions as tool mutations. */
export function writeLocalRecord(draft: LocalCollections, input: LocalRecordInput, now: number, immediateRevision = false): LocalRecord {
  validateRecord(input);
  const records = ensureCollection(draft, RECORDS_COLLECTION);
  const previous = own<LocalRecord>(records, input.id);
  const contents = structuredClone(recordContents(input));
  contents.title = input.title.trim();
  if (contents.deletedAt === null) delete contents.deletedAt;
  if (previous) {
    if (previous.kind !== input.kind) throw new HeadlessError(409, "E_RECORD_CONFLICT", "同编号的档案类别不一致");
    if (isDeepStrictEqual(recordContents(previous), contents)) return previous;
    const revisionRows = ensureCollection(draft, RECORD_REVISIONS_COLLECTION);
    const revisions = own<RecordRevision[]>(revisionRows, input.id) ?? [];
    if (!revisions.length || immediateRevision || now - revisions[0]!.at >= revisionInterval) {
      // A historical version remains addressable even for multiple updates in the same millisecond.
      const at = Math.max(now, (revisions[0]?.at ?? -1) + 1);
      revisionRows[input.id] = [{ at, record: previous }, ...revisions].slice(0, revisionLimit);
    }
  }
  const saved = { ...contents, createdAt: previous?.createdAt ?? now, updatedAt: now, revision: (previous?.revision ?? 0) + 1 };
  records[saved.id] = saved;
  return saved;
}

export function putLocalRecord(store: LocalStore, record: LocalRecordInput, now: number): Promise<LocalRecord> {
  return store.update(draft => writeLocalRecord(draft, record, now));
}

function linkedTarget(record: LocalRecord, otherId: string): RelationTarget {
  const links = (record.relations ?? []).flatMap((relation, index) => relation.cid === otherId ? [{ index, relation }] : []);
  return { id: record.id, revision: record.revision, links };
}

function relationChange(record: LocalRecord, target: RelationTarget, otherId: string, restore: boolean): Relation[] {
  const relations = (record.relations ?? []).filter(link => link.cid !== otherId);
  if (restore) for (const { index, relation } of target.links) relations.splice(index, 0, relation);
  return relations;
}

export function isLocalRecordProposal(value: unknown): value is LocalRecordProposal {
  const proposal = value as Partial<LocalRecordProposal> | undefined;
  return proposal?.kind === "record-unlink" || proposal?.kind === "record-restore";
}

function applyUnlink(draft: LocalCollections, proposal: Extract<LocalRecordProposal, { kind: "record-unlink" }>,
  now: number, restore: boolean): boolean {
  const [left, right] = proposal.targets;
  const records = draft[RECORDS_COLLECTION];
  const a = own<LocalRecord>(records, left.id), b = own<LocalRecord>(records, right.id);
  if (!a || !b || hasTrashDate(a) || hasTrashDate(b) ||
      a.revision !== (restore ? left.appliedRevision : left.revision) ||
      b.revision !== (restore ? right.appliedRevision : right.revision)) return false;
  const first = left.links.length ? writeLocalRecord(draft, { ...a, relations: relationChange(a, left, b.id, restore) }, now, true) : a;
  const second = right.links.length ? writeLocalRecord(draft, { ...b, relations: relationChange(b, right, a.id, restore) }, now, true) : b;
  if (!restore) {
    left.appliedRevision = first.revision;
    right.appliedRevision = second.revision;
  }
  return true;
}

function applyRecovery(draft: LocalCollections, proposal: Extract<LocalRecordProposal, { kind: "record-restore" }>,
  now: number, restore: boolean): boolean {
  const target = proposal.target, record = own<LocalRecord>(draft[RECORDS_COLLECTION], target.id);
  if (!record || record.revision !== (restore ? target.appliedRevision : target.revision) ||
      (restore ? hasTrashDate(record) : record.deletedAt !== target.deletedAt)) return false;
  const next = { ...record };
  if (restore) next.deletedAt = target.deletedAt;
  else delete next.deletedAt;
  const updated = writeLocalRecord(draft, next, now, true);
  if (!restore) target.appliedRevision = updated.revision;
  return true;
}

/** Call only from the human administration path. Tools can submit proposals. */
export function applyRecordProposal(store: LocalStore, id: string, action: "accept" | "reject" | "revert", now: number): Promise<RecordProposalResult> {
  if (action !== "accept" && action !== "reject" && action !== "revert")
    return Promise.resolve({ ok: false, code: "E_ARGS_INVALID", message: "提案操作无效" });
  return store.update(draft => {
    const proposal = own<LocalRecordProposal>(draft[proposalsCollection], id);
    if (!isLocalRecordProposal(proposal)) return { ok: false, code: "E_PROPOSAL_NOT_FOUND", message: "未找到所选档案提案" };
    const target = action === "accept" ? "accepted" : action === "reject" ? "rejected" : "reverted";
    if (proposal.status === target) return { ok: true, proposal };
    const reverting = action === "revert";
    if (proposal.status !== (reverting ? "accepted" : "pending"))
      return { ok: false, code: "E_PROPOSAL_STATUS", message: "当前提案状态无法执行该操作", proposal };
    if (action !== "reject") {
      const applied = proposal.kind === "record-unlink" ? applyUnlink(draft, proposal, now, reverting)
        : applyRecovery(draft, proposal, now, reverting);
      if (!applied) {
        if (reverting) return { ok: false, code: "E_UNDO_RECORD_CHANGED", message: "档案在采纳后已变更，撤销未执行", proposal };
        proposal.status = "conflict";
        proposal.decidedAt = now;
        return { ok: false, code: "E_PROPOSAL_CONFLICT", message: "档案在提案后已变更，采纳未执行", proposal };
      }
    }
    proposal.status = target;
    if (reverting) proposal.revertedAt = now;
    else proposal.decidedAt = now;
    return { ok: true, proposal };
  });
}

function queueProposal(draft: LocalCollections, proposal: LocalRecordProposal) {
  const proposals = ensureCollection(draft, proposalsCollection);
  if (Object.values(proposals).filter(row => (row as { status?: string } | null)?.status === "pending").length >= pendingProposalLimit)
    throw new HeadlessError(409, "E_PROPOSAL_LIMIT", "待确认提案已达 50 条");
  proposals[proposal.id] = proposal;
  return { proposalId: proposal.id, status: proposal.status };
}

const unchanged = () => ({ proposalId: null, status: "unchanged", changed: false });
const reasonSchema = { type: "string", maxLength: 500 };
const kindSchema = { type: "string", enum: ["chart", "case", "all"], default: "all" };
const argsSchema = (properties: ToolArgs, required: string[] = []) =>
  ({ type: "object", additionalProperties: false, properties, required });
const proposalOutput = { type: "object", required: ["proposalId", "status"],
  properties: { proposalId: { type: ["string", "null"] }, status: { type: "string" } } };

function proposalInfo(title: string, args: ToolArgs, now: Date): ProposalHeader {
  const reason = typeof args.reason === "string" ? args.reason.trim().slice(0, 500) : undefined;
  return { id: randomUUID(), title, status: "pending", createdAt: now.getTime(), ...(reason ? { reason } : {}) };
}

const proposeRecordUnlink: LocalTool = {
  name: "propose_record_unlink", title: "提议解除档案关联", level: "additive",
  description: "提交解除双向关联的提案，待用户在任务中心采纳后生效。",
  inputSchema: argsSchema({ recordId: recordIdSchema, otherRecordId: recordIdSchema, reason: reasonSchema }, ["recordId", "otherRecordId"]),
  outputSchema: proposalOutput,
  run(args, context) {
    const id = recordId(args.recordId), otherId = recordId(args.otherRecordId);
    if (id === otherId) throw new HeadlessError(400, "E_ARGS_INVALID", "请选择两张不同档案");
    return context.store.update(draft => {
      context.signal.throwIfAborted();
      const a = findRecord(draft, id), b = findRecord(draft, otherId);
      if (hasTrashDate(a) || hasTrashDate(b)) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "所选档案已在回收站");
      const left = linkedTarget(a, b.id), right = linkedTarget(b, a.id);
      if (!left.links.length && !right.links.length) return unchanged();
      return queueProposal(draft, { ...proposalInfo(`${a.title} ↔ ${b.title}`, args, context.now()),
        kind: "record-unlink", targets: [left, right] });
    });
  },
};

const proposeRecordRecovery: LocalTool = {
  name: "propose_record_recover", title: "提议恢复回收站档案", level: "additive",
  description: "提交恢复提案。可用 list_records 的 inTrash 参数读取档案编号。",
  inputSchema: argsSchema({ recordId: recordIdSchema, reason: reasonSchema }, ["recordId"]),
  outputSchema: proposalOutput,
  run(args, context) {
    const id = recordId(args.recordId);
    return context.store.update(draft => {
      context.signal.throwIfAborted();
      const record = findRecord(draft, id);
      if (!hasTrashDate(record)) return unchanged();
      return queueProposal(draft, { ...proposalInfo(record.title, args, context.now()), kind: "record-restore",
        target: { id, revision: record.revision, deletedAt: record.deletedAt } });
    });
  },
};

const listRecordRevisions: LocalTool = {
  name: "list_record_revisions", title: "列出档案历史版本", level: "read",
  description: "列出历史版本的标题、时间和变更字段。用版本的 at 将它恢复为新副本。",
  inputSchema: argsSchema({ recordId: recordIdSchema }, ["recordId"]),
  run(args, context) {
    const id = recordId(args.recordId);
    const state = context.store.snapshot(), current = findRecord(state, id);
    if (hasTrashDate(current)) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "请先恢复回收站中的档案");
    const revisions = own<RecordRevision[]>(state[RECORD_REVISIONS_COLLECTION], id) ?? [];
    const currentContents = recordContents(current);
    return { store: current.kind, revisions: revisions.map(({ at, record }) => {
      const prior = recordContents(record);
      const fields = [...new Set([...Object.keys(prior), ...Object.keys(currentContents)])].sort();
      return { at, atText: new Date(at).toISOString(), title: record.title, time: record.time ?? "",
        changedFromCurrent: fields.filter(key => !isDeepStrictEqual(prior[key], currentContents[key])).slice(0, 30) };
    }) };
  },
};

type CopyUndo = { cid: string; revision: number; store?: RecordKind };
type CopyUndoState = { revision: number; undone?: boolean };
const stripOnCopy = new Set(["id", "cid", "revision", "createdAt", "updatedAt", "deletedAt", "schemaVersion", "updateTime",
  "preserveUpdateTime", "archived", "starred", "pinned", "pinTier", "pinAt", "openCount", "lastOpenedAt", "orderKey",
  "favorite", "lastOpened", "cloudSource", "recoveredFromId", "celebrityId", "aiOrigin", "relations"]);

/** The host uses the exact undo descriptor returned by copy_record. */
export function undoRecordCopy(store: LocalStore, descriptor: CopyUndo, now: number): Promise<boolean> {
  return store.update(draft => {
    const undo = own<CopyUndoState>(draft[copyUndoCollection], descriptor.cid);
    if (!undo || undo.revision !== descriptor.revision) return false;
    if (undo.undone) return true;
    const copied = own<LocalRecord>(draft[RECORDS_COLLECTION], descriptor.cid);
    if (!copied || hasTrashDate(copied) || copied.revision !== descriptor.revision ||
        (descriptor.store && descriptor.store !== copied.kind)) return false;
    writeLocalRecord(draft, { ...copied, deletedAt: now }, now, true);
    undo.undone = true;
    return true;
  });
}

const copyRecord: LocalTool = {
  name: "copy_record", title: "另存档案副本", level: "additive", approval: true,
  description: "复制当前版本，或按 revisionAt 将历史版本另存为新档案。",
  inputSchema: argsSchema({ recordId: recordIdSchema, revisionAt: { type: "integer", minimum: 0 } }, ["recordId"]),
  run(args, context) {
    const id = recordId(args.recordId), revisionAt = args.revisionAt;
    const fromRevision = revisionAt !== undefined;
    if (fromRevision && (!Number.isSafeInteger(revisionAt) || (revisionAt as number) < 0))
      throw new HeadlessError(400, "E_ARGS_INVALID", "历史版本编号无效");
    return context.store.update(draft => {
      context.signal.throwIfAborted();
      const current = findRecord(draft, id);
      if (hasTrashDate(current)) throw new HeadlessError(409, "E_RECORD_IN_TRASH", "请先恢复回收站中的档案");
      const revisions = own<RecordRevision[]>(draft[RECORD_REVISIONS_COLLECTION], id);
      const source = fromRevision ? revisions?.find(row => row.at === revisionAt)?.record : current;
      if (!source) throw new HeadlessError(400, "E_ARGS_INVALID", "未找到对应的历史版本，请先列出版本");
      const payload = Object.fromEntries(Object.entries(source).filter(([key]) => !stripOnCopy.has(key)));
      const saved = writeLocalRecord(draft, { ...payload, id: "local-" + randomUUID(), kind: source.kind,
        title: `${source.title}${fromRevision ? "(历史版)" : "(副本)"}` }, context.now().getTime());
      ensureCollection(draft, copyUndoCollection)[saved.id] = { revision: saved.revision } satisfies CopyUndoState;
      return { cid: saved.id, store: saved.kind, title: saved.title, fromRevision,
        undo: { kind: "trash-record", payload: { cid: saved.id, store: saved.kind, revision: saved.revision } } };
    });
  },
};

/** Preserve the displayed minute and parse any offset separately for the near-time comparison. */
function civilTime(text: string | undefined): { minute: number; instant: number } | null {
  const match = /^([+-]?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,](\d+))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(text?.trim() ?? "");
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const hour = Number(match[4] ?? 0), minute = Number(match[5] ?? 0), second = Number(match[6] ?? 0);
  const ms = Number((match[7] ?? "").padEnd(3, "0").slice(0, 3));
  const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!maxDays || day < 1 || day > maxDays || hour > 24 || minute > 59 || second > 59 ||
      (hour === 24 && (minute || second || ms))) return null;
  const zone = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(match[8] ?? "");
  const zoneHours = Number(zone?.[2] ?? 0), zoneMinutes = Number(zone?.[3] ?? 0);
  if (zoneHours > 23 || zoneMinutes > 59) return null;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  const wall = date.setUTCHours(hour, minute, second, ms);
  if (!Number.isFinite(wall)) return null;
  const offset = (zone?.[1] === "-" ? -1 : 1) * (zoneHours * 60 + zoneMinutes) * 60_000;
  return { minute: Math.floor(wall / 60_000), instant: wall - offset };
}

function readRecords(store: LocalStore, kind: unknown, inTrash: boolean): LocalRecord[] {
  return store.list<LocalRecord>(RECORDS_COLLECTION)
    .filter(record => (kind !== "chart" && kind !== "case" || record.kind === kind) && hasTrashDate(record) === inTrash)
    .sort((a, b) => (inTrash ? b.deletedAt! - a.deletedAt! : b.updatedAt - a.updatedAt) || a.id.localeCompare(b.id));
}

const findDuplicateRecords: LocalTool = {
  name: "find_duplicate_records", title: "查找疑似重复档案", level: "read",
  description: "按档案类别查找重复项。同名同分钟为精确项，同名且时间相差 24 小时以内为近似项。",
  inputSchema: argsSchema({ kind: kindSchema }),
  run(args, context) {
    const groups: Array<{ store: RecordKind; records: Array<{ cid: string; title: string; time: string }> }> = [];
    const sameTitle = new Map<string, { record: LocalRecord; minute: number; instant: number }[]>();
    for (const record of readRecords(context.store, args.kind, false)) {
      const time = civilTime(record.time);
      if (record.archived || !time) continue;
      const key = `${record.kind}:${record.title}`;
      const entries = sameTitle.get(key) ?? [];
      entries.push({ record, ...time });
      sameTitle.set(key, entries);
    }
    for (const entries of sameTitle.values()) {
      const used = new Set<string>();
      for (const row of entries) {
        if (used.has(row.record.id)) continue;
        const group = entries.filter(item => !used.has(item.record.id) &&
          (row.minute === item.minute || Math.abs(row.instant - item.instant) <= oneDay));
        if (group.length < 2) continue;
        const records = group.map(({ record }) => {
          used.add(record.id);
          return { cid: record.id, title: record.title, time: record.time ?? "" };
        });
        groups.push({ store: row.record.kind, records });
      }
    }
    return { groups: groups.slice(0, 50), total: groups.length };
  },
};

const listRecords: LocalTool = {
  name: "list_records", title: "列出本机无头档案", level: "read",
  description: "搜索此服务中显式导入的档案摘要。inTrash 参数列出回收站。",
  inputSchema: argsSchema({
    kind: kindSchema, query: { type: "string", maxLength: 60 }, tag: { type: "string", maxLength: 20 },
    includeArchived: { type: "boolean", default: false }, inTrash: { type: "boolean", default: false },
    onlyStarred: { type: "boolean", default: false }, caseType: { type: "string", maxLength: 80 },
    relation: { type: "string", maxLength: 20 }, rodden: { type: "string", maxLength: 4 },
    fields: { type: "string", enum: ["full", "brief"], default: "full" },
    offset: { type: "integer", minimum: 0, default: 0 }, limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
  }),
  run(args, context) {
    const inTrash = args.inTrash === true;
    const query = typeof args.query === "string" ? args.query.trim().toLocaleLowerCase() : "";
    const rows = readRecords(context.store, args.kind, inTrash).filter(record => {
      if (query && !record.title.toLocaleLowerCase().includes(query)) return false;
      if (inTrash) return true;
      return (args.includeArchived === true || !record.archived) && (!args.onlyStarred || record.starred) &&
        (!args.tag || record.tags?.includes(String(args.tag))) && (!args.caseType || record.caseType === args.caseType) &&
        (!args.relation || (record.kind === "chart" && record.relation === args.relation)) &&
        (!args.rodden || (record.kind === "chart" && record.rodden === args.rodden));
    });
    const limit = typeof args.limit === "number" ? args.limit : 20;
    const offset = typeof args.offset === "number" ? args.offset : 0;
    const nextOffset = offset + limit < rows.length ? offset + limit : null;
    const items = rows.slice(offset, offset + limit).map(record => {
      const summary = { cid: record.id, kind: record.kind, title: record.title, time: record.time ?? null };
      return args.fields === "brief" ? summary : { ...summary, updateTimeIso: new Date(record.deletedAt ?? record.updatedAt).toISOString(),
        ...(inTrash ? { inTrash: true } : { archived: !!record.archived, starred: !!record.starred, tags: record.tags ?? [] }) };
    });
    return { items, total: rows.length, offset, limit, nextOffset, truncated: nextOffset !== null };
  },
};

export const recordTools: LocalTool[] = [listRecords, proposeRecordUnlink, proposeRecordRecovery, listRecordRevisions, copyRecord, findDuplicateRecords]
  .map(tool => ({ ...tool, private: true }));
