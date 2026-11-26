import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { ensureCollection, type LocalCollections, type LocalStore } from "../store.js";
import { HeadlessError, type LocalTool, type ToolContext } from "../toolTypes.js";
import { invalidContentInput, listSchema, objectSchema, requireActiveContentCall, stringSchema, textField, textList } from "./contentFields.js";

const skillRequirements = ["chart", "timepoint", "two-charts", "any"] as const;
const proposalOutputSchema = objectSchema({
  proposalId: { type: ["string", "null"] }, status: { type: "string" }, changed: { type: "boolean" },
}, ["proposalId", "status"]);

type Skill = {
  version: 1;
  triggers: string[];
  requires: typeof skillRequirements[number];
  techniqueKeys: string[];
  promptTemplate: string;
  argsSpec: [];
  outputFormat: string;
  schoolNote: string;
  description: string;
};
type Changes =
  | { kind: "template-new"; changes: { name: string; instructionText: string } }
  | { kind: "skill-new"; changes: { name: string; skill: Skill } }
  | { kind: "persona-text"; changes: { text: string }; before: { text: string } };
type ProposalStatus = "pending" | "accepted" | "rejected" | "conflict" | "reverted";
type ProposalWrite = { collection: string; key: string; after: unknown };

export type ContentProposal = Changes & {
  id: string;
  title: string;
  reason: string;
  status: ProposalStatus;
  createdAt: number;
  updatedAt: number;
  origin: "mcp";
  client: string;
  applied?: ProposalWrite[];
};

function isContentProposal(value: unknown): value is ContentProposal {
  if (!value || typeof value !== "object") return false;
  const kind = (value as { kind?: unknown }).kind;
  return kind === "template-new" || kind === "skill-new" || kind === "persona-text";
}

function putProposal(draft: LocalCollections, ctx: ToolContext, title: string, reason: string, changes: Changes) {
  requireActiveContentCall(ctx.signal);
  const id = `proposal-${randomUUID()}`;
  const now = ctx.now().getTime();
  const proposal: ContentProposal = { id, title, reason, ...changes, status: "pending", createdAt: now, updatedAt: now, origin: "mcp", client: ctx.clientName.slice(0, 60) };
  ensureCollection(draft, "proposals")[id] = proposal;
  return { proposalId: id, status: proposal.status };
}

function persona(draft: LocalCollections): Record<string, unknown> | undefined {
  return draft.settings?.persona as Record<string, unknown> | undefined;
}

