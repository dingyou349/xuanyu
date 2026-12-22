import type { Chart } from "../types";
import { SUPPORTED_TECHNIQUES } from "../aiTechniqueContext";
import { isDirectedFigureKey } from "../direction/directedFigureSettings";
import { apiOrigin, usesDeviceBrowserCalculation } from "../platform/apiTransport";
import { isTauri } from "../platform/tauriBridge";
import { readTechniqueProvider } from "../techniques/settings";
import type { AskMode } from "./AiAgentModeMenu";
import type { PiTool } from "./piAgentRuntime";
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature, type PairComputedResults } from "./pairContext";
import { encodedToolContentLength, limitEncodedToolContent, validateReadOnlyToolCalls, type ReadOnlyToolData, type ReadOnlyToolName } from "./readOnlyTools";
import { prepareReadOnlyToolPreview, readOnlyToolDefinitions, type ReadOnlyToolPreviewOptions } from "./readOnlyToolExecutor";
import { sourceSignature } from "./sourceIdentity";
import { createV316PiTools, type V316ToolRuntimeOptions } from "./v316AgentTools";
import { createV317PageControlTools } from "./v317/pageCommandTools";

const scopes = {
  analysis: ["get_current_context", "read_enabled_materials", "search_materials", "list_techniques", "resolve_place", "get_reference", "get_lunar_month", "list_help", "get_help", "list_classics", "search_classics", "read_classic"],
  reference: ["list_election_conditions", "search_election", "explain_election", "list_zeri_conditions", "search_zeri", "explain_zeri", "get_lunar_month", "get_reference", "resolve_place", "search_xuanshi", "get_xuanshi_item", "browse_xuanshi", "search_celebrities", "list_celebrity_categories", "get_celebrity", "list_classics", "search_classics", "read_classic"],
  archives: ["list_records", "get_record_detail", "list_tasks", "get_task", "get_current_context", "search_materials", "read_enabled_materials"],
} satisfies Record<Exclude<AskMode, "chat">, ReadOnlyToolName[]>;

const labels: Record<ReadOnlyToolName, string> = {
  get_current_context: "读取当前命盘与技法", read_enabled_materials: "读取已启用资料", search_materials: "检索本机资料",
  list_techniques: "查看技法目录", resolve_place: "查询地点与时区", get_reference: "查询参考表",
  get_lunar_month: "查询农历月表", list_help: "查询使用手册目录", get_help: "读取使用手册",
  search_election: "搜索天星择日时段", explain_election: "判读天星择日条件",
  list_election_conditions: "查询天星择日条件",
  list_zeri_conditions: "查询择日条件", search_zeri: "查找符合条件的日子", explain_zeri: "解释黄历日课",
  search_xuanshi: "检索玄学史", get_xuanshi_item: "读取玄学史条目", browse_xuanshi: "浏览玄学史",
  search_celebrities: "检索名人档案", list_celebrity_categories: "查看名人分类", get_celebrity: "读取名人资料",
  list_classics: "查典籍书目与卷目", search_classics: "全文检索典籍", read_classic: "读取典籍正文",
  list_records: "列出档案摘要", get_record_detail: "读取档案详情", list_tasks: "列出问策任务", get_task: "读取任务详情",
};

interface TechniqueScope {
  self: Chart;
  partner: Chart | null;
  requiredSourceSignature?: string;
}

function hasLocalCalculationProvider(): boolean {
  try {
    const { provider, serviceOrigin } = readTechniqueProvider();
    if (provider === "native" && (isTauri() || usesDeviceBrowserCalculation())) return true;
    const origin = provider === "horosa-skill" ? serviceOrigin : apiOrigin("local") || window.location.origin;
    return Boolean(origin) && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin, window.location.href).hostname);
  } catch {
    return false;
  }
}

