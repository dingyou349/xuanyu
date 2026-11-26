// B8-4 PC 域测试：PcSourceController.release + PcOperationController.execute（src/pc/runtime.ts）。
// release 的失败形状是历史结果：{ResultCode:-1,Result,ResultMessage,code,message} + 同名响应头，不能走通用错误体。
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createPcRuntime, PC_ROUTE_KEYS } from "../src/pc/runtime.js";
import { createPcSchema } from "../src/pc/schema.js";
import { createPcSourceRelease } from "../src/services/pcSourceRelease.js";
import { createCalculationAdmission } from "../src/services/admission.js";
import { parseJsonBody } from "../src/lib/jsonRaw.js";
import { configFromEnv } from "./helpers.js";
import { createDomainApp, createStubCore, writePcManifest } from "./b8-4-fixtures.js";

const REPO_ROOT = configFromEnv({}).repoRoot;
const PC_SCHEMA = createPcSchema(REPO_ROOT);

const JDN_REQUEST = { version: 1, operation: "calendar.jdn-date", params: { jdn: 2451545, zone: "+08:00" } };
const JDN_RESULT = { date: "2026-10-23 02:00:00" };

function releaseService(releaseFile: string, coreVersion: string) {
  return createPcSourceRelease({ releaseFile, coreVersion: () => coreVersion });
}

async function setup(options: { releaseFile?: string; coreVersion?: string; result?: unknown; release?: ReturnType<typeof createPcSourceRelease> } = {}) {
  const core = createStubCore({ result: options.result ?? JDN_RESULT });
  const release = options.release ?? releaseService(options.releaseFile ?? "", options.coreVersion ?? "core-test-1");
  const runtime = createPcRuntime({
    core,
    pcSchema: PC_SCHEMA,
    admission: createCalculationAdmission(),
    release,
    now: () => new Date("2026-10-23T02:00:00.000Z"),
  });
  const app = await createDomainApp(runtime.handlers);
  return { app, core };
}

function pcJson(payload: unknown) {
  return { method: "POST", url: "/api/v1/pc/operations", headers: { "content-type": "application/json" }, payload: JSON.stringify(payload) };
}

describe("B8-4 PC：路由表", () => {
  it("2 条 handler 键与契约模板一致", async () => {
    const { app } = await setup();
    void app;
    expect(PC_ROUTE_KEYS).toEqual(["GET /api/v1/pc-source/release", "POST /api/v1/pc/operations"]);
  });
});

