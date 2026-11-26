// Public query contracts from astro study UI's aiTools at Starque v3.15.0 (b4c252f0).
import { ExternalError } from "../../external/workflow.js";
import { readReferenceTool, type ExternalReferenceTransport } from "../../external/publicReferenceTools.js";
import { HeadlessError, type LocalTool, type ToolArgs, type ToolContext } from "../toolTypes.js";
import { HEADLESS_VERSION } from "../version.js";
import { listZeriSchemes } from "./zeriSchemes.js";

export { putZeriImport, ZERI_SCHEME_SCHOOLS } from "./zeriSchemes.js";

const text = { type: "string" } as const;
const integer = { type: "integer" } as const;
const bool = { type: "boolean" } as const;
const list = (items: ToolArgs = { type: "object" }) => ({ type: "array", items });
const object = (properties: ToolArgs = {}, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const output = (properties: ToolArgs, required: string[]) => ({ type: "object", properties, required });
const choice = (values: readonly string[]) => ({ ...text, enum: values });
const count = (minimum: number, maximum: number, defaultValue?: number) => ({
  ...integer, minimum, maximum, ...(defaultValue === undefined ? {} : { default: defaultValue }),
});
const isObject = (value: unknown): value is ToolArgs => value !== null && typeof value === "object" && !Array.isArray(value);
const plainText = (value: unknown) => typeof value === "string" ? value : "";
const maxPage = {
  maxChars: count(500, 60000, 12000),
  offset: count(0, 2_000_000),
};
const pageOutput = { offset: integer, nextOffset: { type: ["integer", "null"] }, totalChars: integer, truncated: bool, content: text };
const sourceKinds = ["record", "natal", "timepoint"];
const groups = ["chart", "case"];
const referenceTables = ["guasym", "cuangong12", "pithy"];
const gong12Chars = [..."子丑寅卯辰巳午未申酉戌亥甲乙丙丁戊己庚辛壬癸"];
const xuanshiViews = ["summary", "dynasties", "terms", "facets", "timeline", "decade_omens", "microchronology", "daily", "map", "persons"];
const xuanshiPeriods = [
  "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋", "十六国", "南朝", "北朝", "隋",
  "唐", "五代", "北宋", "南宋", "辽", "金", "西夏", "元", "明",
];

const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function formatMonth(month: string, zone: string, lon: string, days: Array<ToolArgs & { date: string; dayOfWeek: number }>): string {
  if (days.some(day => !plainText(day.day) || !plainText(day.dayGanZi)))
    throw new HeadlessError(503, "E_CAST_BACKEND_FAILED", "本地月历缺少农历日或日干支");
  const rows = days.map(day => {
    const lunar = day.dayInt === 1 ? `${day.leap ? "闰" : ""}${plainText(day.month)}${plainText(day.day)}` : plainText(day.day);
    const solarTerm = `${plainText(day.jieqi)} ${plainText(day.jieqiTime)}`.trim();
    const moon = day.moonTime ? `${day.dayInt === 1 ? "朔" : day.dayInt === 15 ? "望" : "月相"} ${plainText(day.moonTime)}`.trim() : "";
    return `| ${day.date.slice(-5)} | ${weekday[day.dayOfWeek] ?? ""} | ${lunar} | ${plainText(day.dayGanZi)} | ${[solarTerm, moon].filter(Boolean).join("；")} |`;
  });
  return [
    "[起盘信息]", `查询月份：${month}`, `时区：UTC${zone}`, `历算经度：${lon}`,
    "", "[当月月历]", "| 公历 | 星期 | 农历 | 日干支 | 节气/朔望 |", "| --- | --- | --- | --- | --- |",
    ...rows, "", "[方法说明]", "月干支：以当天正午12点是否已跨节气决定归属月。",
    "年柱口径：干支年以节气（立春）为界；农历年月日以朔望月与置闰为准，两者并列显示。",
    "节气时刻按历算时区显示，合朔时刻按北京时间显示；jdn 为对应儒略日数。",
  ].join("\n");
}

function projectPersons(value: unknown) {
  if (!isObject(value) || !Array.isArray(value.nodes) || !Array.isArray(value.edges ?? value.links))
    throw new HeadlessError(503, "E_CAST_BACKEND_FAILED", "玄史资料库未返回人物与关系");
  const edges = (value.edges ?? value.links) as unknown[];
  const weight = (item: ToolArgs) => typeof item.weight === "number" ? item.weight : 0;
  const byWeight = (a: ToolArgs, b: ToolArgs) => weight(b) - weight(a);
  const id = (endpoint: unknown) => isObject(endpoint) ? endpoint.id : endpoint;
  return {
    persons: value.nodes.filter(isObject).sort(byWeight).map(node => ({ name: node.id, weight: weight(node) })),
    relations: edges.filter(isObject).sort(byWeight).map(edge => ({ a: id(edge.source), b: id(edge.target), coOccurrence: weight(edge) })),
  };
}

async function readReference(name: "get_lunar_month" | "get_reference" | "browse_xuanshi", args: ToolArgs, ctx: ToolContext) {
  if (name === "get_reference" && args.table === "guasym" && typeof args.yao !== "string")
    throw new HeadlessError(400, "E_ARGS_INVALID", "八卦类象需要初爻在前的六位 0/1");
  const transport: ExternalReferenceTransport = async ({ path, body }) => ({ status: 200, body: await ctx.requestCore(`/api/v1${path}`, body) });
  // The desktop tools default to 12k chars; retain a continuation offset for headless.
  try {
    return await readReferenceTool(name, { maxChars: 12000, ...args }, transport, ctx.signal, { formatMonth, projectPersons });
  } catch (error) {
    if (error instanceof ExternalError) throw new HeadlessError(error.status,
      error.status === 400 ? "E_ARGS_INVALID" : "E_CAST_BACKEND_FAILED", error.message);
    throw error;
  }
}

const techniqueTool: LocalTool = {
  name: "list_techniques", title: "列出可以起盘或读取结果的技法",
  description: "列出 cast_technique 支持的技法、命盘或事盘类别、适用来源、是否现算和设置项数量。",
  inputSchema: object({ source: choice(sourceKinds), group: choice(groups), query: { ...text, maxLength: 40 } }),
  outputSchema: output({ total: integer, items: list(output({
    key: text, label: text, group: choice(groups), sources: list(choice(sourceKinds)), compute: choice(["compute", "stored"]), settings: integer, note: text,
  }, ["key", "label", "group", "sources", "compute"])) }, ["total", "items"]),
  run: async (args, ctx) => {
    const rows = ctx.techniques().flatMap(technique => {
      const { key, label, chart, case: caseRecord, compute, timepoint, requiresSaved, settings = 0 } = technique;
      const useTimepoint = timepoint === true && !requiresSaved && compute;
      const sources = [...(chart || caseRecord ? ["record"] : []), ...(chart && compute && !requiresSaved ? ["natal"] : []),
        ...(useTimepoint ? ["timepoint"] : [])];
      const group = chart ? "chart" : "case";
      const stored = requiresSaved || !compute;
      return sources.length ? [{ key, label, group, sources, compute: stored ? "stored" : "compute", settings,
        ...(stored ? { note: key === "relative" ? "只读已存合盘结果，现算请用 cast_relative。" : "读取已存档案的结果。" } : {}) }] : [];
    }).filter(row => (!args.source || row.sources.includes(String(args.source))) && (!args.group || row.group === args.group));
    const query = plainText(args.query).trim();
    if (!query || !rows.length) return { total: rows.length, items: rows };
    const texts = rows.map(row => `${row.key} ${row.label}`);
    const literal = texts.map(term => term.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    let matches = literal;
    if (/\p{Script=Han}/u.test(query) && literal.some(found => !found)) {
      const resolved = await ctx.web("scriptMatch", { texts, query }).catch(() => null);
      ctx.signal.throwIfAborted();
      if (Array.isArray(resolved) && resolved.length === rows.length && resolved.every(value => typeof value === "boolean"))
        matches = resolved.map((found, index) => found || literal[index] === true);
    }
    const items = rows.filter((_, index) => matches[index]);
    return { total: items.length, items };
  },
};

const sourceTools: LocalTool[] = [
  {
    name: "get_lunar_month", title: "读取指定公历月的农历月历", timeoutMs: 30_000,
    description: "查看逐日公历、星期、农历、日干支、节气和朔望。使用本地历法，内容较长时可传 offset 续读。",
    inputSchema: object({ month: { ...text, pattern: "^(?!0000)\\d{4}-(0[1-9]|1[0-2])$" },
      zone: { ...text, pattern: "^(?:\\+(?:(?:0\\d|1[0-3]):[0-5]\\d|14:00)|-(?:(?:0\\d|1[01]):[0-5]\\d|12:00))$", default: "+08:00" },
      lon: { ...text, pattern: "^(?:[+-]?\\d{1,3}(?:\\.\\d+)?|\\d{1,3}[eEwW][0-5]?\\d)$", maxLength: 12, default: "120e00" }, ...maxPage }, ["month"]),
    outputSchema: output({ month: text, days: integer, ...pageOutput }, ["month", "content"]),
    run: (args, ctx) => readReference("get_lunar_month", args, ctx),
  }, {
    name: "get_reference", title: "读取八卦类象、十二串宫或八字规则", timeoutMs: 30_000,
    description: "guasym 给初爻在前的六位 0/1，cuangong12 可附一个干或支，pithy 读取八字规则口诀。",
    inputSchema: object({ table: choice(referenceTables), yao: { ...text, pattern: "^[01]{6}$" }, char: choice(gong12Chars), ...maxPage }, ["table"]),
    outputSchema: output({ table: text, ...pageOutput }, ["table", "content"]),
    run: (args, ctx) => readReference("get_reference", args, ctx),
  }, {
    name: "browse_xuanshi", title: "浏览玄史目录和统计", timeoutMs: 30_000,
    description: "浏览馆藏总览、朝代、天象术语、分面、时间轴、十年天象、微年表、每日精选、地图和人物共现。",
    inputSchema: object({ view: choice(xuanshiViews), tradition: { ...text, maxLength: 30 },
      macro: { ...text, maxLength: 30 }, history: { ...text, maxLength: 30 }, omen: { ...text, maxLength: 30 },
      decade: count(-3000, 3000), date: { ...text, maxLength: 10, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      period: choice(xuanshiPeriods), minWeight: count(1, 50, 3), limit: count(1, 200, 80), ...maxPage }, ["view"]),
    outputSchema: output({ view: text, ...pageOutput }, ["view", "content", "truncated"]),
    run: (args, ctx) => readReference("browse_xuanshi", args, ctx),
  },
];

type Level = "ok" | "warn" | "bad";
type DiagnosticRow = { key: string; label: string; value: string; level: Level };
const diagnostic = (key: string, label: string, value: string, level: Level = "ok"): DiagnosticRow => ({ key, label, value, level });
const diagnostics: LocalTool = {
  name: "get_diagnostics", title: "读取无头服务诊断状态", timeoutMs: 20_000,
  description: "检查本机计算服务和无头数据存储，只返回状态与总数。",
  inputSchema: object(),
  outputSchema: output({ worst: choice(["ok", "warn", "bad"]), rows: list(), storage: list(), content: text }, ["worst", "rows", "storage", "content"]),
  run: async (_args, ctx) => {
    let backend: DiagnosticRow;
    let rustStorage: { name: string; ok: boolean; detail: string } | undefined;
    try {
      const health = await ctx.requestCore("/api/v1/health/ready");
      const value = isObject(health) ? health : {};
      backend = value.readiness === true ? diagnostic("backend", "本地计算服务", "就绪") : diagnostic("backend", "本地计算服务", "未就绪", "bad");
      if (value.storage === "ready" || value.storage === "degraded")
        rustStorage = { name: "Rust 存储", ok: value.storage === "ready", detail: value.storage === "ready" ? "就绪" : "不可用" };
    } catch {
      ctx.signal.throwIfAborted();
      backend = diagnostic("backend", "本地计算服务", "未就绪", "bad");
    }
    let database: DiagnosticRow;
    try {
      const records = ctx.store.list("records").length;
      const revisions = ctx.store.list("recordRevisions").length;
      const proposals = ctx.store.list("proposals").length;
      database = diagnostic("idb", "无头任务库", `档案 ${records}，有版本的档案 ${revisions}，提案 ${proposals}`);
    } catch {
      database = diagnostic("idb", "无头任务库", "不可用", "warn");
    }
    const switches = `目标任务${ctx.goalTasksEnabled ? "开启" : "关闭"}，调度${ctx.schedulerEnabled ? "开启" : "关闭"}`;
    const rows = [backend, diagnostic("desktop", "桌面桥", "无头模式"), diagnostic("mcp", "本机工具", "可用"),
      diagnostic("subswitches", "任务开关", switches), database];
    const storage = [{ name: "无头数据", ok: database.level === "ok", detail: database.level === "ok" ? "可读取" : "不可读取" }, ...(rustStorage ? [rustStorage] : [])];
    const worst = rows.some(row => row.level === "bad") ? "bad" : rows.some(row => row.level === "warn") || storage.some(row => !row.ok) ? "warn" : "ok";
    const content = ["星阙诊断（状态与计数）", ...rows.map(row => `[${row.level}] ${row.label}：${row.value}`),
      ...storage.map(row => `[${row.ok ? "ok" : "warn"}] 存储·${row.name}：${row.detail}`)].join("\n");
    return { worst, rows, storage, content };
  },
};

const releaseRepository = "Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows";
const latestRelease = `https://api.github.com/repos/${releaseRepository}/releases/latest`;
const versionPattern = /^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-(beta|rc)(?:\.(0|[1-9]\d{0,5}))?)?$/;
function parseVersion(value: string) {
  const match = versionPattern.exec(value);
  if (!match) return null;
  return { tag: value, version: value.replace(/^v/, ""), parts: [Number(match[1]), Number(match[2]), Number(match[3]),
    match[4] === "beta" ? 0 : match[4] === "rc" ? 1 : 2, Number(match[5] ?? 0)] };
}

function releaseIsNewer(current: number[], latest: number[]) {
  for (let index = 0; index < current.length; index++) {
    if (current[index] !== latest[index]) return current[index]! < latest[index]!;
  }
  return false;
}

function versionTool(fetchImpl: typeof fetch, currentVersion: string): LocalTool {
  return {
    name: "check_new_version", title: "查询官方发布版本", timeoutMs: 120_000, openWorld: true,
    description: "从官方 GitHub 发布接口读取最新公开发行版本，与本无头运行时的星阙兼容版本比较。只返回发布信息。",
    inputSchema: object(),
    outputSchema: output({ available: bool, currentVersion: text, latestVersion: text, runtimeNeedsUpdate: bool,
      notes: text, releaseUrl: text, updateMode: text, notifyOnly: bool }, ["available", "currentVersion", "latestVersion"]),
    run: async (_args, ctx) => {
      ctx.signal.throwIfAborted();
      const local = parseVersion(currentVersion);
      let release: unknown;
      try {
        const response = await fetchImpl(latestRelease, { method: "GET", redirect: "error",
          headers: { accept: "application/vnd.github+json", "user-agent": "Horosa-Headless" },
          signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(15_000)]) });
        if (!response.ok) throw Error("release unavailable");
        release = await response.json();
      } catch {
        ctx.signal.throwIfAborted();
        throw new HeadlessError(503, "E_CAST_BACKEND_FAILED", "官方发布信息暂不可用", { currentVersion });
      }
      const tag = isObject(release) ? parseVersion(plainText(release.tag_name)) : null;
      if (!local || !tag || !isObject(release)) throw new HeadlessError(503, "E_CAST_BACKEND_FAILED", "官方发布未提供可比较的版本", { currentVersion });
      const fullNotes = plainText(release.body);
      const notes = fullNotes.length > 2000 ? `${fullNotes.slice(0, 2000).replace(/[\uD800-\uDBFF]$/, "")}…` : fullNotes;
      return { available: releaseIsNewer(local.parts, tag.parts), currentVersion: local.version, latestVersion: tag.version,
        runtimeNeedsUpdate: false, notes, releaseUrl: `https://github.com/${releaseRepository}/releases/tag/${tag.tag}`, notifyOnly: true };
    },
  };
}

export function createReferenceTools({ fetchImpl = globalThis.fetch, currentVersion = HEADLESS_VERSION }: {
  fetchImpl?: typeof fetch; currentVersion?: string;
} = {}): LocalTool[] {
  return [techniqueTool, ...sourceTools, diagnostics, listZeriSchemes, versionTool(fetchImpl, currentVersion)];
}

export const referenceTools: LocalTool[] = createReferenceTools();
