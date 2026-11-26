// B8-9：CoreProxy 协议/精度对齐（全部 fastify.inject + fetch 桩，不监听端口）。
// 期望值来自 Java 源码行号：backend/src/main/java/com/horosa/mobile/CoreTransport.java:61-110 与
// JsonPrecision.java:11-17；数字真值见 test/fixtures/java-bigdecimal.json（JDK 17 生成）。
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";

import { createChartsRuntime } from "../src/charts/runtime.js";
import { createPcSchema } from "../src/pc/schema.js";
import { createMemoryChartRepository } from "../src/repositories/charts.js";
import { createCalculationAdmission } from "../src/services/admission.js";
import { MAX_CORE_RESPONSE_BYTES, createCoreProxy, type CoreProxy } from "../src/services/coreProxy.js";
import { createDomainApp, moduleRequest, principalResolver, testCoreSettings } from "./b8-4-fixtures.js";
import { configFromEnv } from "./helpers.js";

const REPO_ROOT = configFromEnv({}).repoRoot;
const SIGNATURE_KEY = "test-signature-key";

interface CoreCall {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}

interface StubCore {
  readonly calls: CoreCall[];
  readonly fetchImpl: typeof fetch;
}

function jsonResponse(text: string, status = 200, contentType = "application/json;charset=UTF-8"): Response {
  return {
    status,
    headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? contentType : null) },
    text: async () => text,
  } as unknown as Response;
}

