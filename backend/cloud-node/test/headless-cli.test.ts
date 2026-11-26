import { appendFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runHeadlessCli } from "../src/headless/cli.js";
import { compileClaim } from "../src/headless/verifyKernel.js";

type CliOptions = NonNullable<Parameters<typeof runHeadlessCli>[1]>;
const output = (data: unknown) => Response.json({ ok: true, data, text: JSON.stringify({ ok: true, data }) });
const env = { HOROSA_HEADLESS_TOKEN: "synthetic-tool-token" };
const temporaryDirectories: string[] = [];

async function directory() {
  const path = await mkdtemp(join(tmpdir(), "horosa-headless-cli-"));
  temporaryDirectories.push(path);
  return path;
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

async function execute(args: string[], options: CliOptions = {}) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runHeadlessCli(args, {
    env, ...options, write: line => stdout.push(line), writeError: line => stderr.push(line),
  });
  return { code, stdout, stderr };
}

describe("StarQue v3.15 headless commands", () => {
  it("parses JSON, string and typed arguments and emits one data-only line", async () => {
    const request = vi.fn(async (_url: string, init: RequestInit) => output(JSON.parse(String(init.body))));
    const result = await execute(["call", "list_techniques", '{"source":"record"}', "query=奇门", "limit:=3", "--data"], { request });
    expect(result).toEqual({ code: 0, stdout: ['{"source":"record","query":"奇门","limit":3}'], stderr: [] });
    expect(request.mock.calls[0]?.[0]).toBe("http://127.0.0.1:39981/api/v1/tools/list_techniques?text=0");
  });

  it("decodes fragmented event streams and keeps progress out of data output", async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) => {
      const encoder = new TextEncoder();
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('event: progress\r'));
          controller.enqueue(encoder.encode('\ndata: {"progress":1,"total":2,"message":"读取资料"}\r\n\r'));
          controller.enqueue(encoder.encode('\nevent: result\r\ndata: {"ok":true,"data":{"items":[1]}}\r\n\r\n'));
          controller.close();
        },
      }), { headers: { "content-type": "text/event-stream" } });
    });
    const result = await execute(["call", "list_techniques", "--data", "--progress", "--timeout", "180", "--idempotency-key", " replay-1 "], { request });
    expect(result.code).toBe(0);
    expect(result.stdout).toEqual(['{"items":[1]}']);
    expect(result.stderr.join("\n")).toContain("读取资料");
    const headers = new Headers(request.mock.calls[0]?.[1].headers);
    expect(headers.get("x-horosa-timeout-ms")).toBe("180000");
    expect(headers.get("idempotency-key")).toBe("replay-1");
  });

  it("keeps ordinary and administrative tokens on their respective loopback endpoints", async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true, result: { ok: true } }));
    const settings = { env: { ...env, HOROSA_HEADLESS_ADMIN_TOKEN: "synthetic-admin-token" }, request };
    expect((await execute(["proposals", "accept", "proposal-1", "--yes"], settings)).code).toBe(6);
    expect(request).toHaveBeenCalledTimes(0);
    expect((await execute(["proposals", "accept", "proposal-1", "--yes"], {
      ...settings, env: { ...settings.env, HOROSA_ALLOW_UNATTENDED_APPROVAL: "1" },
    })).code).toBe(0);
    expect(request.mock.calls[0]?.[0]).toBe("http://127.0.0.1:39981/admin/proposals/proposal-1/accept");
    expect(new Headers(request.mock.calls[0]?.[1].headers).get("authorization")).toBe("Bearer synthetic-admin-token");
    expect((await execute(["tools"], { ...settings, env: { ...env, HOROSA_HEADLESS_URL: "https://example.com" } })).code).toBe(4);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("reports tool errors on stderr with data-only mode", async () => {
    const result = await execute(["call", "get_reference", "--data"], {
      request: async () => Response.json({ ok: false, text: '{"ok":false,"code":"E_ARGS_INVALID"}', error: { code: "E_ARGS_INVALID" } }, { status: 422 }),
    });
    expect(result).toEqual({ code: 1, stdout: [], stderr: ['{"ok":false,"code":"E_ARGS_INVALID"}'] });
  });

  it("uses the read aliases for simple queries and supports typed task filters", async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) => output({ items: [] }));
    expect((await execute(["records", "help", "--data"], { request })).code).toBe(0);
    expect(request.mock.calls[0]?.[0]).toBe("http://127.0.0.1:39981/api/v1/records?query=help&text=0");
    expect((await execute(["tasks", "list", "limit:=2", "status=active", "--data"], { request })).code).toBe(0);
    expect(request.mock.calls[1]?.[0]).toBe("http://127.0.0.1:39981/api/v1/tools/list_tasks?text=0");
    expect(JSON.parse(String(request.mock.calls[1]?.[1].body))).toEqual({ limit: 2, status: "active" });
  });

  it("batches quoted multiline input and resumes failed rows without duplicating successes", async () => {
    const dir = await directory();
    const cases = join(dir, "cases.csv");
    const results = join(dir, "results.jsonl");
    await writeFile(cases, 'id,name,birth,latitude,longitude\nA,"甲,\n乙",2000-01-01 12:00,39.9,116.4\nB,丙,2001-01-02 13:00,39.9,116.4\n');
    const calls: Record<string, unknown>[] = [];
    let recovered = false;
    const request: CliOptions["request"] = async (url, init) => {
      if (url.includes("/list_techniques")) return output({ items: [{ key: "bazi", sources: ["natal"] }] });
      const args = JSON.parse(String(init.body));
      calls.push(args);
      expect(new Headers(init.headers).get("x-horosa-now")).toBe("2030-06-01T04:00:00.000Z");
      if (args.source.name === "丙" && !recovered) {
        return Response.json({ ok: false, error: { code: "E_CAST_BACKEND_FAILED", message: "测试服务短暂失败" } }, { status: 422 });
      }
      return output({ content: "[起盘信息]\n本命", truncated: false });
    };
    const args = ["batch", cases, "-t", "bazi", "-o", results, "--no-probe", "--now", "2030-06-01 12:00", "--tz", "Asia/Shanghai", "--split-sections"];
    expect((await execute(args, { request })).code).toBe(1);
    const rows = (await readFile(results, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    expect(rows[0]).toMatchObject({ key: "A", ok: true, input: { name: "甲,\n乙" },
      results: { bazi: { sections: [{ title: "起盘信息", text: "[起盘信息]\n本命" }] } } });
    expect(rows[1]).toMatchObject({ key: "B", ok: false, results: { bazi: { code: "E_CAST_BACKEND_FAILED" } } });
    expect(calls[0]).toMatchObject({ source: { name: "甲,\n乙", gpsLat: 39.9, gpsLon: 116.4 }, maxChars: 60000 });
    await appendFile(results, Buffer.from([0x7b, 0x22, 0xe7]));
    recovered = true;
    expect((await execute([...args, "--retry-failed"], { request })).code).toBe(0);
    expect(calls.map(call => (call.source as Record<string, unknown>).name)).toEqual(["甲,\n乙", "丙", "丙"]);
    expect(JSON.parse(await readFile(results + ".summary.json", "utf8"))).toMatchObject({ rows: 2, rowsOk: 2, rowsFailed: 0 });
  });

  it("replays certificates using recorded inputs and distinguishes judgment from text equality", async () => {
    const dir = await directory();
    const cases = join(dir, "cases.csv");
    const claim = join(dir, "claim.json");
    const cert = join(dir, "claim.verify", "certificate.json");
    await writeFile(cases, "id,birth,gender\nA,2000-01-01 12:00,male\nB,2001-01-02 13:00,female\n");
    await writeFile(claim, JSON.stringify({
      title: "合成验证", cases: { file: "cases.csv" }, clock: { now: "2030-06-01 12:00", tz: "Asia/Shanghai" },
      define: { male: { field: "gender", eq: "male" }, marker: { technique: "bazi", section: "起盘信息", contains: "乾造" } },
      statements: [{ id: "test", kind: "implication", if: "male", then: "marker" }],
    }));
    let revision = "";
    const request: CliOptions["request"] = async (url, init) => {
      if (url.endsWith("/api/v1")) return Response.json({ version: "3.15.0" });
      if (url.includes("/list_techniques")) return output({ items: [{ key: "bazi", sources: ["natal"] }] });
      const args = JSON.parse(String(init.body));
      expect(new Headers(init.headers).get("x-horosa-no-settings")).toBe("1");
      return output({ content: `[起盘信息]\n${args.source.gender === "male" ? "乾造" : "坤造"}${revision}`, truncated: false });
    };
    const made = await execute(["verify", claim, "--json", "--no-probe"], { request });
    expect(made.code).toBe(0);
    expect(JSON.parse(made.stdout[0]!)).toMatchObject({ format: "horosa-verify-certificate/1", verdict: "holds" });
    const reused = await execute(["verify", claim, "--json", "--reuse"], {
      request: async url => {
        if (url.endsWith("/api/v1")) return Response.json({ version: "3.15.0" });
        throw Error("valid cache should be reusable without casting");
      },
    });
    expect(reused.code).toBe(0);
    expect(JSON.parse(reused.stdout[0]!)).toMatchObject({ run: { reused: true }, fingerprints: JSON.parse(made.stdout[0]!).fingerprints });
    revision = "（新文字）";
    const checked = await execute(["verify", "--check", cert, "--json", "--no-probe"], { request });
    expect(checked.code).toBe(0);
    expect(JSON.parse(checked.stdout[0]!)).toMatchObject({ level: "statements", consistent: true, differingTechniques: ["bazi"] });
    expect((await execute(["verify", "--check", cert, "--strict", "--no-probe"], { request })).code).toBe(1);
  });

  it("uses exact corrected thresholds and leaves negative truncated predicates unknown", () => {
    const rules = compileClaim({ score: { technique: "bazi", contains: "命中" } }, [
      { kind: "rate", feature: "score", p0: "1/2", minCases: 1, alternative: "greater", alpha: "1/10" },
      { kind: "rate", feature: "score", p0: "1/2", minCases: 10, alternative: "greater", alpha: "1/10" },
    ], "holm");
    const cases = Array.from({ length: 6 }, (_, i) => {
      const item = { key: String(i), fields: {} };
      rules.judge(item, new Map([["bazi", { content: i === 5 ? "" : "命中", sections: [], truncated: i === 5 }]]));
      return item;
    });
    const result = rules.evaluate(cases);
    expect(result.definitions).toEqual([{ name: "score", yes: 5, no: 0, unknown: 1 }]);
    expect(result.statements[0]).toMatchObject({ n: 5, hits: 5, unknown: 1, p: "3.1250000e-02", threshold: "5.0000000e-02", verdict: "holds" });
    expect(result.statements[1]).toMatchObject({ verdict: "insufficient" });
    expect(result.statements[1]).not.toHaveProperty("threshold");
  });
});
