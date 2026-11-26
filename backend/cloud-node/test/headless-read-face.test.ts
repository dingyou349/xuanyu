import { describe, expect, it, vi } from "vitest";
import { createHeadlessReadFace } from "../src/headless/readFace.js";
import type { HeadlessTechnique, ToolArgs } from "../src/headless/toolTypes.js";

const techniques: HeadlessTechnique[] = [
  { key: "bazi", label: "八字", chart: true, case: false, compute: true },
  { key: "ziwei", label: "紫微斗数", chart: true, case: false, compute: true },
  { key: "liureng", label: "大六壬", chart: false, case: true, compute: true },
];
const rows: Record<string, ToolArgs[]> = {
  records: [
    { id: "local-a", title: "章三", kind: "chart", updatedAt: 8, payload: { secret: "raw-private-payload" } },
    { id: "local-b", title: "杨章", kind: "chart", updatedAt: 9 },
    { id: "local-trash", title: "章三已删除", kind: "chart", deletedAt: 10 },
    { id: "local-archive", title: "章三已归档", kind: "chart", archived: true },
    { id: "local-case", title: "章三的出行", kind: "case", caseType: "liureng" },
  ],
  tasks: [{ id: "task-a", title: "章三流年任务", kind: "goal", status: "done", updatedAt: "2026-01-01" }],
  materials: [{ id: "material-1", name: "摘记", extractedText: "资料正文" }],
  bundles: [{ id: "skill-a", name: "季度报告", skill: { version: 1, techniqueKeys: ["bazi"], requires: "chart", triggers: ["季报"],
    promptTemplate: "请给{{source}}写{{period}}的季报{{constructor}}", argsSpec: [{ name: "period", label: "期间", default: "本季" }],
    schoolNote: "子平", outputFormat: "三条要点" } }],
  templates: [{ id: "template-a", name: "结构化报告", format: "json", instructionText: "概览", jsonSchema: '{"type":"object"}' }],
};

function fixture(privateRead: boolean, data = rows) {
  const read = vi.fn(<T,>(collection: string, id: string) => data[collection]?.find(row => row.id === id) as T | undefined);
  const list = vi.fn(<T,>(collection: string) => (data[collection] ?? []) as T[]);
  const web = vi.fn(async (operation: string, args: ToolArgs) => {
    if (operation === "scriptMatch" && Array.isArray(args.texts)) {
      return args.texts.map(label => String(label).indexOf(String(args.query).replace("後臺", "后台").replace("流年任務", "流年任务")));
    }
    if (operation === "headlessBuiltinSkill") {
      return args.id === "builtin:liunian" ? { prompt: `共用流年指令 ${args.source} ${args.year} 年`, outputFormat: "共用格式" } : null;
    }
    return args.tab === undefined ? { items: [{ tab: "bazi", title: "八字 · 操作手册" }] }
      : args.tab === "bazi" ? { title: "八字 · 操作手册", text: "八字 · 操作手册\n\n## 起盘参数\n## 批注" } : null;
  });
  const callTool = vi.fn(async (name: string, args: ToolArgs) => name === "get_task" ? {
    title: "章三流年任务", kind: "goal", status: "done", progress: 100, log: ["t1 开始"], result: "推算结论",
  } : { content: `【${args.technique}】计算快照` });
  const listTools = () => ["cast_technique", "list_techniques", "get_task", "list_records"].map(name => ({ name }));
  const face = createHeadlessReadFace({ store: { read, list }, privateRead, techniques, listTools, web, callTool,
    now: () => new Date("2026-07-01T12:00:00Z") });
  return { face, read, list, callTool, web };
}

const textOf = (prompt: { messages: { content: { text: string } }[] } | null) => prompt?.messages[0]?.content.text;

