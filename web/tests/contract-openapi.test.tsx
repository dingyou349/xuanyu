/**
 * 维护中的 API 契约、生成客户端与 typed helper 的只读检查。
 * 历史 x-source 只保留来源，不再要求已退役的 Java 文件存在。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  API_OPERATIONS,
  API_PATHS,
  ApiContractError,
  CONTRACT_BASELINE_ENDPOINTS,
  CONTRACT_OPERATION_COUNT,
  CONTRACT_SERVER,
  CONTRACT_VERSION,
  apiJson,
  apiRequest,
  resolveApiPath,
} from "../src/platform/contract/api.v1";

const REPO = resolve(process.cwd(), "..");
const SPEC_FILE = resolve(REPO, "docs", "contract", "openapi.v1.json");
const LEDGER_FILE = resolve(REPO, ".artifacts", "endpoint-coverage.json");
// 冻结面基线：入库快照（.artifacts/ 不入库，洁检出上只有快照；见 scripts/audit/sync-endpoint-ledger.mjs）
const LEDGER_SNAPSHOT = resolve(REPO, "docs", "contract", "endpoint-ledger.v1.json");

interface Operation {
  operationId: string;
  summary: string;
  tags: string[];
  parameters: { in: string; name: string; required?: boolean }[];
  requestBody?: { required?: boolean; content: Record<string, unknown> };
  responses: Record<string, { content?: Record<string, unknown> }>;
  "x-shape"?: string;
  "x-source"?: { file: string; line: number; controller: string; javaMethod?: string };
}

interface Spec {
  openapi: string;
  info: { title: string; version: string };
  servers: { url: string }[];
  paths: Record<string, Record<string, Operation>>;
  "x-contract": {
    generator: string;
    sources: Record<string, unknown>;
    counts: Record<string, number>;
    conventions: Record<string, string>;
  };
  "x-proxy-routes": { path: string; methods: string[]; handler: string; source: string }[];
  "x-pc-source-surface": {
    description: string;
    baselineFile: string;
    baselineEndpoints: number;
    observedEndpoints: number;
    statusCounts: Record<string, number>;
    entries: { controller: string; path: string; status: string }[];
  };
}

function readSpec(): Spec {
  expect(existsSync(SPEC_FILE), "缺少维护中的 docs/contract/openapi.v1.json").toBe(true);
  return JSON.parse(readFileSync(SPEC_FILE, "utf8")) as Spec;
}

/** spec → Set<"METHOD /path"> */
function specOperations(spec: Spec): Set<string> {
  const set = new Set<string>();
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of Object.keys(item)) set.add(method.toUpperCase() + " " + path);
  }
  return set;
}

function runNode(script: string, args: string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, [resolve(REPO, script), ...args], {
      cwd: REPO,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? -1, stdout: failure.stdout ?? "", stderr: failure.stderr ?? "" };
  }
}

