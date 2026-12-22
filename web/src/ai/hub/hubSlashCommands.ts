import { AI_AUTO_RESUME_EVENT } from "../../settings/settingsEvents";
import type { CustomApiConfig } from "../../aiModelService";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { commandAvailability, type CommandContext } from "../commandSupport";
import { annualMentionCompletion } from "../annualCommand";
import { BUILTIN_BRIEF_PROMPT, findCommand, listCommandArgItems, listCommandItems } from "../commands";
import { readModelRouting } from "../modelRouting";
import { pairSourceSuggestions, type PairSourceOption } from "../pairSources";
import type { AiAdvancedSettings, AiLocalMaterial } from "../aiWorkspaceStore";
import type { ComplexPlanSource, PlanScenario } from "../complexPlan";
import { renderSkill, type SkillPack } from "../skillPacks";
import {
  countCompactableMessages,
  evaluateContextUsage,
  messagesAfterCompact,
  runUtilityTask,
  shouldAutoCompactContext,
  type CompactSummary,
} from "../utilityTasks";
import type { AiSendContextResult } from "../aiSendContext";
import type { UpstreamModelMetadata } from "../providerTelemetry";
import type { ChatMessage, ChatSession } from "../../aiModelService";

export async function runHubUtilitySlashCommand(params: {
  kind: "compact" | "init";
  argsText: string;
  messages: ChatMessage[];
  previousCompact: CompactSummary | null;
  aiMode: "custom" | "server";
  serverModel?: string;
  customConfig: CustomApiConfig;
  activeModelId: string;
}): Promise<
  | { ok: false; error: string }
  | { ok: true; kind: "compact"; compact: CompactSummary }
  | { ok: true; kind: "init"; draft: string }
> {
  const { kind, argsText, messages, previousCompact, aiMode, serverModel, customConfig, activeModelId } = params;
  const uncompacted = messagesAfterCompact(messages, previousCompact);
  const count = countCompactableMessages(uncompacted);
  const need = kind === "compact" ? 4 : 2;
  if (count < need) {
    return {
      ok: false,
      error: kind === "compact" ? "压缩需至少四条未压缩对话" : "先聊一轮再生成个人口径",
    };
  }
  const controller = new AbortController();
  const result = await runUtilityTask(kind, {
    messages: kind === "compact" ? uncompacted : messages,
    config: customConfig,
    mode: aiMode,
    serverModel,
    instruction: argsText || undefined,
    previousSummary: kind === "compact" ? previousCompact?.summary : undefined,
    signal: controller.signal,
  });
  if (kind === "compact") {
    const lastMsg = messages[messages.length - 1];
    return {
      ok: true,
      kind: "compact",
      compact: {
        summary: result,
        throughId: lastMsg?.id ?? "",
        coveredCount: messages.length,
        model: aiMode === "server" ? serverModel || activeModelId || "server-model" : customConfig.utility?.model || activeModelId || "utility",
        createdAt: Date.now(),
      },
    };
  }
  return { ok: true, kind: "init", draft: result };
}

export interface SlashHelpEntry {
  name: string;
  label: string;
  help: string;
  available: boolean;
  why: string;
}

export function buildSlashHelpEntries(argsText: string, ctx: CommandContext): SlashHelpEntry[] {
  const target = argsText.trim();
  const rawList = target
    ? [findCommand(target)].filter((item): item is NonNullable<ReturnType<typeof findCommand>> => Boolean(item))
    : listCommandItems({ prefix: "", skills: ctx.skills });
  return rawList.map((cmd) => {
    const avail = commandAvailability(cmd, ctx);
    const helpText =
      cmd.name === "goal"
        ? "只进行多轮分析，不能操作档案或执行外部动作"
        : String(cmd.help || "");
    return {
      name: String(cmd.name || ""),
      label: String(cmd.label || cmd.name || ""),
      help: helpText,
      available: avail.available,
      why: avail.why,
    };
  });
}

