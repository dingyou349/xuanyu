import type { ChatMessage, ChatSession, CustomApiConfig } from "../../aiModelService";
import { exportArchiveFile, exportTextFile } from "../../archive/files";
import {
  conversationsToCsv,
  conversationsToJson,
  conversationsToMarkdown,
  conversationsToNdjson,
  safeExportFilenameBase,
  type InterchangeExportFormat,
} from "../../archive/interchangeExport";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import {
  addMemoryCandidates,
  loadAiMemory,
  memoryCandidatesFromModel,
  updateAiMemory,
  type AiMemoryRead,
} from "../aiMemory";
import type { AgentConversationTurn, SynthesisCard } from "../agent/types";
import type { SoftwareHelpTopic } from "../aiOpeningPrompts";
import { runUtilityTask } from "../utilityTasks";

export function inferOwnCaseKey(chart: Chart | null | undefined): string | null {
  if (!chart) return null;
  const mod =
    typeof (chart as { settings?: { module?: unknown } }).settings?.module === "string"
      ? (chart as { settings?: { module?: string } }).settings?.module
      : undefined;
  const kind = String(chart.kind || "").toLowerCase();
  const map: Record<string, string> = {
    wangji: "huangji", huangji: "huangji", sanshi: "sanshiunited", sanshiunited: "sanshiunited",
    guazhan: "liuyao", liuyao: "liuyao", sixyao: "liuyao", qimen: "qimen", dunjia: "qimen",
    liureng: "liureng", "liureng-gods": "liureng", liuren: "liureng", taiyi: "taiyi", jinkou: "jinkou",
    taixuan: "taixuan", jingjue: "jingjue", shenyishu: "shenyishu", wuzhao: "wuzhao",
    xiaoliuren: "xiaoliuren", xiaochengtu: "xiaochengtu", feigong: "feigong", huangli: "huangli", tongshu: "tongshu",
  };
  if (mod && map[mod]) return map[mod];
  return mod || map[kind] || null;
}

export function profileFromChart(chart: Chart | null | undefined): UserProfile | null {
  if (!chart?.name) return null;
  const params = chart.params || ({} as Chart["params"]);
  const ts = Date.now();
  return {
    id: chart.id || `chart-${chart.name}`,
    name: chart.name,
    date: params.date || "",
    time: params.time || "",
    zone: params.zone || "+08:00",
    cityName: "",
    latitude: Number(params.latitude ?? 39.9),
    longitude: Number(params.longitude ?? 116.4),
    gender: params.gender === "female" ? "female" : "male",
    createdAt: ts,
    updatedAt: ts,
  };
}

export async function runHubMemoryExtraction(params: {
  messages: ChatMessage[];
  config: CustomApiConfig;
  mode: "custom" | "server";
  serverModel?: string;
  chartIdentity: { id: string; name: string; type: "chart" | "case" } | null;
  signal: AbortSignal;
}): Promise<AiMemoryRead> {
  const output = await runUtilityTask("memory", {
    messages: params.messages,
    config: params.config,
    mode: params.mode,
    serverModel: params.serverModel,
    signal: params.signal,
  });
  if (params.signal.aborted) {
    throw new DOMException("任务已取消", "AbortError");
  }
  const candidates = memoryCandidatesFromModel(output, params.chartIdentity);
  if (candidates.length > 0) {
    const next = updateAiMemory((cur) => addMemoryCandidates(cur, candidates));
    return { state: next, valid: true };
  }
  return loadAiMemory();
}

export function turnsFromChatSession(session: ChatSession, subjectSignature: string): AgentConversationTurn[] {
  const messages = Array.isArray(session.messages) ? session.messages : [];
  const turns: AgentConversationTurn[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (msg.role === "user") {
      const next = messages[i + 1];
      const hasAssistant = next && next.role === "assistant";
      if (hasAssistant) i += 1;
      turns.push({
        id: msg.id?.endsWith("-u") ? msg.id.slice(0, -2) : (msg.id || `restored-${session.id}-${i}`),
        query: msg.content || "",
        createdAt: Number(msg.createdAt) || Number(session.updatedAt) || Date.now(),
        status: "done",
        markdown: hasAssistant ? next.content || "" : "",
        reasoning: hasAssistant ? next.reasoning : undefined,
        synthesisCards: [],
        followups: [],
        fallbackUsed: false,
        subjectSignature,
      });
    } else if (msg.role === "assistant") {
      turns.push({
        id: msg.id || `restored-${session.id}-${i}`,
        query: session.title || "历史会话",
        createdAt: Number(msg.createdAt) || Number(session.updatedAt) || Date.now(),
        status: "done",
        markdown: msg.content || "",
        reasoning: msg.reasoning,
        synthesisCards: [],
        followups: [],
        fallbackUsed: false,
        subjectSignature,
      });
    }
  }
  return turns;
}