describe("契约冻结：openapi.v1.json", () => {
  it("版本与服务器地址来自维护中的契约", () => {
    const spec = readSpec();
    expect(spec.openapi.startsWith("3.1.")).toBe(true);
    expect(spec.info.version).toBe(CONTRACT_VERSION);
    expect(spec.servers.map((server) => server.url)).toEqual([CONTRACT_SERVER]);
  });

  it("统计口径自洽并保留历史端点基准", () => {
    const spec = readSpec();
    const counts = spec["x-contract"].counts;
    const operations = [...specOperations(spec)];
    const paths = Object.keys(spec.paths);
    expect(operations.length).toBe(counts.operations);
    expect(paths.length).toBe(counts.paths);
    expect(spec["x-proxy-routes"].length).toBe(counts.proxyRoutes);
    expect(counts.operations).toBe(CONTRACT_OPERATION_COUNT);
    expect(counts.baselineEndpoints).toBe(CONTRACT_BASELINE_ENDPOINTS);
    expect(counts.frozenSurfaceTotal).toBe(counts.operations + counts.baselineEndpoints);
    expect(counts).toMatchObject({ proxyRoutes: 1, baselineEndpoints: 162 });
  });

  it("每个 operation 都有唯一 operationId 和形状标记，历史来源保留追溯", () => {
    const spec = readSpec();
    const seen = new Set<string>();
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        const where = method.toUpperCase() + " " + path;
        expect(operation.operationId, where + " 缺 operationId").toBeTruthy();
        expect(seen.has(operation.operationId), "operationId 重复：" + operation.operationId).toBe(false);
        seen.add(operation.operationId);
        expect(operation["x-shape"], where + " 的 x-shape 必须是 opaque").toBe("opaque");
        if (operation["x-source"]) {
          expect(operation["x-source"].file, where + " source file").toMatch(/^backend\/src\/main\/java\/com\/horosa\/mobile\/\w+Controller\.java$/);
          expect(operation["x-source"].line, where + " source line").toBeGreaterThan(0);
        }
        if (method.toUpperCase() === "GET") expect(operation.requestBody, where + " 是 GET，不应有 requestBody").toBeUndefined();
        // 统一错误体必须声明
        for (const code of ["400", "500"]) {
          expect(Object.keys(operation.responses[code].content ?? {}), where + " 缺 " + code + " 错误体").toContain("application/json");
        }
      }
    }
  });

  it("旧 PC 核心冻结面与入库快照 docs/contract/endpoint-ledger.v1.json 一致", () => {
    const spec = readSpec();
    const surface = spec["x-pc-source-surface"];
    expect(surface.baselineEndpoints).toBe(162);
    expect(surface.observedEndpoints).toBe(162);
    expect(surface.entries.length).toBe(162);
    // 基线指向入库快照而不是 .artifacts：.artifacts 被整目录 ignore，洁检出/CI 上不存在，
    // 若基线指 .artifacts，同一个 openapi.v1.json 在两种机器上会不一致（stale 误报）。
    expect(surface.baselineFile).toBe("docs/contract/endpoint-ledger.v1.json");

    type Row = { controller: string; path: string; status: string };
    type Ledger = {
      totals?: { endpoints: number; controllers: number };
      counts: Record<string, number>;
      rows: Row[];
    };
    const key = (row: Row) => row.controller + " " + row.path + " " + row.status;

    // ① 入库快照本身就是证据（洁检出必须能校验）
    expect(existsSync(LEDGER_SNAPSHOT), "入库快照缺失：" + LEDGER_SNAPSHOT).toBe(true);
    const snapshot = JSON.parse(readFileSync(LEDGER_SNAPSHOT, "utf8")) as Ledger;
    expect(snapshot.rows).toHaveLength(162);
    expect(snapshot.totals?.endpoints).toBe(162);
    expect(surface.statusCounts).toEqual(snapshot.counts);
    expect(new Set(surface.entries.map(key))).toEqual(new Set(snapshot.rows.map(key)));

    // ② 现场台账存在时必须与快照一致（漂移校验；缺 .artifacts 是洁检出常态，跳过）
    if (!existsSync(LEDGER_FILE)) {
      expect(Object.values(surface.statusCounts).reduce((sum, value) => sum + value, 0)).toBe(162);
      return;
    }
    const live = JSON.parse(readFileSync(LEDGER_FILE, "utf8")) as Ledger;
    expect(live.totals?.endpoints, "现场台账条数与快照不一致，请重跑 sync-endpoint-ledger.mjs").toBe(162);
    expect(new Set(live.rows.map(key)), "现场台账与入库快照漂移").toEqual(new Set(snapshot.rows.map(key)));
  });

  it("通配代理必须在契约里登记", () => {
    const spec = readSpec();
    expect(spec["x-proxy-routes"]).toHaveLength(1);
    expect(spec["x-proxy-routes"][0]).toMatchObject({
      path: "/api/v1/pc-source/core/**",
      methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      handler: "PcSourceController#execute",
      source: "backend/src/main/java/com/horosa/mobile/PcSourceController.java:40",
      "x-surface": "pc-source-proxy",
    });
  });
});

describe("契约与客户端检查", () => {
  it("维护中的契约通过结构及冻结台账校验", () => {
    const result = runNode("scripts/contract/validate-contract.mjs", []);
    expect(result.status, result.stdout + result.stderr).toBe(0);
  }, 60000);

  it("生成的客户端与契约一致", () => {
    const result = runNode("scripts/contract/gen-ts-client.mjs", ["--check"]);
    expect(result.status, result.stdout + result.stderr).toBe(0);
  }, 60000);
});

