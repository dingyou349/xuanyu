import { HeadlessError, type HeadlessTechnique, type ToolArgs } from "./toolTypes.js";

type ReadFaceOptions = {
  store: { read(collection: string, id: string): unknown; list(collection: string): readonly unknown[] };
  privateRead?: boolean;
  techniques?: readonly HeadlessTechnique[];
  listTools?(): readonly { name: string }[];
  web?(operation: "headlessBuiltinSkill" | "headlessHelp" | "scriptMatch", args: ToolArgs, signal: AbortSignal): Promise<unknown>;
  callTool?(name: "get_task" | "cast_technique", args: ToolArgs, signal: AbortSignal): Promise<unknown>;
  now?(): Date;
};

type Candidate = { id: string; label: string };
type Resource = { uri: string; name: string; description?: string; mimeType: string };
type PromptArgument = { name: string; description: string; required: boolean };
type Prompt = { name: string; description: string; arguments: PromptArgument[] };
type PromptResult = { description: string; messages: { role: "user"; content: { type: "text"; text: string } }[] };
type SkillArg = { name: string; label: string; defaultValue: string; year?: boolean };
type Skill = { id: string; name: string; description?: string; requires?: string; techniques: string[];
  args: SkillArg[]; prompt: string; schoolNote?: string; outputFormat?: string };

const guideName = "guide:horosa";
const techniqueUri = "horosa://techniques";
const pageSize = 100;
const resourceTemplates = [
  { kind: "chart", parameter: "cid", name: "命盘快照", description: "按编号读取本机命盘的排盘快照。" },
  { kind: "case", parameter: "cid", name: "事盘快照", description: "按编号读取本机事项的起课快照。" },
  { kind: "material", parameter: "id", name: "资料正文", description: "按编号读取本机资料正文。" },
  { kind: "task", parameter: "id", name: "后台任务", description: "按编号读取后台任务的状态、日志和结果。" },
  { kind: "help", parameter: "tab", name: "技法操作手册", description: "按页签键读取技法页面操作手册。" },
] as const;
type ResourceKind = typeof resourceTemplates[number]["kind"];
const templateUri = (template: typeof resourceTemplates[number]) => `horosa://${template.kind}/{${template.parameter}}`;
const resourceUri = (kind: ResourceKind, id: string) => `horosa://${kind}/${encodeURIComponent(id)}`;

// Public prompt recipes describe headless acquisition and point to the same calculation tools as the Web client.
const builtin: readonly Skill[] = [
  { id: "builtin:liunian", name: "流年", description: "用八字和紫微看指定年份", requires: "chart", techniques: ["bazi", "ziwei"],
    args: [{ name: "year", label: "年份", defaultValue: "今年", year: true }],
    prompt: "根据提供的八字与紫微流年资料，分析{{source}}在 {{year}} 年的走势并列明依据。" },
  { id: "builtin:hepan", name: "合盘", description: "同时参考两张命盘", requires: "two-charts", techniques: [],
    args: [{ name: "other", label: "对方", defaultValue: "" }],
    prompt: "对照{{source}}与{{other}}的命盘，分析两人的关系并分别列明依据。" },
  { id: "builtin:brief", name: "简报", description: "为命盘整理一页摘要", requires: "chart", techniques: ["bazi", "ziwei"],
    args: [], prompt: "用一页篇幅总结{{source}}命盘的要点。" },
];

