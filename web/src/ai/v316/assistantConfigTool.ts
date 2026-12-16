import { API_PRESETS } from "../../aiModelService";
import { loadActiveTemplateId, loadBundles, loadTemplates } from "../aiWorkspaceStore";
import { MODEL_ROUTE_SLOTS, readModelRouting } from "../modelRouting";
import { loadPersonalStyle } from "../personalStyle";
import { loadPersonalStyleLayers } from "../personalStyleLayers";
import {
  assertAllowedObject,
  clipText,
  isOneOf,
  pageOf,
  queryMatches,
} from "../readOnlyToolHelpers";
import { loadSkillPacks } from "../skillPacks";
import { readDeniedTools } from "../taskSchedule";
import { CHAT_MOUNT_TECHNIQUES_MAX, reqIntOpt, type V316ToolRuntimeOptions } from "./types";

export const ASSISTANT_CONFIG_KINDS = [
  "templates",
  "skills",
  "combos",
  "persona",
  "modelRoutes",
  "automationRules",
] as const;

const MODEL_ROUTE_LABELS: Record<(typeof MODEL_ROUTE_SLOTS)[number], string> = {
  final: "主回答",
  judge: "判读/裁决",
  review: "复核",
  utility: "轻量任务",
  planner: "规划",
  subagent: "子任务",
};

const bundleBase = (bundle: ReturnType<typeof loadBundles>[number]) => ({
  id: bundle.id,
  name: bundle.name,
  materialIds: bundle.materialIds.slice(0, 50),
  templateId: bundle.templateId,
  techniques: bundle.techniqueKeys.slice(0, CHAT_MOUNT_TECHNIQUES_MAX),
});

const skillPackBase = (pack: ReturnType<typeof loadSkillPacks>["packs"][number]) => ({
  id: pack.id,
  name: pack.name,
  triggers: pack.skill.triggers,
  requires: pack.skill.requires,
  techniqueKeys: pack.skill.techniqueKeys,
  argsSpec: pack.skill.argsSpec,
  description: pack.skill.description,
});

export function readAssistantCombo(id: string): {
  id: string;
  name: string;
  materialIds: string[];
  templateId: string | null;
  techniques: string[];
  systemPrompt: string;
} | null {
  const bundle = loadBundles().find((item) => item.id === id);
  return bundle ? { ...bundleBase(bundle), systemPrompt: bundle.systemPrompt.slice(0, 8000) } : null;
}

