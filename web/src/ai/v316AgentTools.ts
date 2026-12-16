/**
 * XingQue v3.16.0 non-dianji AI agent tools synced for Xuanyu:
 * 1. list_models + start_conversation (conversationTool)
 * 2. list_assistant_config (assistantConfigTool)
 * 3. list_zeri_schemes + save_zeri_scheme (zeriSchemeTool)
 * 4. save_zeri_case (zeriCaseTool)
 * 5. save_custom_calibre (customCalibreTool)
 *
 * Security & privacy invariants:
 * - Zero API key / bearer token / secret header leakage in any read or write output.
 * - All local write tools use PiTool `authorize` with `authorizationScope: "local"` so
 *   mutations NEVER execute unless explicitly approved by the user.
 * - Strictly additive semantics for schemes, conversations, ayanamsa slots, and zeri cases;
 *   reversible undo payload for custom calibre writes.
 */

import type { AskMode } from "./AiAgentModeMenu";
import { appSettingsReadTools } from "./appSettingsReadTools";
import { noteProgressTool } from "./noteProgressTool";
import type { PiTool } from "./piAgentRuntime";
import {
  arraySchema,
  boundedJson,
  enumSchema,
  intSchema,
  objectSchema,
  textSchema,
} from "./readOnlyToolHelpers";
import { ASSISTANT_CONFIG_KINDS, executeListAssistantConfig } from "./v316/assistantConfigTool";
import {
  CHAT_QUESTION_MAX,
  executeStartConversation,
  listConfiguredModels,
  validateStartConversationArgs,
  type ConfiguredModelEntry,
  type StartConversationArgs,
} from "./v316/conversationTool";
import {
  AYAN_MAX_SLOTS,
  CUSTOM_AYAN_STORAGE_KEY,
  CUSTOM_CALIBRE_UNDO_KIND,
  CUSTOM_TERMS_STORAGE_KEY,
  executeSaveCustomCalibre,
  jdOfYear,
  loadStoredCustomAyanamsa,
  loadStoredCustomTerms,
  TERMS_STARS,
  termsTableProblem,
  undoCustomCalibre,
  validateSaveCustomCalibreArgs,
  type CustomCalibreUndoPayload,
  type SaveCustomCalibreArgs,
} from "./v316/customCalibreTool";
import { CHAT_MOUNT_TECHNIQUES_MAX, type V316ToolRuntimeOptions } from "./v316/types";
import {
  executeSaveZeriCase,
  minuteTextOf,
  pickTextOf,
  SAVE_ZERI_CASE_SCHOOLS,
  validateSaveZeriCaseArgs,
  ZERI_SCHOOL_META,
  type SaveZeriCaseArgs,
  type SaveZeriCaseSchool,
} from "./v316/zeriCaseTool";
import {
  executeListZeriSchemes,
  executeSaveZeriScheme,
  SAVE_ZERI_SCHEME_MAX_CHARS,
  validateSaveZeriSchemeArgs,
  ZERI_SCHEME_MAX,
  ZERI_SCHEME_SCHOOLS,
  type SaveZeriSchemeArgs,
  type ZeriSchemeSchool,
} from "./v316/zeriSchemeTool";

export {
  AYAN_MAX_SLOTS,
  CUSTOM_AYAN_STORAGE_KEY,
  CUSTOM_CALIBRE_UNDO_KIND,
  CUSTOM_TERMS_STORAGE_KEY,
  executeListAssistantConfig,
  executeListZeriSchemes,
  executeSaveCustomCalibre,
  executeSaveZeriCase,
  executeSaveZeriScheme,
  executeStartConversation,
  jdOfYear,
  listConfiguredModels,
  minuteTextOf,
  pickTextOf,
  SAVE_ZERI_CASE_SCHOOLS,
  SAVE_ZERI_SCHEME_MAX_CHARS,
  termsTableProblem,
  undoCustomCalibre,
  ZERI_SCHEME_MAX,
  ZERI_SCHEME_SCHOOLS,
  type ConfiguredModelEntry,
  type CustomCalibreUndoPayload,
  type SaveCustomCalibreArgs,
  type SaveZeriCaseArgs,
  type SaveZeriCaseSchool,
  type SaveZeriSchemeArgs,
  type StartConversationArgs,
  type V316ToolRuntimeOptions,
  type ZeriSchemeSchool,
};

const TERMS_CELL_SCHEMA = {
  type: "array",
  minItems: 2,
  maxItems: 2,
  items: { anyOf: [{ type: "string", enum: [...TERMS_STARS] }, { type: "number", exclusiveMinimum: 0, maximum: 30 }] },
};
const TERMS_TABLE_SCHEMA = {
  type: "array",
  minItems: 12,
  maxItems: 12,
  items: { type: "array", minItems: 5, maxItems: 5, items: TERMS_CELL_SCHEMA },
};