function object(value: unknown): value is ToolArgs {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max = 10_000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function validId(id: string): boolean {
  return Boolean(id) && id.length <= 256 && !/[\u0000-\u001f\u007f/]/.test(id) && encodeURIComponentSafe(id);
}

function encodeURIComponentSafe(id: string): boolean {
  try { encodeURIComponent(id); return true; }
  catch { return false; }
}

function decodeResource(uri: unknown): { kind: ResourceKind; id: string } | null {
  if (typeof uri !== "string") return null;
  const match = /^horosa:\/\/([a-z]+)\/([^/]{1,3072})$/.exec(uri.trim());
  const kind = resourceTemplates.find(template => template.kind === match?.[1])?.kind;
  if (!match || !kind) return null;
  try {
    const id = decodeURIComponent(match[2]!);
    return validId(id) ? { kind, id } : null;
  } catch { return null; }
}

function paginate<T>(items: T[], cursor: unknown): { items: T[]; nextCursor?: string } {
  if (cursor === undefined || cursor === null || cursor === "") cursor = "o0";
  if (typeof cursor !== "string" || !/^o[0-9a-z]{1,10}$/.test(cursor)) throw new HeadlessError(400, "INVALID_PARAMS", "分页游标无效");
  const offset = Number.parseInt(cursor.slice(1), 36);
  const next = offset + pageSize;
  return { items: items.slice(offset, next), ...(next < items.length ? { nextCursor: "o" + next.toString(36) } : {}) };
}

function rank(rows: Candidate[], value: unknown, matches?: number[]) {
  const normalize = (input: string) => input.normalize("NFKC").trim().toLowerCase();
  const query = normalize(text(value, 256));
  const scanned = rows.flatMap((row, position) => {
    if (!query) return [{ ...row, score: 0, position }];
    const match = matches?.[position * 2] ?? normalize(row.label).indexOf(query);
    const idMatch = matches?.[position * 2 + 1] ?? normalize(row.id).indexOf(query);
    const score = match === 0 ? 3 : match > 0 ? 2 : idMatch >= 0 ? 1 : 0;
    return score > 0 ? [{ ...row, score, position }] : [];
  }).sort((a, b) => b.score - a.score || a.position - b.position);
  const values = scanned.slice(0, pageSize).map(row => row.id);
  return { completion: { values, total: scanned.length, hasMore: scanned.length > values.length } };
}

function arg(name: string, description: string, required = false): PromptArgument {
  return { name, description, required };
}

function message(description: string, content: string): PromptResult {
  return { description, messages: [{ role: "user", content: { type: "text", text: content } }] };
}

function datedArgument(value: string, now: Date, year: boolean) {
  if (value === "今天") {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
  if (value === "今年" || value === "明年") return String(now.getFullYear() + (value === "明年" ? 1 : 0));
  if (!year) return value;
  const phrase = value.replace(/\s+/g, "");
  const relative = new Map([["今年", 0], ["明年", 1], ["后年", 2], ["大后年", 3], ["去年", -1], ["前年", -2], ["大前年", -3]]).get(phrase);
  if (relative !== undefined) return String(now.getFullYear() + relative);
  const compact = phrase.replace(/年$/, "");
  if (/^\d{1,4}$/.test(compact)) return String(Number(compact));
  const bc = /^(?:公元)?前(\d{1,4})$/.exec(compact);
  if (bc) return "公元前" + Number(bc[1]);
  const digits = [...compact.replaceAll("零", "〇")].map(char => "〇一二三四五六七八九".indexOf(char));
  return digits.length === 4 && digits.every(value => value >= 0) ? String(Number(digits.join(""))) : value;
}

function savedSkill(raw: ToolArgs | undefined): Skill | null {
  if (!object(raw) || raw.deletedAt != null || !object(raw.skill)) return null;
  const id = text(raw.id, 257);
  if (!validId(id) || id.startsWith("builtin:")) return null;
  const skill = raw.skill;
  const args = Array.isArray(skill.argsSpec) ? skill.argsSpec.flatMap((entry): SkillArg[] => {
    if (!object(entry)) return [];
    const name = text(entry.name, 60);
    if (!/^[A-Za-z0-9_一-龥]+$/.test(name) || ["cid", "otherCid", "source", "constructor", "__proto__", "prototype"].includes(name)) return [];
    return [{ name, label: text(entry.label, 40) || name, defaultValue: text(entry.default, 200), year: entry.type === "year" || name === "year" }];
  }).slice(0, 6) : [];
  const prompt = text(skill.promptTemplate, 6000);
  if (!prompt) return null;
  return { id, name: text(raw.name, 120) || id, description: text(skill.description, 200), requires: text(skill.requires, 20),
    techniques: Array.isArray(skill.techniqueKeys) ? skill.techniqueKeys.map(key => text(key, 80)).filter(Boolean).slice(0, 12) : [], args, prompt,
    schoolNote: text(skill.schoolNote, 1000), outputFormat: text(skill.outputFormat, 1000) };
}

export function createHeadlessReadFace(options: ReadFaceOptions) {
  const { store, callTool, web, privateRead = false, techniques = [] } = options;
  const techniqueOf = (key: string) => techniques.find(item => item.key === key);
  const tools = () => new Set(options.listTools?.().map(item => item.name) ?? ["cast_technique", "list_techniques", "get_task"]);
  const allowedKind = (kind: ResourceKind) => kind === "help" ? Boolean(web) : privateRead && (
    kind === "material" || Boolean(callTool && tools().has(kind === "task" ? "get_task" : "cast_technique")));
  const makeSignal = (signal?: AbortSignal) => signal ?? AbortSignal.timeout(30_000);
  const liveRow = (row: unknown, collection: string): row is ToolArgs =>
    object(row) && row.deletedAt == null && (collection !== "records" || row.archived !== true);

  function rows(collection: string): ToolArgs[] {
    if (!privateRead) return [];
    return store.list(collection).filter(row => liveRow(row, collection)).filter(row => typeof row.id === "string" && validId(row.id));
  }

  function named(collection: string, id: string) {
    if (!privateRead || !validId(id)) return undefined;
    const row = store.read(collection, id);
    return liveRow(row, collection) ? row : undefined;
  }

  function privateRows(kind: Exclude<ResourceKind, "help">): Candidate[] {
    if (!allowedKind(kind)) return [];
    const record = kind === "chart" || kind === "case";
    const collection = record ? "records" : kind === "task" ? "tasks" : "materials";
    const timestamp = (value: unknown) => typeof value === "number" ? value : Date.parse(text(value)) || 0;
    const selected = rows(collection).filter(row => !record || row.kind === kind)
      .sort((a, b) => timestamp(b.updatedAt ?? b.createdAt) - timestamp(a.updatedAt ?? a.createdAt));
    return (kind === "task" ? selected.slice(0, 200) : selected).map(row => {
      const id = row.id as string;
      return { id, label: text(kind === "material" ? row.name : row.title, 150) || id };
    });
  }

  async function helpRows(signal?: AbortSignal): Promise<Candidate[]> {
    if (!web) return [];
    try {
      const value = await web("headlessHelp", {}, makeSignal(signal));
      return object(value) && Array.isArray(value.items) ? value.items.flatMap((item): Candidate[] => {
        if (!object(item) || typeof item.tab !== "string" || !validId(item.tab)) return [];
        return [{ id: item.tab, label: text(item.title, 100).replace(/\s*[·・]\s*操作手册\s*$/, "") || item.tab }];
      }) : [];
    } catch { signal?.throwIfAborted(); return []; }
  }

  const getSkill = (id: string) => builtin.find(skill => skill.id === id) ?? savedSkill(named("bundles", id));

  function guide() {
    const visible = tools();
    const lines = ["【玄语 Horosa 使用指南】", "通过 tools/list 查看本机已开放的工具与参数。使用 resources/templates/list 查资源模版。"];
    if (visible.has("cast_technique")) lines.push("起盘使用 cast_technique，输入技法及来源。临时出生信息用 natal，临时起课时间用 timepoint。技法键见 technique 提示，长正文可用 sections 选段。");
    if (privateRead && visible.has("list_records")) lines.push("用 list_records 查询已授权档案，用返回的 cid 作为 record 来源。");
    if (visible.has("cast_relative")) lines.push("已有双方资料时，可用 cast_relative 取合盘结果。");
    if (visible.has("search_rizi")) lines.push("按事项找吉日可用 search_rizi。");
    if (visible.has("scan_election_moments")) lines.push("择时扫描见 scan_election_moments 的工具说明。");
    if (visible.has("search_election")) lines.push("择日可用 search_election，按时间、地点和条件筛选。");
    if (visible.has("run_analysis")) lines.push("run_analysis 用本机已配置的模型，依据计算内容和明确的问题进行分析。");
    if (privateRead && visible.has("get_task")) lines.push("查询后台任务详情用 get_task，或读取 horosa://task/<id>。");
    if (web) lines.push("操作手册可读 horosa://help/<页签键>，实际页签见 resources/list。");
    lines.push("回答时引用快照实际给出的盘面依据，并使用正文标注的时间基准。需要人工确认的操作由本机操作员处理。");
    return lines.join("\n\n");
  }

  function listPrompts(cursor?: unknown) {
    const result: Prompt[] = [{ name: guideName, description: "玄语工具、资源和典型流程指南", arguments: [] }, {
      name: "technique", description: "按技法键查看如何起盘及引用快照", arguments: [arg("technique", "技法键，可补全", true),
        arg("cid", "已授权档案编号"), arg("question", "需要分析的问题")],
    }];
    for (const item of rows("templates")) result.push({ name: "tpl:" + item.id,
      description: "用户模版 · " + (text(item.name, 120) || item.id), arguments: [arg("question", "需要分析的问题")] });
    const skills = [...builtin, ...rows("bundles").map(savedSkill).filter(skill => skill !== null)];
    for (const skill of skills) {
      result.push({ name: "skill:" + skill.id, description: "技能包 · " + skill.name + (skill.description ? " · " + skill.description : ""),
        arguments: [arg("cid", "主命盘编号"), ...(skill.requires === "two-charts" ? [arg("otherCid", "对方命盘编号")] : []),
          ...skill.args.map(item => arg(item.name, item.label + (item.defaultValue ? "，默认" + item.defaultValue : "")))],
      });
    }
    const { items, nextCursor } = paginate(result, cursor);
    return { prompts: items, ...(nextCursor ? { nextCursor } : {}) };
  }

  async function getPrompt(rawName: unknown, args?: unknown, signal?: AbortSignal): Promise<PromptResult | null> {
    const name = text(rawName, 261);
    const input = object(args) ? args : {};
    const question = text(input.question, 6000);
    if (name === guideName) return message("玄语使用指南", guide());
    if (name === "technique" || name.startsWith("technique:")) {
      const technique = techniqueOf(name === "technique" ? text(input.technique, 80) : name.slice("technique:".length));
      if (!technique) return null;
      const lines = [`【${technique.label} · ${technique.key}】`];
      const cid = text(input.cid, 256);
      if (tools().has("cast_technique")) {
        if (privateRead && cid) lines.push(`使用 cast_technique({technique:${JSON.stringify(technique.key)}, source:{kind:"record", cid:${JSON.stringify(cid)}}}) 读取计算快照。`);
        else {
          const sources = [technique.chart && technique.compute ? "natal 出生资料" : "", technique.timepoint ? "timepoint 起课时间" : ""].filter(Boolean);
          if (sources.length) lines.push(`使用 cast_technique，technique 为 ${technique.key}，source 可选${sources.join("或")}。`);
          if (privateRead && tools().has("list_records")) lines.push("需要档案来源时，用 list_records 查询 cid。");
        }
        lines.push("全文较长时可用 sections 选择段落。结论应引用快照中的干支、宫位、星曜等依据，并遵循正文注明的时间基准。");
      }
      if (question) lines.push("【本次问题】" + question);
      return message(technique.label + " 提示卡", lines.join("\n\n"));
    }
    if (name.startsWith("tpl:")) {
      const id = name.slice(4);
      const template = named("templates", id);
      if (!template) return null;
      const title = text(template.name, 120) || id;
      const body = [text(template.instructionText || template.content),
        template.format === "json" && text(template.jsonSchema) ? "JSON Schema：\n" + text(template.jsonSchema) : ""].filter(Boolean);
      return message("用户模版 " + title, [`【用户模版·${title}】`, ...body, question ? "【本次问题】" + question : ""].filter(Boolean).join("\n\n"));
    }
    if (!name.startsWith("skill:")) return null;
    const skill = getSkill(name.slice(6));
    if (!skill) return null;
    const recordLabel = (value: unknown) => {
      const row = named("records", text(value, 257));
      return row?.kind === "chart" ? text(row.title, 120) : "";
    };
    const now = options.now?.() ?? new Date();
    const variables = new Map(skill.args.map(item => [item.name, datedArgument(text(input[item.name], 6000) || item.defaultValue, now, item.year === true)]));
    variables.set("source", recordLabel(input.cid) || "主命盘");
    variables.set("other", recordLabel(input.otherCid) || variables.get("other") || "对方命盘");
    let requested = skill.prompt.replace(/\{\{\s*([A-Za-z0-9_一-龥]+)\s*\}\}/g, (_, variable: string) => variables.get(variable) ?? "");
    let outputFormat = skill.outputFormat;
    if (web && skill.id.startsWith("builtin:")) {
      try {
        const current = await web("headlessBuiltinSkill", { id: skill.id, source: variables.get("source"),
          other: variables.get("other"), year: variables.get("year") }, makeSignal(signal));
        if (object(current) && typeof current.prompt === "string" && current.prompt) {
          requested = current.prompt;
          outputFormat = typeof current.outputFormat === "string" ? current.outputFormat : undefined;
        }
      } catch { signal?.throwIfAborted(); }
    }
    const lines = [`【技能包·${skill.name}】${skill.description ?? ""}`];
    const keys = skill.techniques.map(key => techniqueOf(key)?.label).filter(Boolean);
    const visible = tools();
    if (skill.requires === "two-charts" && visible.has("cast_relative")) lines.push("双方资料齐备时用 cast_relative 取合盘结果。");
    if (visible.has("cast_technique")) lines.push("先用 cast_technique 取计算依据" + (keys.length ? "，技法为 " + keys.join("、") : "") + "。");
    if (skill.schoolNote) lines.push("【口径】" + skill.schoolNote);
    if (outputFormat) lines.push("【输出格式】" + outputFormat);
    lines.push("【本次问题】" + requested);
    return message("技能包 " + skill.name, lines.join("\n\n"));
  }

  async function listResources(cursor?: unknown, signal?: AbortSignal) {
    const items: Resource[] = [{ uri: techniqueUri, name: "技法目录", mimeType: "application/json" }];
    for (const template of resourceTemplates) {
      const rows = template.kind === "help" ? await helpRows(signal) : privateRows(template.kind);
      for (const row of (template.kind === "task" ? rows.slice(0, 50) : rows)) {
        items.push({ uri: resourceUri(template.kind, row.id), name: `${template.name} · ${row.label}`, mimeType: "text/plain" });
      }
    }
    const { items: resources, nextCursor } = paginate(items, cursor);
    return { resources, ...(nextCursor ? { nextCursor } : {}) };
  }

  async function readResource(uri: unknown, signal?: AbortSignal) {
    if (uri === techniqueUri) return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(techniques) }] };
    const item = decodeResource(uri);
    if (!item || !allowedKind(item.kind)) return null;
    const { id, kind } = item;
    const requestSignal = makeSignal(signal);
    requestSignal.throwIfAborted();
    let content = "";
    if (kind === "help") {
      const result = await web?.("headlessHelp", { tab: id }, requestSignal);
      content = object(result) && typeof result.text === "string" ? result.text : "";
    } else if (kind === "task") {
      const result = await callTool?.("get_task", { taskId: id, logLines: 50, resultChars: 20_000 }, requestSignal);
      if (object(result)) content = ["【后台任务】" + (text(result.title) || id), [text(result.kind), text(result.status),
        typeof result.progress === "number" ? `${result.progress}%` : ""].filter(Boolean).join(" · "),
        ...(Array.isArray(result.log) && result.log.length ? ["【日志】\n" + result.log.map(entry => text(entry)).join("\n")] : []),
        text(result.result, 21_000) ? "【结果】\n" + text(result.result, 21_000) : ""].filter(Boolean).join("\n\n");
    } else if (kind === "material") {
      const row = named("materials", id);
      const body = text(row?.extractedText || row?.content, 100_000);
      if (body) content = `【资料】${text(row?.name, 150) || id}\n\n${body}`;
    } else {
      const row = named("records", id);
      if (row?.kind !== kind) return null;
      const payload = object(row.payload) ? row.payload : {};
      const preferred = kind === "case" ? text(row.caseType ?? payload.caseType ?? payload.kind, 80) : text(payload.technique, 80);
      const eligible = techniques.filter(technique => kind === "case" ? technique.case : technique.chart && technique.compute && !technique.requiresSaved);
      const selected = eligible.find(technique => technique.key === preferred || (preferred === "dunjia" && technique.key === "qimen")) ??
        (kind === "chart" ? eligible.find(technique => technique.key === "bazi") ?? eligible[0] : undefined);
      if (!selected) return null;
      const result = await callTool?.("cast_technique", { technique: selected.key, source: { kind: "record", cid: id }, maxChars: 60_000 }, requestSignal);
      if (object(result)) content = text(result.content, 65_000);
    }
    requestSignal.throwIfAborted();
    return content ? { contents: [{ uri: resourceUri(kind, id), mimeType: "text/plain", text: content }] } : null;
  }

  async function complete(ref: unknown, argument: unknown, context?: unknown, signal?: AbortSignal) {
    if (!object(ref) || !object(argument) || typeof argument.name !== "string" || typeof argument.value !== "string") return null;
    const key = argument.name;
    let choices: Candidate[] = [];
    if (ref.type === "ref/resource") {
      const template = resourceTemplates.find(item => templateUri(item) === ref.uri);
      if (!template) return null;
      if (key === template.parameter && allowedKind(template.kind)) choices = template.kind === "help" ? await helpRows(signal) : privateRows(template.kind);
    } else if (ref.type === "ref/prompt") {
      const name = text(ref.name, 261);
      const contextArgs = object(context) && object(context.arguments) ? context.arguments : {};
      if (name === "technique" || name.startsWith("technique:")) {
        const technique = techniqueOf(name === "technique" ? text(contextArgs.technique, 80) : name.slice(10));
        if (name !== "technique" && !technique) return null;
        if (name === "technique" && key === "technique") choices = techniques.map(item => ({ id: item.key, label: item.label }));
        else if (key === "cid" && privateRead) {
          if (!technique || technique.chart) choices.push(...privateRows("chart"));
          if (!technique || technique.case) choices.push(...privateRows("case"));
        }
      } else if (name.startsWith("skill:")) {
        const skill = getSkill(name.slice(6));
        if (!skill) return null;
        if (key === "cid" || (key === "otherCid" && skill.requires === "two-charts")) choices = privateRows("chart");
      } else if (name.startsWith("tpl:")) {
        if (!named("templates", name.slice(4))) return null;
      } else if (name !== guideName) return null;
    } else return null;
    const query = text(argument.value, 256).normalize("NFKC");
    if (web && choices.length && /\p{Script=Han}/u.test(query)) {
      try {
        const texts = choices.flatMap(item => [item.label.normalize("NFKC"), item.id.normalize("NFKC")]);
        const positions = await web("scriptMatch", { texts, query, positions: true }, makeSignal(signal));
        if (Array.isArray(positions) && positions.length === texts.length && positions.every(value => Number.isInteger(value))) return rank(choices, query, positions);
      } catch { signal?.throwIfAborted(); }
    }
    return rank(choices, query);
  }

  return { listResources, readResource, listPrompts, getPrompt, complete, listResourceTemplates: () => ({
    resourceTemplates: resourceTemplates.filter(template => allowedKind(template.kind)).map(({ kind, parameter, ...template }) =>
      ({ ...template, uriTemplate: `horosa://${kind}/{${parameter}}`, mimeType: "text/plain" })),
  }) };
}