export type HubPreSubmitOutcome =
  | { kind: "continue" }
  | { kind: "stop" }
  | { kind: "error"; message: string }
  | { kind: "command_notice"; message: string }
  | { kind: "send_prompt"; prompt: string }
  | { kind: "open_doctor" }
  | { kind: "open_task_center"; goalDraft: string }
  | { kind: "plan_command"; goal: string }
  | { kind: "tools_command"; goal: string }
  | { kind: "profile_command"; argsText: string }
  | { kind: "review_command" }
  | { kind: "compare_command"; question: string }
  | { kind: "orchestrate_command"; question: string }
  | { kind: "status_command" }
  | { kind: "help_command"; argsText: string }
  | { kind: "compact_command"; argsText: string }
  | { kind: "init_command"; argsText: string }
  | { kind: "fork_command" }
  | { kind: "resume_command" }
  | { kind: "side_command"; query: string }
  | { kind: "annual_command"; argsText: string }
  | { kind: "pair_command"; argsText: string }
  | { kind: "prepare_skill"; pack: SkillPack; rendered: string };

export function evaluateHubPreSubmitCommand(params: {
  raw: string;
  skillPacks: SkillPack[];
  currentChart: Chart | null | undefined;
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  pendingSkill: { pack: SkillPack; sourceSig: string } | null;
  currentSourceSig: string;
}): HubPreSubmitOutcome {
  const { raw, skillPacks, currentChart, selfProfile, partnerProfile, pendingSkill, currentSourceSig } = params;

  if (/^\/(?:doctor|诊断)(?:\s.*)?$/i.test(raw)) {
    return { kind: "open_doctor" };
  }
  const goalMatch = /^\/(?:goal|目标)(?:\s+(.*))?$/i.exec(raw);
  if (goalMatch) {
    return { kind: "open_task_center", goalDraft: (goalMatch[1] || "").trim() };
  }

  if (pendingSkill && pendingSkill.sourceSig !== currentSourceSig) {
    return { kind: "error", message: "命盘已变化，请重新触发技能。" };
  }

  const slashMatch = /^\/([^\s]+)(?:\s+(.*))?$/.exec(raw);
  if (slashMatch) {
    const trigger = slashMatch[1].toLocaleLowerCase();
    const argsText = (slashMatch[2] || "").trim();
    const builtin = findCommand(trigger) as { name?: string } | null;
    if (builtin?.name === "help") {
      return { kind: "help_command", argsText };
    }
    if (builtin?.name === "compact") {
      return { kind: "compact_command", argsText };
    }
    if (builtin?.name === "init") {
      return { kind: "init_command", argsText };
    }
    if (builtin?.name === "fork" || trigger === "fork" || trigger === "分支") {
      return { kind: "fork_command" };
    }
    if (builtin?.name === "resume" || trigger === "resume" || trigger === "继续") {
      return { kind: "resume_command" };
    }
    if (builtin?.name === "side" || trigger === "side" || trigger === "旁问") {
      return { kind: "side_command", query: argsText };
    }
    if (builtin?.name === "plan" || trigger === "plan") {
      return { kind: "plan_command", goal: argsText };
    }
    if (builtin?.name === "tools" || trigger === "tools") {
      return { kind: "tools_command", goal: argsText };
    }
    if (builtin?.name === "profile" || trigger === "profile") {
      return { kind: "profile_command", argsText };
    }
    if (builtin?.name === "任务" || trigger === "任务" || trigger === "tasks") {
      return { kind: "open_task_center", goalDraft: "" };
    }
    if (builtin?.name === "审阅" || trigger === "review" || trigger === "审阅") {
      return { kind: "review_command" };
    }
    if (builtin?.name === "多模型" || trigger === "多模型" || trigger === "compare") {
      return { kind: "compare_command", question: argsText };
    }
    if (builtin?.name === "编排" || trigger === "编排" || trigger === "orchestrate") {
      return { kind: "orchestrate_command", question: argsText };
    }
    if (builtin?.name === "status" || trigger === "status") {
      return { kind: "status_command" };
    }
    if (builtin?.name === "流年") {
      return { kind: "annual_command", argsText };
    }
    if (builtin?.name === "合盘") {
      return { kind: "pair_command", argsText };
    }
    if (builtin?.name === "简报") {
      const hasSelf = Boolean(
        currentChart || (selfProfile && selfProfile.date && !isSampleProfile(selfProfile)),
      );
      if (!hasSelf) {
        return { kind: "command_notice", message: "请先挂载本人命盘" };
      }
      return { kind: "send_prompt", prompt: BUILTIN_BRIEF_PROMPT };
    }
    const matched = skillPacks.find((pack) =>
      pack.skill.triggers.some((t) => t.toLocaleLowerCase() === trigger),
    );
    if (matched) {
      const hasSelf = Boolean(currentChart || (selfProfile && selfProfile.date));
      const hasPartner = Boolean(partnerProfile?.date);
      if (matched.skill.requires === "two-charts" && (!hasSelf || !hasPartner)) {
        return { kind: "error", message: "请先挂载本人和对方命盘" };
      }
      if ((matched.skill.requires === "chart" || matched.skill.requires === "timepoint") && !hasSelf) {
        return { kind: "error", message: "请先挂载命盘" };
      }
      const rendered = renderSkill(
        matched,
        argsText,
        selfProfile?.name || currentChart?.name || "当前命盘",
        partnerProfile?.name || "",
      );
      return { kind: "prepare_skill", pack: matched, rendered: rendered || raw };
    }
  }

  return { kind: "continue" };
}

