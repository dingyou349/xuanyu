import {
  getStoredAiMode,
  loadCustomApiProfiles,
  upsertChatSession,
  type ChatMessage,
  type ChatSession,
} from "../../aiModelService";
import { createAiWorkspaceId, loadTemplates } from "../aiWorkspaceStore";
import { assertAllowedObject } from "../readOnlyToolHelpers";
import { readAssistantCombo } from "./assistantConfigTool";
import { CHAT_MOUNT_TECHNIQUES_MAX, type V316ToolRuntimeOptions } from "./types";

export const CHAT_QUESTION_MAX = 2000;
const RECORD_ID_RE = /^(?:(?:local|cloud):)?[A-Za-z0-9_-]{1,80}$/;

export interface ConfiguredModelEntry {
  selection: string;
  profileName: string;
  providerType: string;
  model: string;
  current: boolean;
}

export function listConfiguredModels(options: { activeServerModel?: string } = {}): {
  mode: string;
  items: ConfiguredModelEntry[];
} {
  const mode = getStoredAiMode();
  const read = loadCustomApiProfiles();
  const items: ConfiguredModelEntry[] = [];
  if (read.valid) {
    const sel = read.state.selection;
    for (const profile of read.state.profiles) {
      const models = Array.from(
        new Set([profile.config.model, ...(profile.models || [])].map((m) => m.trim()).filter(Boolean)),
      );
      for (const model of models) {
        const selection = `${profile.id}::${model}`;
        items.push({
          selection,
          profileName: profile.name || profile.id,
          providerType: profile.config.providerPreset || "custom",
          model,
          current: Boolean(sel && sel.providerId === profile.id && sel.modelId === model),
        });
      }
    }
  }
  const serverModel = options.activeServerModel?.trim();
  if (serverModel) {
    items.unshift({
      selection: `server::${serverModel}`,
      profileName: "服务端模型",
      providerType: "server",
      model: serverModel,
      current: mode === "server",
    });
  }
  return { mode, items };
}

export interface StartConversationArgs {
  question: string;
  title?: string;
  recordId?: string;
  partnerRecordId?: string;
  techniques?: string[];
  model?: string;
  comboId?: string;
  templateId?: string;
}

export function validateStartConversationArgs(raw: unknown): StartConversationArgs {
  const args = assertAllowedObject(raw, "start_conversation", [
    "question",
    "title",
    "recordId",
    "partnerRecordId",
    "techniques",
    "model",
    "comboId",
    "templateId",
  ]);
  if (typeof args.question !== "string" || !args.question.trim() || args.question.trim().length > CHAT_QUESTION_MAX) {
    throw new Error(`question 不能为空且不超过 ${CHAT_QUESTION_MAX} 字。`);
  }
  const question = args.question.trim();
  const optId = (key: string, max: number, msg: string, requireTrim = true): string | undefined => {
    const val = args[key];
    if (val === undefined) return undefined;
    if (typeof val !== "string" || (requireTrim && !val.trim()) || val.length > max) throw new Error(msg);
    return val.trim() || undefined;
  };
  const title = optId("title", 60, "title 须为不超过 60 字的字符串。", false);
  let recordId: string | undefined;
  if (args.recordId !== undefined) {
    if (typeof args.recordId !== "string" || !RECORD_ID_RE.test(args.recordId)) throw new Error("recordId 格式无效。");
    recordId = args.recordId;
  }
  let partnerRecordId: string | undefined;
  if (args.partnerRecordId !== undefined) {
    if (typeof args.partnerRecordId !== "string" || !RECORD_ID_RE.test(args.partnerRecordId)) {
      throw new Error("partnerRecordId 格式无效。");
    }
    if (!recordId || args.partnerRecordId === recordId) {
      throw new Error("合盘需要提供不同的本人与对方 recordId。");
    }
    partnerRecordId = args.partnerRecordId;
  }
  let techniques: string[] | undefined;
  if (args.techniques !== undefined) {
    if (
      !Array.isArray(args.techniques) ||
      args.techniques.length > CHAT_MOUNT_TECHNIQUES_MAX ||
      args.techniques.some((item) => typeof item !== "string" || !item.trim() || item.length > 32)
    ) {
      throw new Error(`techniques 须为最多 ${CHAT_MOUNT_TECHNIQUES_MAX} 项的有效技法键数组。`);
    }
    techniques = [...new Set(args.techniques.map((item) => item.trim()))];
  }
  return {
    question,
    title,
    recordId,
    partnerRecordId,
    techniques,
    model: optId("model", 160, "model 格式无效。", false),
    comboId: optId("comboId", 80, "comboId 格式无效。"),
    templateId: optId("templateId", 80, "templateId 格式无效。"),
  };
}