function sameTrigger(value: string): string {
  return value.trim().replace(/^\//, "").toLowerCase();
}

function conflictingSkill(draft: LocalCollections, triggers: string[]) {
  const bundles = Object.values(draft.bundles ?? {}) as { name?: string; skill?: { triggers?: string[] } }[];
  const triggerSet = new Set(triggers.map(sameTrigger));
  return bundles.find(bundle => bundle.skill?.triggers?.some(trigger => triggerSet.has(sameTrigger(trigger))));
}

const proposeTemplate: LocalTool = {
  name: "propose_template", title: "提议新建分析模版", level: "additive", approval: true,
  description: "提交名称及分析指令正文，等待用户采纳后建立模版。",
  inputSchema: objectSchema({ name: stringSchema(60, 1), instructionText: stringSchema(8000, 1), reason: stringSchema(500) }, ["name", "instructionText"]),
  outputSchema: proposalOutputSchema,
  async run(args, ctx) {
    const name = textField(args.name, "模版名称", 60, true);
    const instructionText = textField(args.instructionText, "分析指令", 8000, true);
    const reason = textField(args.reason, "提议理由", 500);
    return ctx.store.update(draft => putProposal(draft, ctx, name, reason, { kind: "template-new", changes: { name, instructionText } }));
  },
};

const proposeSkillPack: LocalTool = {
  name: "propose_skill_pack", title: "提议新建技能包", level: "additive", approval: true,
  description: "提交斜杠触发词和提示词模板，等待用户采纳后建立技能包。",
  inputSchema: objectSchema({
    name: stringSchema(60, 1), triggers: listSchema(4, 20, 1), promptTemplate: stringSchema(4000, 1),
    requires: { type: "string", enum: skillRequirements, default: "any" }, techniqueKeys: listSchema(12, 40),
    description: stringSchema(200), reason: stringSchema(500),
  }, ["name", "triggers", "promptTemplate"]),
  outputSchema: proposalOutputSchema,
  async run(args, ctx) {
    const name = textField(args.name, "技能名称", 60, true);
    const triggers = [...new Set(textList(args.triggers, "触发词", 4, 20).map(trigger => trigger.replace(/^\//, "").trim()))];
    if (!triggers.length || triggers.some(trigger => !/^[\p{L}\p{N}_-]+$/u.test(trigger))) return invalidContentInput("触发词");
    if (new Set(triggers.map(sameTrigger)).size !== triggers.length) return invalidContentInput("重复的触发词");
    const requires = (args.requires ?? "any") as Skill["requires"];
    if (!skillRequirements.includes(requires)) return invalidContentInput("技能适用范围");
    const techniqueKeys = textList(args.techniqueKeys, "技法", 12, 40);
    const promptTemplate = textField(args.promptTemplate, "提示词模板", 4000, true);
    const description = textField(args.description, "技能说明", 200);
    const reason = textField(args.reason, "提议理由", 500);
    const { conflicts } = await ctx.web<{ conflicts: string[] }>("validateHeadlessSkillTriggers", { triggers });
    if (conflicts.length) throw new HeadlessError(400, "E_ARGS_INVALID", `触发词与内置命令冲突：${conflicts.join("、")}`);
    const skill: Skill = { version: 1, triggers, requires, techniqueKeys, promptTemplate, argsSpec: [], outputFormat: "", schoolNote: "", description };
    return ctx.store.update(draft => {
      if (conflictingSkill(draft, triggers)) return invalidContentInput("触发词已被使用");
      return putProposal(draft, ctx, name, reason, { kind: "skill-new", changes: { name, skill } });
    });
  },
};

const proposePersonaText: LocalTool = {
  name: "propose_persona_text", title: "提议改写个人口径", level: "additive", approval: true,
  description: "提交整段新口径，等待用户采纳。保留当前启用状态。",
  inputSchema: objectSchema({ text: stringSchema(4000), reason: stringSchema(500) }, ["text"]),
  outputSchema: proposalOutputSchema,
  async run(args, ctx) {
    const text = args.text;
    if (typeof text !== "string" || text.length > 4000) return invalidContentInput("个人口径");
    const reason = textField(args.reason, "提议理由", 500);
    return ctx.store.update(draft => {
      const before = String(persona(draft)?.text ?? "");
      if (before === text) return { proposalId: null, status: "unchanged", changed: false };
      return putProposal(draft, ctx, "个人口径", reason, { kind: "persona-text", changes: { text }, before: { text: before } });
    });
  },
};

function proposalWrites(draft: LocalCollections, proposal: ContentProposal, now: number): ProposalWrite[] | undefined {
  const stamp = new Date(now).toISOString();
  const provenance = { createdBy: "ai-proposal", proposalId: proposal.id, createdAt: stamp, updatedAt: stamp };
  if (proposal.kind === "persona-text") {
    const before = persona(draft);
    if (String(before?.text ?? "") !== proposal.before.text) return undefined;
    return [{ collection: "settings", key: "persona", after: { enabled: false, ...before, text: proposal.changes.text } }];
  }
  if (proposal.kind === "skill-new") {
    if (conflictingSkill(draft, proposal.changes.skill.triggers)) return undefined;
    const id = `bundle-${randomUUID()}`;
    return [{ collection: "bundles", key: id, after: { ...provenance, ...proposal.changes, id, history: [], defaultTechniqueKeys: proposal.changes.skill.techniqueKeys } }];
  }
  const id = `template-${randomUUID()}`;
  const versionId = `template-version-${randomUUID()}`;
  const snapshot = { ...proposal.changes, format: "text", content: proposal.changes.instructionText, jsonSchema: "", exampleInput: "", exampleOutput: "" };
  return [
    { collection: "templates", key: id, after: { ...provenance, ...snapshot, id, activeVersionId: versionId } },
    { collection: "templateVersions", key: versionId, after: { ...provenance, id: versionId, templateId: id, versionNumber: 1, snapshot } },
  ];
}

function revertProposalWrites(draft: LocalCollections, proposal: ContentProposal) {
  if (proposal.kind === "persona-text") {
    const current = persona(draft);
    if (!current || current.text !== proposal.changes.text) return false;
    ensureCollection(draft, "settings").persona = { ...current, text: proposal.before.text };
    return true;
  }
  const writes = proposal.applied;
  if (!writes?.length || writes.some(({ collection, key, after }) => !isDeepStrictEqual(draft[collection]?.[key], after))) return false;
  if (proposal.kind === "template-new") {
    const template = writes.find(write => write.collection === "templates");
    const originalVersion = writes.find(write => write.collection === "templateVersions");
    if (!template || !originalVersion) return false;
    const hasOtherVersions = Object.entries(draft.templateVersions ?? {}).some(([id, row]) =>
      id !== originalVersion.key && (row as { templateId?: string } | null)?.templateId === template.key);
    if (hasOtherVersions) return false;
  }
  for (const { collection, key } of writes) delete ensureCollection(draft, collection)[key];
  return true;
}

/** Only the local operator calls this function. Accept and revert are single store transactions. */
export async function applyContentProposal(store: LocalStore, id: string, action: "accept" | "reject" | "revert", now: number) {
  const result = await store.update(draft => {
    const proposals = ensureCollection(draft, "proposals");
    const proposal = Object.hasOwn(proposals, id) ? proposals[id] : undefined;
    if (!isContentProposal(proposal)) throw new HeadlessError(404, "E_RECORD_NOT_FOUND", "内容提案不存在");
    const status = action === "accept" ? "accepted" : action === "reject" ? "rejected" : "reverted";
    if (proposal.status === status) return { proposalId: id, status };
    if (proposal.status !== (action === "revert" ? "accepted" : "pending")) {
      throw new HeadlessError(409, "E_PROPOSAL_CONFLICT", "提案当前状态不支持这项操作");
    }
    if (action === "accept") {
      const writes = proposalWrites(draft, proposal, now);
      if (!writes) {
        proposals[id] = { ...proposal, status: "conflict", updatedAt: now };
        return { proposalId: id, status: "conflict" as const };
      }
      for (const { collection, key, after } of writes) ensureCollection(draft, collection)[key] = after;
      proposals[id] = { ...proposal, applied: writes, status, updatedAt: now };
    } else {
      if (action === "revert" && !revertProposalWrites(draft, proposal)) {
        throw new HeadlessError(409, "E_UNDO_RECORD_CHANGED", "本机内容已有后续更改，无法撤销采纳");
      }
      proposals[id] = { ...proposal, status, updatedAt: now };
    }
    return { proposalId: id, status };
  });
  if (result.status === "conflict") throw new HeadlessError(409, "E_PROPOSAL_CONFLICT", "本机内容在提议后已更改");
  return result;
}

export const contentProposalTools = [proposeTemplate, proposeSkillPack, proposePersonaText];