export function createV316PiTools(
  scope: Exclude<AskMode, "chat">,
  options: V316ToolRuntimeOptions = {},
): PiTool[] {
  const listModelsTool: PiTool = {
    name: "list_models",
    label: "查看已配置模型",
    description: "列出当前设备已配置的 AI 模型档案与模型清单（不含任何密钥），current 标出当前选中模型。",
    parameters: objectSchema(),
    async prepare() {
      const result = listConfiguredModels({ activeServerModel: options.activeServerModel });
      return { label: `已配置模型（${result.items.length}）`, content: boundedJson(result) };
    },
  };

  const listAssistantConfigTool: PiTool = {
    name: "list_assistant_config",
    label: "读取 AI 助手预设",
    description:
      "读取用户已配置的 AI 预设：templates（输出模版）、skills（技能包）、combos（预设组合）、persona（个人口径）、modelRoutes（模型分工）、automationRules（定时与工具规则）。不含任何密钥。",
    parameters: objectSchema(
      {
        kind: enumSchema(...ASSISTANT_CONFIG_KINDS),
        id: textSchema(80),
        query: textSchema(60),
        limit: intSchema(1, 100),
        offset: intSchema(0, 100_000),
        maxChars: intSchema(500, 60_000),
      },
      ["kind"],
    ),
    async prepare(args) {
      const result = await executeListAssistantConfig(args, options);
      return { label: `读取预设 · ${String(result.kind)}`, content: boundedJson(result) };
    },
  };

  const startConversationTool: PiTool = {
    name: "start_conversation",
    label: "新开并保存对话",
    description:
      "新开一段会保存进对话历史的问策对话，可附首句提问、标题、挂载档案、技法、组合或输出模版。只新增，不改已有对话；写入前需用户确认。",
    authorizationScope: "local",
    parameters: objectSchema(
      {
        question: textSchema(CHAT_QUESTION_MAX, 1),
        title: textSchema(60),
        recordId: textSchema(80),
        partnerRecordId: textSchema(80),
        techniques: arraySchema(textSchema(32, 1), CHAT_MOUNT_TECHNIQUES_MAX),
        model: textSchema(160),
        comboId: textSchema(80),
        templateId: textSchema(80),
      },
      ["question"],
    ),
    authorize(args) {
      const valid = validateStartConversationArgs(args);
      return [
        `新开对话：${valid.title || valid.question.slice(0, 24)}`,
        `首问：${valid.question.slice(0, 200)}`,
        ...(valid.recordId ? [`挂载档案：${valid.recordId}${valid.partnerRecordId ? ` + ${valid.partnerRecordId}` : ""}`] : []),
        ...(valid.techniques?.length ? [`挂载技法：${valid.techniques.join("、")}`] : []),
        ...(valid.comboId ? [`预设组合：${valid.comboId}`] : []),
        ...(valid.templateId ? [`输出模版：${valid.templateId}`] : []),
      ].join("\n");
    },
    async prepare(args) {
      const result = executeStartConversation(args, options);
      return { label: `新开对话 · ${result.title}`, content: boundedJson(result) };
    },
  };

  const listZeriSchemesTool: PiTool = {
    name: "list_zeri_schemes",
    label: "查看择日方案",
    description: "列出指定择日流派保存的方案与最近择时历史（与各择日页方案库同源）。支持 10 个择日流派。",
    parameters: objectSchema(
      {
        school: enumSchema(...ZERI_SCHEME_SCHOOLS),
        history: { type: "boolean" },
        limit: intSchema(1, 50),
        offset: intSchema(0, 100_000),
      },
      ["school"],
    ),
    async prepare(args) {
      const result = await executeListZeriSchemes(args);
      return { label: `择日方案 · ${String(result.school)}`, content: boundedJson(result) };
    },
  };

  const saveZeriSchemeTool: PiTool = {
    name: "save_zeri_scheme",
    label: "保存择日方案",
    description:
      "将一套择日条件树保存为指定流派的择日方案（只新增，不覆盖同名方案，满 60 个拒写；写入前需用户确认）。",
    authorizationScope: "local",
    parameters: objectSchema(
      {
        school: enumSchema(...ZERI_SCHEME_SCHOOLS),
        name: textSchema(40, 1),
        conditions: { type: "object", additionalProperties: true },
        calibre: { type: "object", additionalProperties: true },
      },
      ["school", "name", "conditions"],
    ),
    authorize(args) {
      const valid = validateSaveZeriSchemeArgs(args);
      return [
        `存成择日方案：${valid.name}`,
        `流派：${valid.school}`,
        `条件树大小：${JSON.stringify(valid.conditions).length} 字符`,
      ].join("\n");
    },
    async prepare(args) {
      const result = await executeSaveZeriScheme(args);
      return { label: `保存择日方案 · ${result.name}`, content: boundedJson(result) };
    },
  };

  const saveZeriCaseTool: PiTool = {
    name: "save_zeri_case",
    label: "保存择日事盘",
    description:
      "按指定条件执行择日搜索并将第 pick 个命中区间保存为本地事盘档案（支持黄历/八字/紫微/六壬/太乙/奇门/三式本地扫描，只新增，同指纹去重；写入前需用户确认）。",
    authorizationScope: "local",
    parameters: objectSchema(
      {
        school: enumSchema(...SAVE_ZERI_CASE_SCHOOLS),
        start: textSchema(20),
        end: textSchema(20),
        conditions: { type: "object", additionalProperties: true },
        pick: intSchema(1, 200),
        event: textSchema(120),
        question: textSchema(2000),
        zone: textSchema(10),
        place: textSchema(80),
        gpsLat: { type: "number", minimum: -90, maximum: 90 },
        gpsLon: { type: "number", minimum: -180, maximum: 180 },
        tags: arraySchema(textSchema(20), 10),
        options: { type: "object", additionalProperties: true },
        allowDuplicate: { type: "boolean" },
      },
      ["school", "start", "end", "conditions"],
    ),
    authorize(args) {
      const valid = validateSaveZeriCaseArgs(args);
      const label = ZERI_SCHOOL_META[valid.school].label;
      return [
        `存成${label}事盘`,
        `时间段：${valid.start} ~ ${valid.end}`,
        `取第 ${valid.pick} 个命中区间`,
        ...(valid.event ? [`标题：${valid.event}`] : []),
        ...(valid.question ? [`所问：${valid.question.slice(0, 200)}`] : []),
      ].join("\n");
    },
    async prepare(args, signal) {
      const result = await executeSaveZeriCase(args, { ...options, signal });
      return { label: `保存择日事盘 · ${result.record.event}`, content: boundedJson(result) };
    },
  };

  const saveCustomCalibreTool: PiTool = {
    name: "save_custom_calibre",
    label: "写入自定义占星口径",
    description:
      "写入自定义界表（kind=terms，12宫×5星合计30°）或新增自定义恒星黄道槽位（kind=ayanamsa，最多10个，不覆盖同名槽位）。可撤销；写入前需用户确认。",
    authorizationScope: "local",
    parameters: objectSchema(
      {
        kind: enumSchema("terms", "ayanamsa"),
        day: TERMS_TABLE_SCHEMA,
        night: TERMS_TABLE_SCHEMA,
        name: textSchema(30, 1),
        epochYear: { type: "number", minimum: -5000, maximum: 5000 },
        epochJd: { type: "number", exclusiveMinimum: 0, maximum: 5_000_000 },
        deg: { type: "number", minimum: -60, maximum: 60 },
        select: { type: "boolean" },
      },
      ["kind"],
    ),
    authorize(args) {
      const valid = validateSaveCustomCalibreArgs(args);
      if (valid.kind === "terms") {
        const had = Boolean(loadStoredCustomTerms());
        return `${had ? "改写" : "新建"}自定义界表（昼表${valid.night ? " + 独立夜表" : "，夜同昼"}）`;
      }
      const existing = loadStoredCustomAyanamsa().slots.length;
      const epochText = valid.epochJd !== undefined ? `JD ${valid.epochJd}` : `公历 ${valid.epochYear} 年`;
      return `新增自定义恒星黄道槽位「${valid.name}」（现有 ${existing}/${AYAN_MAX_SLOTS} 个）\n历元：${epochText} · 岁差角 ${valid.deg}°${valid.select ? " · 同时选为当前槽" : ""}`;
    },
    async prepare(args) {
      const result = executeSaveCustomCalibre(args);
      return {
        label: result.kind === "terms" ? "写入自定义界表" : "新增恒星黄道槽位",
        content: boundedJson(result),
      };
    },
  };

  if (scope === "analysis") {
    return [
      noteProgressTool,
      ...appSettingsReadTools,
      listModelsTool,
      listAssistantConfigTool,
      saveCustomCalibreTool,
      startConversationTool,
    ];
  }
  if (scope === "reference") {
    return [noteProgressTool, listZeriSchemesTool, saveZeriSchemeTool, saveZeriCaseTool, saveCustomCalibreTool];
  }
  return [
    noteProgressTool,
    listModelsTool,
    listAssistantConfigTool,
    listZeriSchemesTool,
    saveZeriSchemeTool,
    saveZeriCaseTool,
    startConversationTool,
  ];
}
