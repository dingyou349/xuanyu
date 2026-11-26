import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { createApp, contractFromConfig, configFromEnv, readSpecOperations } from "./helpers.js";

// The legacy Spring source has retired. Keep an explicit observable response
// contract here; this no longer claims an independent source-level comparison.
const config = configFromEnv();
const healthFields = ["status", "apiVersion", "coreVersion", "coreConfigured"];
const specOperations = readSpecOperations(config.specPath);

function cargoWorkspaceVersion(): string {
  const lines = readFileSync(join(config.repoRoot, "Cargo.toml"), "utf8").split("\n");
  const start = lines.findIndex((line) => line.trim() === "[workspace.package]");
  if (start === -1) throw new Error("Cargo.toml 缺少 [workspace.package]");
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = (lines[index] ?? "").trim();
    if (line.startsWith("[")) break;
    if (line.startsWith("version")) {
      const value = line.split('"')[1];
      if (value !== undefined) return value;
    }
  }
  throw new Error("Cargo.toml 缺少 [workspace.package].version");
}

let app: FastifyInstance;

beforeAll(async () => {
  app = await createApp();
});

afterAll(async () => {
  await app.close();
});

describe("GET /api/v1/health（真实实现，非 501）", () => {
  it("200 + 返回约定的健康状态字段和值", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/health" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([...healthFields].sort());
    expect(body.status).toBe("UP");
    expect(body.apiVersion).toBe("v1");
    expect(body.coreVersion).toBe("unconfigured");
    expect(body.coreConfigured).toBe(false);
  });

  it("带 query 也走同一 handler（不因 /health?... 变 404）", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/health?probe=1" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["apiVersion", "coreConfigured", "coreVersion", "status"]);
  });

  it("coreVersion/coreConfigured 取自 HOROSA_CORE_* 环境变量（CoreTransport.java:52-59 语义）", async () => {
    const configured = await createApp({
      env: {
        HOROSA_CORE_URL: "http://127.0.0.1:19099",
        HOROSA_CORE_SIGNATURE_KEY: "test-signature-key",
        HOROSA_CORE_VERSION: "core-9.9.9",
      },
    });
    try {
      const body = (await configured.inject({ method: "GET", url: "/api/v1/health" })).json() as Record<string, unknown>;
      expect(body.coreVersion).toBe("core-9.9.9");
      expect(body.coreConfigured).toBe(true);
    } finally {
      await configured.close();
    }
  });

  it("只配 url、不配 signature-key → coreConfigured=false（与 CoreTransport.configured() 一致）", async () => {
    const halfConfigured = await createApp({ env: { HOROSA_CORE_URL: "http://127.0.0.1:19099" } });
    try {
      const body = (await halfConfigured.inject({ method: "GET", url: "/api/v1/health" })).json() as Record<string, unknown>;
      expect(body.coreConfigured).toBe(false);
    } finally {
      await halfConfigured.close();
    }
  });
});

describe("非契约探针（additive，已在白名单登记）", () => {
  it("/healthz 200 且含 uptimeMs/contract.operations", async () => {
    const contract = contractFromConfig(config);
    const probe = await buildServer({ config, contract, startedAt: Date.now() - 5000 });
    try {
      const response = await probe.inject({ method: "GET", url: "/healthz" });
      expect(response.statusCode).toBe(200);
      const body = response.json() as { status: string; uptimeMs: number; contract: { operations: number } };
      expect(body.status).toBe("ok");
      expect(body.uptimeMs).toBeGreaterThanOrEqual(5000);
      expect(body.contract.operations).toBe(specOperations.length);
    } finally {
      await probe.close();
    }
  });

  it("/api/v1/version 200：version 与根 Cargo.toml 的 [workspace.package].version 一致", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/version" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      name: string;
      service: string;
      version: string;
      contract: { version: string; operations: number; paths: number; baselineEndpoints: number };
    };
    expect(body.name).toBe("horosa-mobile");
    expect(body.service).toBe("@horosa/cloud-node");
    expect(body.version).toBe(cargoWorkspaceVersion());
    expect(body.contract.version).toBe("1.0.0");
    expect(body.contract.operations).toBe(specOperations.length);
    expect(body.contract.paths).toBe(new Set(specOperations.map(({ path }) => path)).size);
    expect(body.contract.baselineEndpoints).toBe(162);
  });
});