export async function exportSessionsToFile(
  sessions: ChatSession[],
  ids: string[],
  format: InterchangeExportFormat = "md",
  getLatestSessions?: () => ChatSession[],
): Promise<void> {
  const latestPool = getLatestSessions ? getLatestSessions() : sessions;
  const target = ids.length ? latestPool.filter((s) => ids.includes(s.id)) : latestPool;
  if (!target.length) return;
  if (format === "json") {
    const filename = `xuanyu-ai-conversations-${new Date().toISOString().slice(0, 10)}.json`;
    await exportArchiveFile(
      {
        format: "xuanyu.ai.conversations",
        version: 1,
        exportedAt: new Date().toISOString(),
        sessions: target,
      },
      undefined,
      filename,
    );
    return;
  }
  const base = target.length === 1 ? safeExportFilenameBase(target[0].title || "灵枢对话", "灵枢对话") : "灵枢对话合集";
  const content =
    format === "csv"
      ? conversationsToCsv(target)
      : format === "ndjson"
        ? conversationsToNdjson(target)
        : conversationsToMarkdown(target);
  const ext = format === "md" ? "md" : format;
  if (typeof document !== "undefined" && typeof URL !== "undefined") {
    const mime =
      format === "ndjson"
        ? "application/json"
        : format === "csv"
          ? "text/csv;charset=utf-8"
          : "text/markdown;charset=utf-8";
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${base}.${ext}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function exportSynthesisCardMarkdown(card: SynthesisCard, turn: AgentConversationTurn): void {
  const lines = [
    `# ${card.title}`,
    "",
    card.summary,
    ...(card.consensus.length ? ["", "## 跨体系共识", ...card.consensus.map((c) => `- ${c}`)] : []),
    ...(card.divergence.length ? ["", "## 分歧与留意点", ...card.divergence.map((d) => `- ${d}`)] : []),
    ...(turn.markdown ? ["", "## 详细研判", turn.markdown] : []),
  ];
  void exportTextFile(lines.join("\n"), `灵枢合参摘要-${Date.now()}.md`, "text/markdown;charset=utf-8");
}

export function createOfflineGuideTurn(
  query: string,
  topic: SoftwareHelpTopic,
  subjectSignature: string,
): AgentConversationTurn {
  return {
    id: `offline-guide-${Date.now()}`,
    query,
    createdAt: Date.now(),
    status: "done",
    markdown: buildLocalOfflineGuideReply(topic),
    synthesisCards: [],
    followups: [],
    fallbackUsed: false,
    subjectSignature,
  };
}

function buildLocalOfflineGuideReply(topic: SoftwareHelpTopic, manualExcerpt?: string): string {
  const header =
    "> **本地指南 · 无需联网**\n> 当前未接入 AI 模型，以下为你直出本地操作指引；全站排盘、历典与档案均支持离线免费使用。";
  const cleanedExcerpt = (manualExcerpt || "").trim();
  const excerptBlock = cleanedExcerpt
    ? `\n\n---\n\n**本机手册摘要**\n\n${cleanedExcerpt.slice(0, 720)}${cleanedExcerpt.length > 720 ? "…" : ""}`
    : "";

  if (topic === "mount") {
    return [
      header,
      "",
      "### 如何挂载命盘与技法上下文",
      "1. **快速切换命主档案**：点击顶部命主胶囊即可选择已保存档案或新建个人生辰。",
      "2. **选择合参术数**：点击顶部术数策略胶囊（默认自动合参），也可固定最多 4 门重点技法。",
      "3. **两人合盘对比**：点击「+ 合盘对象」即可选定对方档案发起双人合参。",
      excerptBlock,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (topic === "export") {
    return [
      header,
      "",
      "### 如何导出命盘与问策记录",
      "1. **合参摘要导出**：每次多维研判完成后可直接在摘要卡点击「导出摘要」保存 Markdown。",
      "2. **对话记录导出**：打开右上角「历史卷宗」批量选中对话导出为 JSON / Markdown / CSV。",
      "3. **档案备份**：前往「[档案](#profile)」可将生辰档案导出为 JSON 文件保存。",
      excerptBlock,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (topic === "timing" || topic === "palaces") {
    return [
      header,
      "",
      topic === "palaces" ? "### 紫微十二宫快速导览" : "### 大限 / 大运 / 流年怎么看",
      topic === "palaces"
        ? "- 前往「[排盘 → 紫微斗数](#techniques)」起盘后，切换「简明解读」即可用白话逐宫查看核心宫位与三方四正联动。"
        : "- 前往「[排盘 → 八字 / 紫微](#techniques)」排盘后，使用时间轴游标与大运/大限条即可离线查看运势起伏。",
      excerptBlock,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    header,
    "",
    "### 玄语离线功能与问策用法导览",
    "1. **支持的术数体系（30+ 本地离线实算）**",
    "   - **东方命理与占测**：四柱八字、紫微斗数、七政四余、奇门遁甲、大六壬、六爻卦占、太乙神数、择日与黄历历典。",
    "   - **西方与星象工具**：西洋占星（本命/推运/合盘）、印度占星、塔罗占卜、3D 实时天文馆。",
    "2. **下一步推荐路径**",
    "   - **第 1 步 · 建个人生辰**：点击顶部命主胶囊或前往「档案」填入真实生辰与出生地。",
    "   - **第 2 步 · 离线免费排盘**：前往「排盘」任选一门术数即可离线排盘并查看专业盘面。",
    "   - **第 3 步 · 启用 AI 深度问策**：点击「模型与设置」接入自定义模型或云端服务，即可围绕真盘追问。",
  ].join("\n");
}