/** fetch 桩：记录 URL/头/原始 body，交给 handler 决定返回什么（也用于抛超时）。 */
function stubCore(handler: (call: CoreCall) => Response | Promise<Response>): StubCore {
  const calls: CoreCall[] = [];
  const fetchImpl = (async (input: unknown, init?: { headers?: Record<string, string>; body?: string }) => {
    const call: CoreCall = { url: String(input), headers: init?.headers ?? {}, body: init?.body ?? "" };
    calls.push(call);
    return handler(call);
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

function proxyWith(stub: StubCore): CoreProxy {
  return createCoreProxy({ settings: testCoreSettings({ signatureKey: SIGNATURE_KEY }), fetchImpl: stub.fetchImpl });
}

function successBody(resultText: string): string {
  return '{"ResultCode":"0","Result":' + resultText + '}';
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function rejection(promise: Promise<unknown>): Promise<{ status: number; code: string; message: string }> {
  try {
    await promise;
  } catch (error) {
    const api = error as { status?: number; code?: string; message?: string };
    return { status: api.status ?? 0, code: api.code ?? "", message: api.message ?? "" };
  }
  throw new Error("期望抛 ApiError，但请求成功了");
}

function rawNumber(tree: Record<string, unknown>, key: string): string {
  const node = (tree.Result as Record<string, unknown>)[key] as { raw?: string } | undefined;
  if (node === undefined || typeof node.raw !== "string") throw new Error("不是数字节点：" + key);
  return node.raw;
}

async function chartsApp(stub: StubCore): Promise<FastifyInstance> {
  const runtime = createChartsRuntime({
    core: proxyWith(stub),
    charts: createMemoryChartRepository(),
    admission: createCalculationAdmission(),
    pcSchema: createPcSchema(REPO_ROOT),
    resolvePrincipal: principalResolver(),
  });
  return createDomainApp(runtime.handlers);
}

describe("CoreProxy 协议对齐（CoreTransport.java:61-110）", () => {
  it("Signature = sha256(signature-key + 1horosa1.0 + body)，四个固定头齐全", async () => {
    const stub = stubCore(() => jsonResponse(successBody('{"ok":true}')));
    const args = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", gender: true, hsys: 0, zodiacal: 0, ad: 1 };
    const envelope = await proxyWith(stub).postFixed("/bazi/direct", args, false);
    expect(stub.calls).toHaveLength(1);
    const call = stub.calls[0]!;
    expect(call.url).toBe("http://127.0.0.1:19099/bazi/direct");
    expect(call.body).toBe(JSON.stringify(args));
    expect(call.headers["Content-Type"]).toBe("application/json");
    expect(call.headers.ClientApp).toBe("horosa");
    expect(call.headers.ClientChannel).toBe("1");
    expect(call.headers.ClientVer).toBe("1.0");
    expect(call.headers.Signature).toBe(sha256(SIGNATURE_KEY + "1horosa1.0" + call.body));
    expect(Object.keys(envelope.result as Record<string, unknown>)).toEqual(["ok"]);
  });

  it("python 模块走 python-url、不带签名头、允许 text/html（CoreTransport.java:70-78,88-90）", async () => {
    const stub = stubCore(() => jsonResponse(successBody('{"lines":["甲"]}'), 200, "text/html;charset=UTF-8"));
    const envelope = await proxyWith(stub).postFixed("/geomancy/reading", { question: "测" }, true);
    const call = stub.calls[0]!;
    expect(call.url).toBe("http://127.0.0.1:19089/geomancy/reading");
    expect(call.headers.Signature).toBeUndefined();
    expect(call.headers.ClientApp).toBeUndefined();
    expect((envelope.result as Record<string, unknown>).lines).toEqual(["甲"]);
  });

  it("核心响应数字归一成 Java BigDecimal.toString()（E 记法阈值 + 尾零 + 大整数）", async () => {
    const stub = stubCore(() =>
      jsonResponse(successBody('{"a":-7.060185185185186E-4,"b":1e-7,"c":1.0,"d":123.000,"e":0.000001,"f":9007199254740993,"g":1e400}')),
    );
    const envelope = await proxyWith(stub).postFixed("/bazi/direct", {}, false);
    const tree = envelope.tree as Record<string, unknown>;
    expect(rawNumber(tree, "a")).toBe("-0.0007060185185185186");
    expect(rawNumber(tree, "b")).toBe("1E-7");
    expect(rawNumber(tree, "c")).toBe("1.0");
    expect(rawNumber(tree, "d")).toBe("123.000");
    expect(rawNumber(tree, "e")).toBe("0.000001");
    expect(rawNumber(tree, "f")).toBe("9007199254740993");
    expect(rawNumber(tree, "g")).toBe("1E+400");
    // rawText 保留上游原文（只供诊断，不参与响应输出）
    expect(envelope.rawText).toContain("-7.060185185185186E-4");
  });

  it("上游 500（密钥错时核心返回 signature.error）→ 502 CORE_INVALID_RESPONSE", async () => {
    const stub = stubCore(() => jsonResponse('{ "ResultCode" : 9999, "Result" : "signature.error" }', 500));
    const failure = await rejection(proxyWith(stub).postFixed("/bazi/direct", {}, false));
    expect(failure).toEqual({ status: 502, code: "CORE_INVALID_RESPONSE", message: "排盘核心断开或返回无效数据" });
  });

  it("2xx 但非 JSON / content-type 不对 / ResultCode 非零 / Result 空 → 502", async () => {
    const responses = [
      jsonResponse("not-json"),
      jsonResponse(successBody('{"ok":true}'), 200, "text/plain"),
      jsonResponse('{"ResultCode":"9","Result":{"ok":true}}'),
      jsonResponse('{"ResultCode":"0","Result":{}}'),
      jsonResponse('{"ResultCode":"0"}'),
    ];
    for (const response of responses) {
      const failure = await rejection(proxyWith(stubCore(() => response)).postFixed("/bazi/direct", {}, false));
      expect(failure.status).toBe(502);
      expect(failure.code).toBe("CORE_INVALID_RESPONSE");
    }
  });

  it("ResultCode 数值 0 / 0.0 / 0e5 都算成功（BigDecimal#signum()==0）", async () => {
    for (const text of ['{"ResultCode":0,"Result":{"ok":true}}', '{"ResultCode":0.0,"Result":{"ok":true}}', '{"ResultCode":0e5,"Result":{"ok":true}}']) {
      const stub = stubCore(() => jsonResponse(text));
      const envelope = await proxyWith(stub).postFixed("/bazi/direct", {}, false);
      expect((envelope.result as Record<string, unknown>).ok).toBe(true);
    }
  });

  it("超时 → 504 CORE_TIMEOUT（AbortSignal.timeout 的 TimeoutError）", async () => {
    const stub = stubCore(() => {
      const error = new Error("aborted");
      error.name = "TimeoutError";
      throw error;
    });
    const failure = await rejection(proxyWith(stub).postFixed("/bazi/direct", {}, false));
    expect(failure).toEqual({ status: 504, code: "CORE_TIMEOUT", message: "排盘核心响应超时" });
  });

  it("响应体超过 8MiB → 502（Limits.JSON_BYTES）", async () => {
    const oversized = successBody('{"pad":"' + "a".repeat(MAX_CORE_RESPONSE_BYTES) + '"}');
    expect(Buffer.byteLength(oversized, "utf8")).toBeGreaterThan(MAX_CORE_RESPONSE_BYTES);
    const failure = await rejection(proxyWith(stubCore(() => jsonResponse(oversized))).postFixed("/bazi/direct", {}, false));
    expect(failure.status).toBe(502);
  });

  it("非白名单路径 → 400 INVALID_INPUT 且不发出请求", async () => {
    const stub = stubCore(() => jsonResponse(successBody('{"ok":true}')));
    const failure = await rejection(proxyWith(stub).postFixed("/evil/exec", {}, false));
    expect(failure.status).toBe(400);
    expect(failure.code).toBe("INVALID_INPUT");
    expect(stub.calls).toHaveLength(0);
  });
});

describe("/charts/calculate 端到端：客户端看到的字节与 Spring 一致", () => {
  it("核心 E 记法数字按 Java 文本回给前端，键序与计算时间格式对齐 ChartController", async () => {
    const stub = stubCore(() => jsonResponse(successBody('{"a":-7.060185185185186E-4,"b":1e-7,"c":1.0,"d":1e400}')));
    const app = await chartsApp(stub);
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/charts/calculate",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify(moduleRequest("bazi")),
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(response.payload).toContain('"result":{"a":-0.0007060185185185186,"b":1E-7,"c":1.0,"d":1E+400}');
    expect(response.payload).toMatch(/^\{"kind":"bazi","name":"示例","params":\{.*\},"coreVersion":"core-test-1","result":\{.*\},"calculatedAt":"[^"]+"\}$/);
    // calculatedAt 用 Java Instant.toString 语义：整秒无小数、毫秒 3 位（纳秒精度见文档已知偏差）
    expect(response.payload).toMatch(/"calculatedAt":"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z"/);
    // 发往核心的是映射后的 args，不是原始 params
    const forwarded = JSON.parse(stub.calls[0]!.body) as Record<string, unknown>;
    expect(forwarded.lat).toBe("31n12");
    expect(forwarded.lon).toBe("121e24");
    expect(forwarded.date).toBe("1990-01-01");
    await app.close();
  });

  it("请求 params 里的数字回显也按 Java 文本（3.12e1 → 31.2）", async () => {
    const stub = stubCore(() => jsonResponse(successBody('{"ok":true}')));
    const app = await chartsApp(stub);
    const payload = JSON.stringify(moduleRequest("bazi")).replace('"latitude":31.2', '"latitude":3.12e1');
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/charts/calculate",
      headers: { "content-type": "application/json" },
      payload,
    });
    expect(response.statusCode).toBe(200);
    expect(response.payload).toContain('"latitude":31.2');
    expect(response.payload).not.toContain("3.12e1");
    await app.close();
  });
});