describe("headless resource, prompt and completion adapters", () => {
  it("publishes the guide and built-in prompts with accurately scoped instructions", async () => {
    const { face } = fixture(false);
    const page = await face.listPrompts();
    expect(page.prompts.map(prompt => prompt.name)).toEqual([
      "guide:horosa", "technique", "skill:builtin:liunian", "skill:builtin:hepan", "skill:builtin:brief",
    ]);
    expect(page.prompts[2]?.arguments.map(argument => argument.name)).toEqual(["cid", "year"]);
    expect(textOf(await face.getPrompt("guide:horosa"))).toContain("cast_technique");
    expect(textOf(await face.getPrompt("guide:horosa"))).not.toContain("read_current_page");
    expect(textOf(await face.getPrompt("technique:bazi", { question: "具体问题" }))).toContain("具体问题");
    expect(textOf(await face.getPrompt("skill:builtin:liunian", { cid: "local-a", year: "二〇二七年" }))).toContain("2027 年");
  });

  it("never consults private tables or executable reads when privateRead is disabled", async () => {
    const { face, list, read, callTool } = fixture(false);
    expect((await face.listResourceTemplates()).resourceTemplates.map(item => item.uriTemplate)).toEqual(["horosa://help/{tab}"]);
    expect((await face.listResources()).resources.map(item => item.uri)).toEqual(["horosa://techniques", "horosa://help/bazi"]);
    expect(await face.readResource("horosa://task/task-a")).toBeNull();
    expect(await face.readResource("horosa://chart/local-a")).toBeNull();
    expect(await face.getPrompt("skill:skill-a", {})).toBeNull();
    expect(await face.getPrompt("tpl:template-a", {})).toBeNull();
    expect(textOf(await face.getPrompt("skill:builtin:liunian", { cid: "local-a" }))).not.toContain("章三");
    expect(await face.complete({ type: "ref/prompt", name: "skill:builtin:liunian" }, { name: "cid", value: "章" }))
      .toEqual({ completion: { values: [], total: 0, hasMore: false } });
    expect(list).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(callTool).not.toHaveBeenCalled();
  });

  it("shares the main command prompt and resolves relative year arguments", async () => {
    const { face, web } = fixture(true);
    const skill = textOf(await face.getPrompt("skill:builtin:liunian", { cid: "local-a", year: "后年" }));
    expect(skill).toContain("共用流年指令 章三 2028 年");
    expect(skill).toContain("共用格式");
    expect(web).toHaveBeenCalledWith("headlessBuiltinSkill", { id: "builtin:liunian", source: "章三", other: "对方命盘", year: "2028" }, expect.any(AbortSignal));
  });

  it("looks up accepted skill and template prompts with safe named interpolation", async () => {
    const { face } = fixture(true);
    const names = (await face.listPrompts()).prompts.map(prompt => prompt.name);
    expect(names).toContain("skill:skill-a");
    const skill = textOf(await face.getPrompt("skill:skill-a", { cid: "local-a" }));
    expect(skill).toContain("请给章三写本季的季报");
    expect(skill).toContain("子平");
    expect(skill).toContain("三条要点");
    expect(skill).not.toContain("Object()");
    const tpl = textOf(await face.getPrompt("tpl:template-a", { question: "检验" }));
    expect(tpl).toContain('JSON Schema：\n{"type":"object"}');
    expect(tpl).toContain("检验");
    expect(await face.getPrompt("skill:missing", {})).toBeNull();
  });

  it("retrieves help, task details and computed record content through their owners", async () => {
    const { face, callTool, web } = fixture(true);
    expect((await face.listResourceTemplates()).resourceTemplates.map(item => item.uriTemplate)).toEqual([
      "horosa://chart/{cid}", "horosa://case/{cid}", "horosa://material/{id}", "horosa://task/{id}", "horosa://help/{tab}",
    ]);
    expect((await face.readResource("horosa://help/bazi"))?.contents[0]?.text).toContain("## 起盘参数");
    expect(web).toHaveBeenCalledWith("headlessHelp", { tab: "bazi" }, expect.any(AbortSignal));
    expect((await face.readResource("horosa://task/task-a"))?.contents[0]?.text).toMatch(/t1 开始[\s\S]*推算结论/u);
    expect(callTool).toHaveBeenCalledWith("get_task", { taskId: "task-a", logLines: 50, resultChars: 20_000 }, expect.any(AbortSignal));
    expect((await face.readResource("horosa://material/material-1"))?.contents[0]?.text).toContain("资料正文");
    const record = (await face.readResource("horosa://chart/local-a"))?.contents[0]?.text;
    expect(record).toContain("【bazi】计算快照");
    expect(record).not.toContain("raw-private-payload");
    expect(await face.readResource("horosa://chart/local-trash")).toBeNull();
    expect(await face.readResource("horosa://chart/local-archive")).toBeNull();
    expect(await face.readResource("horosa://help/%zz")).toBeNull();
    expect(await face.readResource("horosa://case/local-a")).toBeNull();
  });

  it("uses bounded cursor pages and ranks only live candidates appropriate to the argument", async () => {
    const data = { ...rows, templates: Array.from({ length: 103 }, (_, i) => ({ id: `tpl-${i}`, name: `${i}`, content: "输出" })) };
    const { face } = fixture(true, data);
    const page = await face.listPrompts();
    expect(page.prompts).toHaveLength(100);
    expect(page.nextCursor).toBe("o2s");
    expect((await face.listPrompts(page.nextCursor)).prompts).toHaveLength(9);
    await expect(Promise.resolve().then(() => face.listPrompts("invalid"))).rejects.toMatchObject({ code: "INVALID_PARAMS" });
    expect(await face.complete({ type: "ref/prompt", name: "technique" }, { name: "cid", value: "章" }, { arguments: { technique: "bazi" } }))
      .toEqual({ completion: { values: ["local-a", "local-b"], total: 2, hasMore: false } });
    expect(await face.complete({ type: "ref/resource", uri: "horosa://help/{tab}" }, { name: "tab", value: "八字" }))
      .toEqual({ completion: { values: ["bazi"], total: 1, hasMore: false } });
    expect(await face.complete({ type: "ref/resource", uri: "horosa://task/{id}" }, { name: "id", value: "流年任務" }))
      .toEqual({ completion: { values: ["task-a"], total: 1, hasMore: false } });
    expect(await face.complete({ type: "ref/prompt", name: "unknown" }, { name: "cid", value: "章" })).toBeNull();
  });
});