export interface AutoResumePref {
  enabled: boolean;
  lastId: string | null;
}

function buildResumeStorageKey(owner?: string): string {
  return owner ? `xuanyu.ai.resume.v1.account.${owner}` : "xuanyu.ai.resume.v1.anonymous";
}

export function readAutoResumePref(owner?: string): AutoResumePref {
  try {
    const raw = localStorage.getItem(buildResumeStorageKey(owner));
    if (!raw) return { enabled: false, lastId: null };
    const parsed = JSON.parse(raw) as Partial<AutoResumePref>;
    return {
      enabled: Boolean(parsed.enabled),
      lastId: typeof parsed.lastId === "string" && parsed.lastId ? parsed.lastId : null,
    };
  } catch {
    return { enabled: false, lastId: null };
  }
}

export function saveAutoResumePref(
  owner: string | undefined,
  next: AutoResumePref,
): { ok: true } | { ok: false; error: string } {
  try {
    localStorage.setItem(buildResumeStorageKey(owner), JSON.stringify(next));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(AI_AUTO_RESUME_EVENT, { detail: { owner: owner || "", pref: next } }));
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "自动继续设置保存失败，本机存储受限。" };
  }
}

export async function runAutoCompactIfNeeded(params: {
  session: ChatSession | undefined;
  draftText: string;
  sendContext: AiSendContextResult | null;
  aiMode: "custom" | "server";
  serverModel: string;
  customConfig: CustomApiConfig;
  activeModelId: string;
  modelMeta?: UpstreamModelMetadata;
  autoCompactEnabled: boolean;
  autoCompactThresholdPercent: number;
  signal: AbortSignal;
}): Promise<
  | { status: "skipped" }
  | { status: "aborted" }
  | { status: "compacted"; compact: CompactSummary }
  | { status: "failed"; error: string }