export function executeStartConversation(
  raw: unknown,
  options: Pick<V316ToolRuntimeOptions, "activeServerModel" | "saveConversation"> = {},
): {
  conversationId: string;
  title: string;
  model: string | null;
  mounted: { recordId: string | null; partnerRecordId: string | null; techniques: string[]; materialIds: string[] };
  assumptions: string[];
  message: string;
} {
  const args = validateStartConversationArgs(raw);
  const assumptions: string[] = [];

  let combo: ReturnType<typeof readAssistantCombo> = null;
  if (args.comboId) {
    combo = readAssistantCombo(args.comboId);
    if (!combo) throw new Error(`没有这个组合：${args.comboId}（可用 list_assistant_config kind=combos 查询）`);
  }

  let templateContent = "";
  if (args.templateId) {
    const tpl = loadTemplates().find((item) => item.id === args.templateId);
    if (!tpl) throw new Error(`没有这个模版：${args.templateId}（可用 list_assistant_config kind=templates 查询）`);
    templateContent = tpl.content;
  }

  let selectedModel: string | null = null;
  if (args.model) {
    const configured = listConfiguredModels({ activeServerModel: options.activeServerModel }).items;
    const hit = configured.find((entry) => entry.selection === args.model || entry.model === args.model);
    if (!hit) {
      throw new Error(`没有这个模型（只能在已配置的里选，用 list_models 查询）：${args.model.slice(0, 80)}`);
    }
    selectedModel = hit.selection;
  }

  let techniques = args.techniques ? [...args.techniques] : [];
  if (!techniques.length && combo?.techniques.length) {
    techniques = combo.techniques.slice(0, CHAT_MOUNT_TECHNIQUES_MAX);
  }
  if (!args.recordId && techniques.length) {
    assumptions.push("未挂载档案，本次对话未绑定盘面技法");
    techniques = [];
  }

  const systemPromptParts = [
    combo?.systemPrompt || "",
    templateContent ? `【输出模版】\n${templateContent}` : "",
  ].filter(Boolean);
  const now = Date.now();
  const id = createAiWorkspaceId("chat");
  const title = (args.title || args.question.slice(0, 24)).slice(0, 60);
  const firstMessage: ChatMessage = {
    id: createAiWorkspaceId("msg"),
    role: "user",
    content: args.question,
    createdAt: now,
    ...(args.recordId
      ? {
          mountedSources: {
            self: args.recordId,
            ...(args.partnerRecordId ? { partner: args.partnerRecordId } : {}),
          },
        }
      : {}),
  };

  const session: ChatSession = {
    id,
    title,
    createdAt: now,
    updatedAt: now,
    messages: [firstMessage],
    ...(systemPromptParts.length ? { sessionSystemPrompt: systemPromptParts.join("\n\n").slice(0, 8000) } : {}),
    ...(combo?.materialIds.length ? { mountReferenceIds: combo.materialIds.slice(0, 50) } : {}),
    ...(args.recordId || techniques.length
      ? {
          chartInfo: {
            name: args.recordId || title,
            kind: args.partnerRecordId ? "pair" : "record",
            techniques,
          },
        }
      : {}),
  };

  const saved = options.saveConversation ? options.saveConversation(session) : upsertChatSession(session);
  if (!saved) throw new Error("本地存储不可用，新对话未能保存。");

  return {
    conversationId: id,
    title,
    model: selectedModel,
    mounted: {
      recordId: args.recordId ?? null,
      partnerRecordId: args.partnerRecordId ?? null,
      techniques,
      materialIds: combo?.materialIds ?? [],
    },
    assumptions,
    message: `已新开并保存对话「${title}」（对话编号 ${id}），用户可在对话历史中打开继续问策。`,
  };
}