async function calculateTechnique({ self, partner, requiredSourceSignature }: TechniqueScope, key: string, signal: AbortSignal) {
  const signature = sourceSignature(self);
  if (requiredSourceSignature !== undefined && requiredSourceSignature !== signature) throw Error("当前盘面已切换。");
  const keys = [key];
  const identity = pairComputationSignature(self, partner, keys);
  const local = new AbortController();
  const cancel = () => local.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  const timer = setTimeout(cancel, 30_000);
  try {
    let computed: PairComputedResults;
    if (self.recordType === "case" && !partner) {
      const { prepareCaseTechniqueResults } = await import("./caseTechniqueComputation");
      computed = await prepareCaseTechniqueResults(self, keys, { signal: local.signal });
    } else {
      const { prepareSingleDirectedFigureResults, preparePairTechniqueResults } = await import("./pairComputation");
      if (!partner && isDirectedFigureKey(key)) {
        const directed = await prepareSingleDirectedFigureResults(self, keys, local.signal);
        computed = { signature: identity, self: directed, partner: {}, relationships: [] };
      } else {
        computed = await preparePairTechniqueResults(self, partner, keys, { signal: local.signal });
      }
    }
    if (local.signal.aborted || identity !== pairComputationSignature(self, partner, keys)) throw Error("补算已停止或参数已变化。");
    const options = { computed, requiredSourceSignature, snapshots: [] };
    const context = partner ? buildPairTechniqueContext(self, partner, keys, options) : buildSingleTechniqueContext(self, keys, options);
    if (!context.techniquesUsed.length) return "未取得可核实的计算结果。请标明这一项未提供。";
    const sections = context.budgetSource?.layers.map(layer => `【${layer.title}】\n${layer.content}`) ?? [];
    return [context.summary, ...sections].join("\n\n");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

export function createPiTools(
  scope: Exclude<AskMode, "chat">,
  options: Omit<ReadOnlyToolPreviewOptions, "signal" | "approved" | "recordIds" | "taskIds">
    & { chartBudgetChars: number }
    & V316ToolRuntimeOptions,
  technique: TechniqueScope | null,
): PiTool[] {
  const names = new Set<ReadOnlyToolName>(scopes[scope]);
  const approved: ReadOnlyToolData[] = [];
  const recordIds = new Map<string, number>();
  const taskIds = new Map<string, number>();
  let requested = 0;
  let remainingChartChars = options.chartBudgetChars;

  function clipChart(content: string) {
    const clipped = limitEncodedToolContent(content, remainingChartChars);
    if (!clipped.trim()) throw Error("本轮命盘与技法字符预算已用完。");
    return clipped;
  }

  const tools: PiTool[] = readOnlyToolDefinitions.filter(definition => names.has(definition.name) &&
    (definition.name !== "get_current_context" || options.source.sourceEnabled) &&
    (definition.name !== "read_enabled_materials" && definition.name !== "search_materials" || options.source.materialsEnabled))
    .map(definition => ({
      ...definition,
      label: labels[definition.name],
      ...(definition.name === "search_election" ? { timeoutMs: 180_000 } : {}),
      ...(definition.name === "explain_election" ? { timeoutMs: 60_000 } : {}),
      async prepare(args, signal, _callId, round) {
        const [call] = validateReadOnlyToolCalls([{ id: `p${++requested}`, name: definition.name, args }]);
        const unlocked = (ids: Map<string, number>) => [...ids].flatMap(([id, approvedRound]) => approvedRound < round ? [id] : []);
        const preview = await prepareReadOnlyToolPreview([call], {
          ...options, signal, approved, recordIds: unlocked(recordIds), taskIds: unlocked(taskIds),
        });
        const data = preview.data[0];
        if (!data) throw Error("本机没有可用结果。");
        const isChart = data.tool === "get_current_context";
        const content = isChart ? clipChart(data.content) : data.content;
        return { label: data.label, content, accept: () => {
          approved.push({ ...data, content });
          if (isChart) remainingChartChars -= encodedToolContentLength(content);
          for (const id of preview.recordIds) if (!recordIds.has(id)) recordIds.set(id, round);
          for (const id of preview.taskIds) if (!taskIds.has(id)) taskIds.set(id, round);
        } };
      },
    }));

  if (scope === "analysis" && options.source.sourceEnabled && technique && hasLocalCalculationProvider()) {
    const catalog = new Map(SUPPORTED_TECHNIQUES.map(item => [item.key, item.name]));
    tools.push({
      name: "calculate_technique", label: "本机补算技法",
      description: "按当前挂载命盘和工作台参数在本机计算一项技法。技法键可用 list_techniques 查询。",
      parameters: { type: "object", properties: { key: { type: "string", enum: [...catalog.keys()] } }, required: ["key"], additionalProperties: false },
      async prepare(args, signal) {
        const key = (args as { key?: unknown } | null)?.key;
        if (typeof key !== "string" || !catalog.has(key)) throw Error("技法不可用。");
        if (!hasLocalCalculationProvider()) throw Error("本机补算需要设备内或回环计算服务。");
        if (!remainingChartChars) throw Error("本轮命盘与技法字符预算已用完。");
        const content = clipChart(await calculateTechnique(technique, key, signal));
        return { label: `本机补算 · ${catalog.get(key)}`, content,
          accept: () => { remainingChartChars -= encodedToolContentLength(content); } };
      },
    });
  }
  tools.push(...createV316PiTools(scope, options));
  tools.push(...createV317PageControlTools());
  return tools;
}