> {
  const {
    session,
    draftText,
    sendContext,
    aiMode,
    serverModel,
    customConfig,
    activeModelId,
    modelMeta,
    autoCompactEnabled,
    autoCompactThresholdPercent,
    signal,
  } = params;
  if (!session || !autoCompactEnabled) return { status: "skipped" };
  const uncompacted = messagesAfterCompact(session.messages, session.compact ?? null);
  const metrics = evaluateContextUsage({
    model: aiMode === "server" ? serverModel : activeModelId,
    modelMeta,
    sendContext,
    draftText,
    conversationMessages: uncompacted,
    compact: session.compact ?? null,
  });
  const selectedCount = sendContext?.history.count ?? countCompactableMessages(uncompacted);
  const shouldCompact = shouldAutoCompactContext({
    enabled: autoCompactEnabled,
    thresholdPercent: autoCompactThresholdPercent,
    usedTokens: metrics.usedTokens,
    windowTokens: metrics.windowTokens,
    conversationMessages: uncompacted,
    selectedHistoryCount: selectedCount,
  });
  if (!shouldCompact) return { status: "skipped" };
  try {
    const summary = await runUtilityTask("compact", {
      messages: uncompacted,
      config: customConfig,
      mode: aiMode,
      serverModel: aiMode === "server" ? serverModel : undefined,
      previousSummary: session.compact?.summary,
      signal,
    });
    if (signal.aborted) return { status: "aborted" };
    const lastMsg = session.messages[session.messages.length - 1];
    return {
      status: "compacted",
      compact: {
        summary,
        throughId: lastMsg?.id ?? "",
        coveredCount: session.messages.length,
        model: aiMode === "server" ? serverModel || activeModelId || "server-model" : customConfig.utility?.model || activeModelId || "utility",
        auto: true,
        createdAt: Date.now(),
      },
    };
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      return { status: "aborted" };
    }
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "自动精简失败，原对话已保留",
    };
  }
}

export function buildComposerSlashCandidates(params: {
  value: string;
  hasSource: boolean;
  pairChoices: PairSourceOption[];
  activeChartName?: string;
}) {
  const { value, hasSource, pairChoices, activeChartName } = params;
  if (!value.startsWith("/") || value.includes("\n")) return [];
  const cmdArg = /^\/([^\s]+)\s+(.*)$/.exec(value);
  if (!cmdArg) {
    return listCommandItems({ prefix: value.slice(1), ctx: { source: hasSource } }).slice(0, 8).map((cmd) => ({
      key: `cmd-${cmd.name}`,
      label: `/${cmd.name}`,
      hint: cmd.label || "",
      insert: `/${cmd.name} `,
      disabled: cmd.available === false,
    }));
  }
  const [, cmdName, argsText] = cmdArg;
  const cmd = findCommand(cmdName);
  if (!cmd) return [];
  const mention = annualMentionCompletion(argsText);
  if (mention) {
    return pairSourceSuggestions(mention.query, pairChoices).map((item) => ({
      key: `mention-${item.value}`,
      label: item.label,
      hint: item.hint || "",
      insert: `/${cmdName} ${mention.prefix ? `${mention.prefix} ` : ""}${item.value}`,
      disabled: false,
    }));
  }
  if (cmd.argType === "chart") {
    return pairSourceSuggestions(argsText, pairChoices).map((item) => ({
      key: `pair-${item.value}`,
      label: `${item.label} ${item.hint}`,
      hint: "",
      insert: `/${cmdName} ${item.value}`,
      disabled: false,
    }));
  }
  const r = readModelRouting();
  const argList = listCommandArgItems({
    cmd,
    argsText,
    ctx: {
      activeSource: activeChartName ? { id: activeChartName } : null,
      profiles: r.valid ? Object.keys(r.state.profiles) : [],
      sources: pairChoices.map((c) => ({
        id: c.id || c.key,
        title: c.name,
        sourceType: c.recordType === "case" ? "case" : "chart",
        record: { birth: c.birth },
      })),
    },
  }) as { items: Array<{ value: string; label: string; hint?: string }> };
  return argList.items.map((item) => ({
    key: `arg-${item.value}`,
    label: item.label,
    hint: item.hint || "",
    insert: `/${cmdName} ${item.value}`,
    disabled: false,
  }));
}

export function buildComplexPlanSource(params: {
  scenario: PlanScenario;
  layers: Array<{ key: string; title: string; content: string; status: string }>;
  materials: AiLocalMaterial[];
  settings: AiAdvancedSettings;
}): ComplexPlanSource {
  return {
    scenario: params.scenario,
    techniques: params.layers
      .filter((layer) => layer.status === "ready" && Boolean(layer.content))
      .map((layer) => ({ key: layer.key, title: layer.title, content: layer.content })),
    materials: params.materials,
    chartBudget: params.settings.mountBudgetChars ?? 24_000,
    materialBudget: params.settings.materialBudgetChars,
    materialLimit: params.settings.maxMaterialsPerSend,
  };
}
