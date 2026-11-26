import { directory } from "../catalog/modules.js";
import { civilWeekday, parseLocalDateOrNull } from "../catalog/input.js";
import { checkCancelled, ExternalError } from "./workflow.js";

const toolNames = ["list_techniques", "get_lunar_month", "get_reference", "browse_xuanshi"] as const;
type ToolName = typeof toolNames[number];
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const integer = (minimum: number, maximum: number) => ({ type: "integer", minimum, maximum });
const text = (maxLength: number) => ({ type: "string", maxLength, pattern: "^[^\\x00-\\x1f\\x7f]*$" });
const monthPattern = "^(?!0000)\\d{4}-(?:0[1-9]|1[0-2])$";
const clockZonePattern = "^(?:\\+(?:(?:0\\d|1[0-3]):[0-5]\\d|14:00)|-(?:(?:0\\d|1[01]):[0-5]\\d|12:00))$";
const longitudePattern = "^(?:[+-]?\\d{1,3}(?:\\.\\d+)?|\\d{1,3}[eEwW][0-5]?\\d)$";
const offset = integer(0, 1_000_000);
const page = { offset, maxChars: integer(500, 6000) };
const xuanshiLimit = integer(1, 200);
const moduleGroups = Array.from(new Set(directory().map(module => module.group)));

const xuanshiViews = {
  summary: { route: "/xuanshi/summary", filters: {} },
  dynasties: { route: "/xuanshi/dynasties", filters: {} },
  terms: { route: "/xuanshi/celestial-terms", filters: {} },
  facets: { route: "/xuanshi/facets", filters: { tradition: { type: "string", enum: ["zhengshi", "yezai"] } } },
  timeline: { route: "/xuanshi/timeline", filters: { macro: text(30), limit: xuanshiLimit } },
  decade_omens: { route: "/xuanshi/decade_omens", filters: {} },
  microchronology: { route: "/xuanshi/microchronology", filters: { history: text(30), omen: text(30), decade: integer(-3000, 3000), limit: xuanshiLimit } },
  daily: { route: "/xuanshi/daily", filters: { date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } } },
  map: { route: "/xuanshi/map", filters: { period: { type: "string", pattern: "^\\p{Script=Han}{1,12}$" }, limit: xuanshiLimit } },
  persons: { route: "/xuanshi/persons-graph", filters: { minWeight: integer(1, 50), limit: xuanshiLimit } },
} as const;
type XuanshiView = keyof typeof xuanshiViews;
type ReferencePath = "/calendar/month" | "/gua/desc" | "/common/pithy" | "/reference/java/common/gong12" |
  "/reference/java/common/gong12gods" | typeof xuanshiViews[XuanshiView]["route"];
export type ExternalReferenceTransport = (request: { path: ReferencePath; body: Record<string, unknown>; signal: AbortSignal }) =>
  Promise<{ status: number; body: unknown }>;
export const DEFAULT_EXTERNAL_CORE_URL = "http://127.0.0.1:8090";

export const PUBLIC_REFERENCE_TOOLS = [
  { name: toolNames[0], title: "按外部计算模块目录列出技法、可调用工具名和设置项数量", inputSchema:
    object({ query: text(40), group: { type: "string", enum: moduleGroups, description: "外部计算模块目录中的业务分组，和 get_module_catalog 返回的 group 一致" },
      offset, limit: integer(1, 60) }) },
  { name: toolNames[1], title: "查询指定公历月的逐日农历、干支、节气和朔望", inputSchema:
    object({ month: { type: "string", pattern: monthPattern }, zone: { type: "string", pattern: clockZonePattern, default: "+08:00" },
      lon: { type: "string", pattern: longitudePattern, maxLength: 12, default: "120e00" }, ...page }, ["month"]) },
  { name: toolNames[2], title: "读取八卦类象、十二串宫或八字规则参考表", inputSchema: { type: "object", oneOf: [
    object({ table: { const: "guasym" }, yao: { type: "string", pattern: "^[01]{6}$", description: "六位 0/1，初爻在前" }, ...page }, ["table", "yao"]),
    object({ table: { const: "cuangong12" }, char: { type: "string", pattern: "^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]$" }, ...page }, ["table"]),
    object({ table: { const: "pithy" }, ...page }, ["table"]),
  ] } },
  { name: toolNames[3], title: "浏览玄史目录、史料分面、时间轴、天象、地图和人物关系", inputSchema: { type: "object", oneOf:
    Object.entries(xuanshiViews).map(([view, entry]) => object({ view: { const: view }, ...entry.filters, ...page }, ["view"])) } },
].map(tool => ({ ...tool, method: "GET" as const, path: "" }));