export async function executeListAssistantConfig(
  raw: unknown,
  options: Pick<V316ToolRuntimeOptions, "owner" | "listScheduledTasks"> = {},
): Promise<Record<string, unknown>> {
  const args = assertAllowedObject(raw, "list_assistant_config", [
    "kind",
    "id",
    "query",
    "limit",
    "offset",
    "maxChars",
  ]);
  const kind = args.kind;
  if (!isOneOf(kind, ASSISTANT_CONFIG_KINDS)) {
    throw new Error(`kind 只能是 ${ASSISTANT_CONFIG_KINDS.join(" / ")}`);
  }
  const id =
    args.id === undefined
      ? ""
      : typeof args.id === "string" && args.id.length <= 80
        ? args.id.trim()
        : (() => {
            throw new Error("id 参数无效。");
          })();
  const query =
    args.query === undefined
      ? ""
      : typeof args.query === "string" && args.query.length <= 60
        ? args.query.trim()
        : (() => {
            throw new Error("query 参数无效。");
          })();
  const limit = reqIntOpt(args.limit, 30, 1, 100, "limit 须为 1–100 整数。");
  const offset = reqIntOpt(args.offset, 0, 0, 100_000, "offset 须为 0–100000 整数。");
  const maxChars = reqIntOpt(args.maxChars, 4000, 500, 60_000, "maxChars 须为 500–60000 整数。");

  if (kind === "templates") {
    const all = loadTemplates().sort((a, b) => b.updatedAt - a.updatedAt);
    const activeTemplateId = loadActiveTemplateId();
    if (id) {
      const tpl = all.find((item) => item.id === id);
      if (!tpl) throw new Error(`没有这个模版：${id}`);
      return {
        kind,
        activeTemplateId,
        item: {
          id: tpl.id,
          name: tpl.name,
          text: clipText(tpl.content, maxChars),
          chars: tpl.content.length,
          updatedAt: new Date(tpl.updatedAt).toISOString(),
        },
      };
    }
    const pg = pageOf(
      all.filter((tpl) => queryMatches(query, tpl.name, tpl.content)),
      limit,
      offset,
    );
    return {
      kind,
      activeTemplateId,
      items: pg.rows.map((tpl) => ({
        id: tpl.id,
        name: tpl.name,
        chars: tpl.content.length,
        active: tpl.id === activeTemplateId,
        updatedAt: new Date(tpl.updatedAt).toISOString(),
      })),
      total: pg.total,
      offset: pg.offset,
      nextOffset: pg.nextOffset,
    };
  }

  if (kind === "skills") {
    const read = loadSkillPacks();
    const all = read.valid ? read.packs : [];
    if (id) {
      const pack = all.find((item) => item.id === id);
      if (!pack) throw new Error(`没有这个技能包：${id}`);
      return {
        kind,
        item: {
          ...skillPackBase(pack),
          promptTemplate: clipText(pack.skill.promptTemplate, maxChars),
          outputFormat: pack.skill.outputFormat,
          schoolNote: pack.skill.schoolNote,
          systemPrompt: clipText(pack.systemPrompt || "", Math.min(maxChars, 2000)),
        },
      };
    }
    const pg = pageOf(
      all.filter((pack) =>
        queryMatches(query, pack.name, pack.skill.description, pack.skill.triggers.join(" ")),
      ),
      limit,
      offset,
    );
    return {
      kind,
      valid: read.valid,
      items: pg.rows.map(skillPackBase),
      total: pg.total,
      offset: pg.offset,
      nextOffset: pg.nextOffset,
    };
  }

  if (kind === "combos") {
    const all = loadBundles().sort((a, b) => b.createdAt - a.createdAt);
    const comboSummary = (bundle: (typeof all)[number]) => ({
      ...bundleBase(bundle),
      mode: bundle.mode,
      systemPromptChars: bundle.systemPrompt.length,
      createdAt: new Date(bundle.createdAt).toISOString(),
    });
    if (id) {
      const bundle = all.find((item) => item.id === id);
      if (!bundle) throw new Error(`没有这个组合：${id}`);
      return {
        kind,
        item: { ...comboSummary(bundle), systemPrompt: clipText(bundle.systemPrompt, maxChars) },
      };
    }
    const pg = pageOf(
      all.filter((bundle) => queryMatches(query, bundle.name, bundle.systemPrompt)),
      limit,
      offset,
    );
    return {
      kind,
      items: pg.rows.map(comboSummary),
      total: pg.total,
      offset: pg.offset,
      nextOffset: pg.nextOffset,
    };
  }

  if (kind === "persona") {
    const globalStyle = loadPersonalStyle();
    const layers = loadPersonalStyleLayers();
    return {
      kind,
      item: {
        text: clipText(globalStyle.text, maxChars),
        chars: globalStyle.text.length,
        enabled: globalStyle.enabled,
        layersValid: layers.valid,
        subjectLayerCount: Object.keys(layers.layers.bySubject).length,
        techniqueLayerCount: Object.keys(layers.layers.byTechnique).length,
      },
    };
  }

  if (kind === "modelRoutes") {
    const routing = readModelRouting();
    const items = MODEL_ROUTE_SLOTS.map((slot) => {
      const route = routing.state.routes[slot] || {};
      return {
        slot,
        label: MODEL_ROUTE_LABELS[slot],
        model: route.model || "",
        ...(route.temperature !== undefined ? { temperature: route.temperature } : {}),
        ...(route.maxTokens !== undefined ? { maxTokens: route.maxTokens } : {}),
        ...(route.thinkingLevel !== undefined ? { thinkingLevel: route.thinkingLevel } : {}),
      };
    });
    return {
      kind,
      valid: routing.valid,
      items,
      activeProfile: routing.state.active || "",
      profiles: Object.keys(routing.state.profiles || {}),
      presetsAvailable: Object.keys(API_PRESETS),
    };
  }

  // kind === "automationRules"
  const tasks = options.listScheduledTasks ? await options.listScheduledTasks().catch(() => []) : [];
  const filtered = tasks.filter((task) =>
    queryMatches(query, task.title, task.kind, JSON.stringify(task.schedule)),
  );
  const pg = pageOf(filtered, limit, offset);
  const deniedTools = options.owner ? readDeniedTools(options.owner) : [];
  return {
    kind,
    items: pg.rows.map((task) => ({
      id: task.id,
      name: task.title,
      kind: task.kind || "custom-prompt",
      status: task.status,
      schedule: task.schedule,
      lastRunAt: task.lastRunAt ? new Date(task.lastRunAt).toISOString() : "",
    })),
    deniedTools,
    total: pg.total,
    offset: pg.offset,
    nextOffset: pg.nextOffset,
  };
}