describe("③ 前端客户端与契约自洽", () => {
  it("API_OPERATIONS 与 spec 的 (method,path) 完全一致", () => {
    const spec = readSpec();
    const client = Object.values(API_OPERATIONS).map((operation) => operation.method + " " + operation.path);
    const contract = [...specOperations(spec)];
    expect(new Set(client)).toEqual(new Set(contract));
    expect(client.length).toBe(CONTRACT_OPERATION_COUNT);
  });

  it("API_PATHS 的键与 operationId 一致，且值等于 operation.path", () => {
    const spec = readSpec();
    expect(Object.keys(API_PATHS).sort()).toEqual(Object.keys(API_OPERATIONS).sort());
    for (const [id, path] of Object.entries(API_PATHS)) {
      expect(path).toBe(API_OPERATIONS[id as keyof typeof API_OPERATIONS].path);
    }
    const specIds = new Set<string>();
    for (const item of Object.values(spec.paths)) for (const operation of Object.values(item)) specIds.add(operation.operationId);
    expect(new Set(Object.keys(API_OPERATIONS))).toEqual(specIds);
  });

  it("历史 x-source 与客户端 source 字段一致", () => {
    const spec = readSpec();
    const sources = new Map<string, string>();
    for (const item of Object.values(spec.paths)) {
      for (const operation of Object.values(item)) {
        if (operation["x-source"]) sources.set(operation.operationId, operation["x-source"].file + ":" + operation["x-source"].line);
      }
    }
    for (const operation of Object.values(API_OPERATIONS)) {
      expect(sources.get(operation.id) ?? "", operation.id + " 的 source 与 spec 不一致").toBe(operation.source);
    }
  });
});

describe("④ 生成的 typed helper 行为（防生成器产出跑不起来的代码）", () => {
  it("resolveApiPath 填充 {id} 并对中文/斜杠做 URL 编码", () => {
    expect(resolveApiPath("getChartsById", { id: "abc" })).toBe("/api/v1/charts/abc");
    expect(resolveApiPath("deleteAiAnalysesById", { id: "a/b" })).toBe("/api/v1/ai/analyses/a%2Fb");
    expect(resolveApiPath("getHealth")).toBe("/api/v1/health");
  });

  it("缺路径参数必须抛 ApiContractError（不发半成品请求）", () => {
    expect(() => resolveApiPath("getChartsById")).toThrow(ApiContractError);
    try {
      resolveApiPath("getChartsById", {});
    } catch (error) {
      expect((error as ApiContractError).operationId).toBe("getChartsById");
      expect((error as ApiContractError).status).toBe(0);
    }
  });

  it("apiRequest 按契约拼 URL / 方法 / 鉴权头，并把错误响应原样返回", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ code: "INVALID_INPUT", message: "缺少参数" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    });

    try {
      const result = await apiRequest("getChartsById", {
        baseUrl: "http://127.0.0.1:8092/",
        token: "tkn",
        params: { id: 42 },
        query: { limit: 10, empty: undefined },
      });

      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe("http://127.0.0.1:8092/api/v1/charts/42?limit=10");
      expect(calls[0].init.method).toBe("GET");
      expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
      expect(calls[0].init.body).toBeUndefined();

      // apiRequest 不抛 HTTP 错误
      expect(result.status).toBe(400);
      expect(result.ok).toBe(false);
      expect(result.data).toMatchObject({ code: "INVALID_INPUT" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("apiJson 在非 2xx 抛 ApiContractError，2xx 返回 data", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ token: "jwt" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    try {
      await expect(apiJson("postAuthLogin", { body: { phone: "1", code: "2" } })).resolves.toEqual({ token: "jwt" });
    } finally {
      vi.unstubAllGlobals();
    }

    vi.stubGlobal("fetch", async () => new Response("boom", { status: 500, headers: { "Content-Type": "text/plain" } }));
    try {
      await expect(apiJson("getHealth")).rejects.toBeInstanceOf(ApiContractError);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("微信回调按契约发 text/plain 原始报文，返回原始字符串", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("{\"code\":\"SUCCESS\"}", { status: 200, headers: { "Content-Type": "text/plain;charset=UTF-8" } });
    });
    try {
      const result = await apiJson("postPaymentsWechatNotify", { body: '{"id":"evt-1"}' });
      expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("text/plain;charset=UTF-8");
      expect(calls[0].init.body).toBe('{"id":"evt-1"}');
      expect(result).toBe('{"code":"SUCCESS"}');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("支付宝回调 FormData 形态：无请求体、不回写 Content-Type，响应是裸 \"success\"", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("success", { status: 200, headers: { "Content-Type": "text/plain;charset=UTF-8" } });
    });
    try {
      // 真实实现 OrderController.java:88-99 只读 request.getParameterMap()，没有 @RequestBody
      const result = await apiJson("postPaymentsAlipayNotify", { query: { out_trade_no: "1", trade_status: "TRADE_SUCCESS" } });
      expect(calls[0].init.body).toBeUndefined();
      expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
      expect(calls[0].url).toContain("out_trade_no=1");
      expect(result).toBe("success");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