export function isPublicReferenceTool(name: string): name is ToolName {
  return (toolNames as readonly string[]).includes(name);
}

export function createExternalReferenceTransport(raw: string): ExternalReferenceTransport {
  const base = new URL(raw);
  if (!["127.0.0.1", "[::1]"].includes(base.hostname) || base.protocol !== "http:" || base.username || base.password ||
      base.search || base.hash || !["/", "/api/v1", "/api/v1/"].includes(base.pathname))
    throw Error("本地历法及资料库地址应为回环 HTTP，路径可使用 /api/v1");
  return async ({ path, body, signal }) => {
    const response = await fetch(base.origin + "/api/v1" + path, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(body), redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
    return { status: response.status, body: await response.json() };
  };
}

function resultPage(fields: object, content: string, args: Record<string, unknown>) {
  const start = Math.min(typeof args.offset === "number" ? args.offset : 0, content.length);
  if (start > 0 && /[\uD800-\uDBFF]/.test(content[start - 1]!) && /[\uDC00-\uDFFF]/.test(content[start] ?? ""))
    throw new ExternalError(400, "INVALID_PARAMS", "分页位置落在字符中间，请使用返回的 nextOffset");
  let end = Math.min(start + (typeof args.maxChars === "number" ? args.maxChars : 6000), content.length);
  if (end > start && /[\uD800-\uDBFF]/.test(content[end - 1]!)) end--;
  return { ...fields, content: content.slice(start, end), totalChars: content.length, offset: start,
    nextOffset: end < content.length ? end : null, truncated: end < content.length };
}

function stringify(value: unknown) {
  return JSON.stringify(value, (key, item) => key === "body_html" ? undefined : item);
}

function techniqueDirectory(args: Record<string, unknown>) {
  const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
  const start = typeof args.offset === "number" ? args.offset : 0;
  const limit = typeof args.limit === "number" ? args.limit : 40;
  const matching = directory().filter(module =>
    (!args.group || module.group === args.group) && (!query || `${module.kind} ${module.label}`.toLowerCase().includes(query)));
  const items = matching.slice(start, start + limit).map(module => ({ key: module.kind, label: module.label, group: module.group,
    tool: `calculate_${module.kind.replaceAll("-", "_")}`, compute: "compute", settings: module.optionFields.length }));
  return { source: "外部计算模块目录", items, total: matching.length, offset: start, nextOffset: start + items.length < matching.length ? start + items.length : null };
}

function unavailable(message: string) { return new ExternalError(503, "REFERENCE_UNAVAILABLE", message); }

function validateLongitude(lon: string) {
  const direction = /^(\d+)[ew](\d+)$/i.exec(lon);
  return direction ? Number(direction[1]) + Number(direction[2]) / 60 <= 180 : Math.abs(Number(lon)) <= 180;
}

// Both local facades consume the same calendar inventory and normalize Java date labels.
function readCalendarMonthRows(result: Record<string, unknown>, month: string): Array<Record<string, unknown> & { date: string; dayOfWeek: number }> {
  if (!Array.isArray(result.days)) throw unavailable("本地月历未返回日期");
  const days = result.days.flatMap((row: unknown) => {
    if (!isObject(row) || typeof row.date !== "string") return [];
    const date = row.date.replace(/^\d{1,3}(?=-)/, year => year.padStart(4, "0"));
    if (!date.startsWith(month + "-") || parseLocalDateOrNull(date) === null) return [];
    const birth = typeof row.birth === "string" ? row.birth.replace(/^\d{1,3}(?=-)/, year => year.padStart(4, "0")) : row.birth;
    return [{ ...row, date, birth, dayOfWeek: civilWeekday(date) }];
  });
  const dates = Array.from({ length: 31 }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)
    .filter(date => parseLocalDateOrNull(date) !== null);
  if (!dates.length || days.length !== dates.length || days.some((row, index) => row.date !== dates[index]))
    throw unavailable("本地月历未返回完整的当月日期");
  return days;
}

// The eight standard line combinations from DoubleMeiyiGuaSym. Lines are ordered from bottom to top.
function derivedGuaNames(yao: string) {
  const indices = (order: number[]) => order.map(index => yao[index]).join("");
  return {
    本卦: yao,
    互卦: indices([1, 2, 3, 2, 3, 4]),
    上一爻互: indices([2, 3, 4, 3, 4, 5]),
    上二爻互: indices([1, 2, 3, 3, 4, 5]),
    下一爻互: indices([0, 1, 2, 2, 3, 4]),
    下二爻互: indices([0, 1, 2, 1, 2, 3]),
    错卦: yao.replace(/[01]/g, line => line === "0" ? "1" : "0"),
    综卦: indices([5, 4, 3, 2, 1, 0]),
  };
}

export function readExternalReferenceTool(name: ToolName, args: Record<string, unknown>, transport: ExternalReferenceTransport, signal: AbortSignal) {
  return readReferenceTool(name, args, transport, signal);
}

type ReferenceProtocol = {
  formatMonth(month: string, zone: string, lon: string, days: ReturnType<typeof readCalendarMonthRows>): string;
  projectPersons(value: unknown): unknown;
};

/** Headless and the account facade share source queries. Each projects its own protocol. */
export async function readReferenceTool(name: ToolName, args: Record<string, unknown>, transport: ExternalReferenceTransport, signal: AbortSignal,
  protocol?: ReferenceProtocol) {
  if (name === "list_techniques") return techniqueDirectory(args);
  const fetchFixed = async (path: ReferencePath, body: Record<string, unknown> = {}) => {
    const response = await transport({ path, body, signal }).catch(() => {
      checkCancelled(signal);
      throw unavailable("无法连接本地历法或资料库服务");
    });
    checkCancelled(signal);
    if (response.status === 429) throw new ExternalError(429, "REFERENCE_BUSY", "本地历法或资料库繁忙，请稍后重试");
    if (response.status !== 200) throw unavailable("本地历法或资料库暂不可用");
    return response.body;
  };
  const resultOf = async (path: ReferencePath, body?: Record<string, unknown>) => {
    const response = await fetchFixed(path, body);
    if (!isObject(response) || (response.ResultCode !== 0 && response.ResultCode !== "0") || !isObject(response.Result))
      throw unavailable("本地历法或参考表未返回可用结果");
    return response.Result;
  };
  if (name === "get_lunar_month") {
    const month = String(args.month);
    const zone = String(args.zone ?? "+08:00");
    const lon = String(args.lon ?? "120e00");
    if (!validateLongitude(lon)) throw new ExternalError(400, "INVALID_PARAMS", "经度须在 180°W 至 180°E 之间");
    const result = await resultOf("/calendar/month", { date: `${month}-01`, ad: 1, zone, lon });
    const days = readCalendarMonthRows(result, month);
    if (protocol) return resultPage({ month, days: days.length }, protocol.formatMonth(month, zone, lon, days), args);
    const fields = ["date", "dayOfWeek", "year", "month", "day", "leap", "dayGanZi", "jieqi", "jieqiTime", "moonTime", "birth"];
    const rows = days.map(day => Object.fromEntries(fields.filter(key => day[key] !== undefined).map(key => [key, day[key]])));
    return resultPage({ month, days: days.length, zone, lon, source: "calendar/month" }, stringify(rows), args);
  }
  if (name === "get_reference") {
    const table = args.table;
    let value: unknown;
    if (table === "guasym") {
      const variants = derivedGuaNames(String(args.yao));
      const result = await resultOf("/gua/desc", { name: Object.values(variants) });
      value = Object.fromEntries(Object.entries(variants).map(([label, key]) => [label, result[key] ?? null]));
    } else if (table === "cuangong12") {
      const [gods, one] = await Promise.all([resultOf("/reference/java/common/gong12gods"),
        args.char ? resultOf("/reference/java/common/gong12", { 干支: args.char }) : null]);
      if (!Array.isArray(gods.stars) || !Array.isArray(gods.starSu) || (one && !isObject(one.gong12)))
        throw unavailable("十二串宫参考表未返回宫神资料");
      value = { 宫神: gods.stars, 宫神释义: gods.starSu, 宫类释义: gods.starTypeSu, ...(one ? { [`查「${args.char}」`]: one.gong12 } : {}) };
    } else {
      const result = await resultOf("/common/pithy");
      if (!isObject(result.pithy)) throw unavailable("八字规则参考表未返回口诀");
      value = { 口诀: result.pithy };
    }
    return resultPage({ table, source: "本机参考表" }, stringify(value), args);
  }
  const view = args.view as XuanshiView;
  const payload: Record<string, unknown> = {};
  for (const key of ["history", "decade", "period", "macro", "limit"]) {
    if (protocol && !Object.hasOwn(xuanshiViews[view].filters, key)) continue;
    if (args[key] !== undefined) payload[key] = typeof args[key] === "string" ? args[key].trim() : args[key];
  }
  if (view === "facets") payload.tradition = args.tradition === "yezai" || (protocol && args.tradition === "野载") ? "野载" : "正史";
  if (view === "microchronology") { payload.limit ??= 80; if (typeof args.omen === "string") payload.omen_type = args.omen.trim(); }
  if (view === "timeline" && protocol) {
    if (!payload.macro) delete payload.limit;
    else payload.limit ??= 80;
  }
  if (view === "map" && protocol) delete payload.limit;
  if (view === "daily" && typeof args.date === "string") {
    if (parseLocalDateOrNull(args.date) === null) throw new ExternalError(400, "INVALID_PARAMS", "每日精选需要有效日期");
    payload.date_key = args.date;
  }
  if (view === "persons") { delete payload.limit; payload.top_n = args.limit ?? 80; payload.min_weight = args.minWeight ?? 3; }
  let value = await fetchFixed(xuanshiViews[view].route, payload);
  if (view === "map") {
    if (!isObject(value) || !Array.isArray(value.points)) throw unavailable("玄史地图未返回地点");
    const { points, total } = value;
    const limit = protocol ? points.length : Number(args.limit ?? 80);
    value = { period: args.period ?? "全部时期", total, places: points.filter(isObject).sort((a, b) => Number(b.count) - Number(a.count)).slice(0, limit)
      .map(({ modern, count, ancient_names, lng, lat }) => {
        const names: unknown[] = Array.isArray(ancient_names) ? ancient_names : [];
        return { place: modern, events: count, lng, lat, ancientNames: names.slice(0, 8),
          ...(names.length > 8 ? { ancientNameCount: names.length } : {}) };
      }) };
  }
  if (view === "persons" && protocol) value = protocol.projectPersons(value);
  if (view === "daily" && args.date && (!isObject(value) || value.date_key !== args.date)) value = { date: args.date, found: false };
  if (value === null && view === "daily") value = { found: false };
  if (!value || typeof value !== "object") throw unavailable("玄史资料库未返回可用数据");
  const content = protocol ? JSON.stringify(value, (key, item) => key === "body_html" ? undefined : item, 1) : stringify(value);
  return resultPage({ view, source: "本机玄史资料库" }, content, args);
}