describe("B8-4 PC：GET /api/v1/pc-source/release", () => {
  it("成功：7 字段按清单文件顺序原样返回", async () => {
    const manifest = writePcManifest();
    try {
      const { app } = await setup({ releaseFile: manifest.file, coreVersion: manifest.coreFingerprint });
      const response = await app.inject({ method: "GET", url: "/api/v1/pc-source/release" });
      expect(response.statusCode).toBe(200);
      expect(Object.keys(response.json() as object)).toEqual([
        "version", "releaseFingerprint", "uiFingerprint", "coreFingerprint", "pcGitHead", "adapterVersion", "manifestSha256",
      ]);
      expect(response.json()).toEqual(manifest.fields);
    } finally {
      manifest.cleanup();
    }
  });

  it("未配置（release-file 为空）→ 503 PC_SOURCE_NOT_CONFIGURED，带 ResultCode/Result 头", async () => {
    const { app } = await setup();
    const response = await app.inject({ method: "GET", url: "/api/v1/pc-source/release" });
    expect(response.statusCode).toBe(503);
    const body = response.json() as Record<string, unknown>;
    expect(body.ResultCode).toBe(-1);
    expect(body.code).toBe("PC_SOURCE_NOT_CONFIGURED");
    expect(body.Result).toBe(body.message);
    expect(body.ResultMessage).toBe(body.Result);
    expect(response.headers.resultcode).toBe("-1");
    expect(response.headers.result).toBe(encodeURIComponent(String(body.message)));
  });

  it("清单自校验失败（指纹被改）→ 503 PC_SOURCE_RELEASE_INVALID", async () => {
    const manifest = writePcManifest({ mutate: (fields) => { fields.releaseFingerprint = "e".repeat(64); } });
    try {
      const { app } = await setup({ releaseFile: manifest.file, coreVersion: manifest.coreFingerprint });
      const response = await app.inject({ method: "GET", url: "/api/v1/pc-source/release" });
      expect(response.statusCode).toBe(503);
      expect((response.json() as Record<string, unknown>).code).toBe("PC_SOURCE_RELEASE_INVALID");
    } finally {
      manifest.cleanup();
    }
  });

  it("coreVersion 与 coreFingerprint 不一致 → 503（同源身份不成立）", async () => {
    const manifest = writePcManifest();
    try {
      const { app } = await setup({ releaseFile: manifest.file, coreVersion: "core-other" });
      const response = await app.inject({ method: "GET", url: "/api/v1/pc-source/release" });
      expect(response.statusCode).toBe(503);
      expect((response.json() as Record<string, unknown>).code).toBe("PC_SOURCE_RELEASE_INVALID");
    } finally {
      manifest.cleanup();
    }
  });

  it("非 JSON 清单 → 503；带 query 或 content-length>0 → 400 INVALID_INPUT", async () => {
    const dir = mkdtempSync(join(tmpdir(), "horosa-pc-bad-"));
    try {
      const badFile = join(dir, "release.v1.json");
      writeFileSync(badFile, "not json", "utf8");
      const bad = await setup({ releaseFile: badFile, coreVersion: "x" });
      const response = await bad.app.inject({ method: "GET", url: "/api/v1/pc-source/release" });
      expect(response.statusCode).toBe(503);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const manifest = writePcManifest();
    try {
      const { app } = await setup({ releaseFile: manifest.file, coreVersion: manifest.coreFingerprint });
      const withQuery = await app.inject({ method: "GET", url: "/api/v1/pc-source/release?x=1" });
      expect(withQuery.statusCode).toBe(400);
      expect((withQuery.json() as Record<string, unknown>).code).toBe("INVALID_INPUT");
      expect(withQuery.headers.resultcode).toBe("-1");
      const withBody = await app.inject({ method: "GET", url: "/api/v1/pc-source/release", payload: "x" });
      expect(withBody.statusCode).toBe(400);
    } finally {
      manifest.cleanup();
    }
  });
});

describe("B8-4 PC：POST /api/v1/pc/operations", () => {
  it("calendar.jdn-date 成功：{version,operation,input,response,coreVersion,receivedAt}", async () => {
    const { app, core } = await setup();
    const response = await app.inject(pcJson(JDN_REQUEST));
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["version", "operation", "input", "response", "coreVersion", "receivedAt"]);
    expect(body.version).toBe(1);
    expect(body.operation).toBe("calendar.jdn-date");
    expect(body.input).toEqual({ jdn: 2451545, zone: "+08:00" });
    expect(body.response).toEqual({ ResultCode: "0", Result: JDN_RESULT });
    expect(body.coreVersion).toBe("core-test-1");
    expect(String(body.receivedAt)).toBe("2026-10-23T02:00:00Z");
    expect(core.calls[0]?.path).toBe("/jdn/date");
    expect(core.calls[0]?.python).toBe(false);
  });

  it("请求体非法一律 400：version≠1 / 未知 operation / 缺 required / 未知参数 / 顶层多余键", async () => {
    const { app, core } = await setup();
    const cases: unknown[] = [
      { ...JDN_REQUEST, version: 2 },
      { ...JDN_REQUEST, operation: "not.an.operation" },
      { version: 1, operation: "calendar.jdn-date", params: { jdn: 2451545 } },
      { version: 1, operation: "calendar.jdn-date", params: { jdn: 2451545, zone: "+08:00", extra: 1 } },
      { ...JDN_REQUEST, extra: true },
      { version: 1, operation: "calendar.jdn-date", params: { jdn: "2451545", zone: "+08:00" } },
    ];
    for (const payload of cases) {
      const response = await app.inject(pcJson(payload));
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    }
    expect(core.calls.length).toBe(0);
  });

  it("上游成功形状不合规 → 502 CORE_INVALID_RESPONSE（不把坏数据当成功）", async () => {
    const { app } = await setup({ result: { date: "not-a-date" } });
    const response = await app.inject(pcJson(JDN_REQUEST));
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({ code: "CORE_INVALID_RESPONSE", message: "排盘核心断开或返回无效数据" });
  });

  it("raw 保真：response 里的 1.0 与 16 位整数原样回显", async () => {
    const rawCore = {
      settings: createStubCore().settings,
      configured: () => true,
      version: () => "core-test-1",
      allowedPaths: () => [],
      async postFixed() {
        const tree = parseJsonBody('{"ResultCode":"0","Result":{"date":"2026-10-23 02:00:00","a":1.0,"b":9007199254740993}}') as Record<string, unknown>;
        return { tree, rawText: "", result: tree.Result };
      },
      upstream(): never { throw new Error("unused"); },
    };
    const runtime = createPcRuntime({
      core: rawCore,
      pcSchema: PC_SCHEMA,
      admission: createCalculationAdmission(),
      release: releaseService("", "core-test-1"),
      now: () => new Date("2026-10-23T02:00:00Z"),
    });
    const app = await createDomainApp(runtime.handlers);
    const response = await app.inject(pcJson(JDN_REQUEST));
    expect(response.statusCode).toBe(200);
    expect(response.payload).toContain('"a":1.0');
    expect(response.payload).toContain('"b":9007199254740993');
  });
});
