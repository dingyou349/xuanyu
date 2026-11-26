import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { createPgConversationStore } from "../src/ai/conversations.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { assertPgChartStorage } from "../src/repos/pg/charts.js";
import type { PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import { configFromEnv } from "./helpers.js";

const fixture = process.env.HOROSA_ARCHIVE_TEST_PG_URL;
const enabled = process.env.HOROSA_RUN_PG_TESTS === "1" && Boolean(fixture);
const sqlRoot = new URL("../migrations/", import.meta.url);
const accountTables = readFileSync(new URL("1700000000000_baseline.sql", sqlRoot), "utf8").split("CREATE TABLE saved_charts (")[0]!;
const archiveMigration = readFileSync(new URL("archives/001_cloud_archives.sql", sqlRoot), "utf8").split("-- Down Migration")[0]!;
const conversationTable = readFileSync(new URL("../../../scripts/initialize-ai-postgres.sql", import.meta.url), "utf8")
  .match(/CREATE TABLE IF NOT EXISTS ai_chat_conversations \([\s\S]+?\n\);/)?.[0];
const env = { NODE_ENV: "test", HOROSA_BCRYPT_COST: "4", HOROSA_JWT_SECRET: "synthetic-postgres-cloud-archive-fixture" };
const config = configFromEnv(env);
const clock = "2026-10-23T01:59:58Z";
const credentials = (email = `${randomUUID()}@example.test`) => ({ email, password: "Synthetic-42!", displayName: "Archive Fixture" });
const clientChart = (name = "合成档案", clientSaveId: string = randomUUID()) => ({
  kind: "bazi", name, recordType: "case", notes: "合成备注", settings: { school: "synthetic" },
  params: { date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.4, gender: "male" },
  coreVersion: "fixture", calculatedAt: clock, result: { kind: "bazi", marker: ["原始计算", 42] }, clientSaveId,
});
const save = (app: FastifyInstance, headers: { authorization: string }, payload = clientChart()) =>
  app.inject({ method: "POST", url: "/api/v1/charts", headers, payload });
const path = (id: string) => `/api/v1/charts/${id}`;

function boundedWait(settled: Promise<unknown>): Promise<unknown> {
  const signal = AbortSignal.timeout(7000);
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error("Timed out waiting for the chart transaction"));
    signal.addEventListener("abort", abort, { once: true });
    settled.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

describe.runIf(enabled)("cloud chart archive using an isolated PostgreSQL schema", () => {
  const schema = `chart_archive_${randomUUID().replaceAll("-", "")}`;
  let admin: pg.Pool, left: pg.Pool, right: pg.Pool;
  let first: FastifyInstance, second: FastifyInstance;
  let driverA: PgTransactionalDriver, driverB: PgTransactionalDriver;
  let createdSchema = false;
  const activeApps = new Set<FastifyInstance>();

  async function boot(driver: PgTransactionalDriver, chartDriver: PgTransactionalDriver | null = driver,
    chartLimits?: { maxOwnerCharts: number; maxOwnerBytes: number; maxDatabaseBytes: number }) {
    const app = await buildServer({ config, publicApi: true, chartDriver: chartDriver ?? undefined, chartLimits,
      auth: createPersistentAuthRuntime({ driver, env }),
      chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} },
    });
    activeApps.add(app);
    return app;
  }

  async function stop(app: FastifyInstance) {
    await app.close();
    activeApps.delete(app);
  }

  async function principal(app: FastifyInstance, account = credentials(), existing = false) {
    const action = existing ? "login" : "register";
    const payload = existing ? { email: account.email, password: account.password } : account;
    const response = await app.inject({ method: "POST", url: `/api/v1/auth/${action}`, payload });
    expect(response.statusCode, response.body).toBe(200);
    const { accessToken, user } = response.json();
    return { account, userId: user.id as string, headers: { authorization: `Bearer ${accessToken}` } };
  }

  beforeAll(async () => {
    const address = new URL(fixture!);
    if (address.protocol !== "postgresql:" || address.hostname !== "127.0.0.1" || !address.port ||
        address.username !== "horosa_test" || address.search || address.hash ||
        !/^\/horosa_test_[a-z0-9_]+$/.test(address.pathname))
      throw Error("Expected a dedicated loopback archive test database");
    const connectionString = address.href;
    admin = new pg.Pool({ connectionString, max: 1 });
    const identity = await admin.query("SELECT current_database() AS db, current_user AS role");
    expect(identity.rows).toEqual([{ db: address.pathname.slice(1), role: "horosa_test" }]);
    await admin.query(`CREATE SCHEMA "${schema}"`);
    createdSchema = true;
    const options = `-c search_path=${schema}`;
    left = new pg.Pool({ connectionString, options, max: 8 });
    right = new pg.Pool({ connectionString, options, max: 8 });
    driverA = createNodePgDriver(left);
    driverB = createNodePgDriver(right);
    await left.query(accountTables);
    await expect(assertPgChartStorage(driverA)).rejects.toThrow();
    await left.query(archiveMigration);
    await assertPgChartStorage(driverA);
    first = await boot(driverA);
    second = await boot(driverB);
  }, 20_000);

  afterAll(async () => {
    await Promise.allSettled([...activeApps].map(stop));
    await Promise.allSettled([left?.end(), right?.end()]);
    try { if (createdSchema) await admin.query(`DROP SCHEMA "${schema}" CASCADE`); }
    finally { await admin?.end(); }
  }, 20_000);

  it("persists the full archived case across public workers and re-login", async () => {
    const createApp = await boot(driverA);
    const owner = await principal(createApp);
    const wrong = await principal(second);
    const sample = clientChart();
    const payload = {
      ...sample, kind: "astrology", coreVersion: "rust-engine", calculatedAt: "2026-10-23T01:59:58.422385600+00:00",
      params: { ...sample.params, hsys: 0, zodiacal: 0, place: "上海", cityName: "上海" },
      result: { ...sample.result, kind: "astrology", longitudes: [2.5, 73.42831], keywords: { sample: null } },
    };
    const stored = await save(createApp, owner.headers, payload);
    expect(stored.statusCode, stored.body).toBe(200);
    expect(stored.headers["cache-control"]).toBe("private, no-store");
    const { id, ...body } = stored.json();
    expect(body).toMatchObject({ name: payload.name, recordType: payload.recordType, notes: payload.notes, settings: payload.settings,
      kind: payload.kind, coreVersion: payload.coreVersion, calculatedAt: payload.calculatedAt, params: payload.params, result: payload.result, revision: 0 });
    const raw = await left.query("SELECT calculated_at FROM saved_charts WHERE id = $1", [id]);
    expect(raw.rows[0]?.calculated_at.getTime()).toBe(Date.parse("2026-10-23T01:59:58.422Z"));
    await stop(createApp);
    const reloaded = await principal(second, owner.account, true);
    expect(reloaded.userId).toBe(owner.userId);
    expect((await second.inject({ url: path(id), headers: reloaded.headers })).json()).toEqual({ id, ...body });
    const list = await second.inject({ url: "/api/v1/charts/summaries", headers: reloaded.headers });
    expect(list.headers["cache-control"]).toBe("private, no-store");
    expect(list.json()).toEqual([expect.objectContaining({ id, notes: payload.notes, revision: 0 })]);
    expect(list.json()[0]).not.toHaveProperty("result");
    expect((await second.inject({ url: "/api/v1/charts", headers: reloaded.headers })).statusCode).toBe(404);
    expect((await second.inject({ url: "/api/v1/charts/summaries", headers: wrong.headers })).json()).toEqual([]);
    for (const method of ["GET", "PATCH", "DELETE"] as const) {
      const denied = await second.inject({ method, url: path(id), headers: wrong.headers,
        ...(method === "PATCH" ? { payload: { expectedRevision: 0, notes: "别人" } } : {}),
      });
      expect(denied.statusCode).toBe(404);
    }
    const otherSave = await save(second, wrong.headers, payload);
    expect(otherSave.statusCode, otherSave.body).toBe(200);
    expect(otherSave.json().id).not.toBe(id);
  });

  it("lists every legacy summary through bounded pages with a stable tie break", async () => {
    const { headers, userId } = await principal(first);
    const other = await principal(second);
    const ids = Array.from({ length: 103 }, () => randomUUID()).sort().reverse();
    const legacy = clientChart("旧档案");
    await left.query(`
      INSERT INTO saved_charts (id, user_id, name, kind, core_version, calculated_at, created_at, params_json, settings_json, result_json)
      SELECT id, $2, $3, $4, $5, $6, $6, $7, $8, $9 FROM unnest($1::text[]) AS legacy(id)
    `, [ids.slice().reverse(), userId, legacy.name, legacy.kind, legacy.coreVersion, clock,
      JSON.stringify(legacy.params), JSON.stringify(legacy.settings), JSON.stringify(legacy.result)]);
    expect((await save(second, other.headers)).statusCode).toBe(200);

    const summaries = "/api/v1/charts/summaries";
    const read = (query = "") => first.inject({ url: summaries + query, headers });
    const defaultPage = await read();
    expect(defaultPage.statusCode, defaultPage.body).toBe(200);
    expect(defaultPage.json().map((summary: { id: string }) => summary.id)).toEqual(ids.slice(0, 100));
    expect(defaultPage.json()[0]).toMatchObject({ settings: legacy.settings, revision: 0 });
    expect(defaultPage.json()[0]).not.toHaveProperty("result");

    const all: string[] = [];
    for (let offset = 0; offset < ids.length; offset += 25) {
      const response = await read(`?limit=25&offset=${offset}`);
      expect(response.statusCode, response.body).toBe(200);
      const page = response.json() as { id: string }[];
      expect(page.length).toBeLessThanOrEqual(25);
      all.push(...page.map((summary) => summary.id));
    }
    expect(all).toEqual(ids);
    expect((await read("?offset=100")).json().map((summary: { id: string }) => summary.id)).toEqual(ids.slice(100));
    expect((await read("?limit=1&kind=bazi")).json().map((summary: { id: string }) => summary.id)).toEqual(ids.slice(0, 1));
    expect((await read("?limit=25&offset=9007199254740991")).json()).toEqual([]);
    expect((await first.inject({ url: summaries + "?limit=25&offset=100", headers: other.headers })).json()).toEqual([]);
    expect((await second.inject({ url: path(ids.at(-1)!), headers })).json()).toMatchObject({ result: legacy.result });
    for (const query of ["?limit=0", "?limit=101", "?limit=2&limit=3", "?offset=-1", "?offset=1.5", "?offset=9007199254740992",
      "?offset=", "?limit=%2025", "?limit=25%0A"]) {
      const rejected = await read(query);
      expect(rejected.statusCode, query).toBe(400);
      expect(rejected.json().code).toBe("INVALID_INPUT");
    }
    expect((await first.inject({ url: summaries + "?limit=0" })).statusCode).toBe(401);
  });

  it("returns archive storage unavailable only for authenticated public archive routes", async () => {
    const { headers } = await principal(first);
    const missing = await boot(driverA, null);
    const item = path(randomUUID());
    try {
      for (const [method, url] of [
        ["GET", "/api/v1/charts/summaries?limit=25"],
        ["POST", "/api/v1/charts"],
        ["GET", item],
        ["PATCH", item],
        ["DELETE", item],
      ] as const) {
        const unauthenticated = await missing.inject({ method, url });
        expect(unauthenticated.statusCode, `${method} ${url}`).toBe(401);
        const authenticated = await missing.inject({ method, url, headers });
        expect(authenticated.statusCode, `${method} ${url}`).toBe(503);
        expect(authenticated.json().code).toBe("CLOUD_CHART_STORAGE_UNAVAILABLE");
        expect(authenticated.headers["cache-control"]).toBe("private, no-store");
      }

      for (const [method, url] of [
        ["GET", "/api/v1/charts"], ["POST", "/api/v1/charts/calculate"], ["GET", path("unknown")],
      ] as const) {
        expect((await missing.inject({ method, url, headers })).statusCode).toBe(404);
      }
    } finally {
      await stop(missing);
    }
  });

  it("uses the database idempotency key across racing saves", async () => {
    const { headers } = await principal(first);
    const same = clientChart();
    const replies = await Promise.all([save(first, headers, same), save(second, headers, { ...same, clientSaveId: same.clientSaveId.toUpperCase() })]);
    expect(replies.map((response) => response.statusCode)).toEqual([200, 200]);
    expect(replies[0]!.json()).toEqual(replies[1]!.json());
    const differs = clientChart("首次");
    const conflicting = await Promise.all([save(second, headers, differs), save(first, headers, { ...differs, name: "冲突" })]);
    expect(conflicting.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(conflicting.find((response) => response.statusCode === 409)?.json().code).toBe("SAVE_CONFLICT");
    expect((await first.inject({ url: "/api/v1/charts/summaries", headers })).json()).toHaveLength(2);
  });

  it("serializes optimistic metadata changes and stops a stale edit after deletion", async () => {
    const { headers } = await principal(first);
    const input = clientChart();
    const stored = await save(first, headers, input);
    expect(stored.statusCode, stored.body).toBe(200);
    const id = stored.json().id as string;
    const patch = (app: FastifyInstance, name: string, expectedRevision: number) => app.inject({
      method: "PATCH", url: path(id), headers, payload: { name, expectedRevision },
    });
    const modifications = await Promise.all([patch(first, "来自甲", 0), patch(second, "来自乙", 0)]);
    expect(modifications.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(modifications.find((response) => response.statusCode === 409)?.json().code).toBe("CHART_CONFLICT");
    const winner = modifications.find((response) => response.statusCode === 200)!.json();
    expect(winner).toMatchObject({ id, revision: 1, result: input.result, notes: input.notes });
    expect((await save(second, headers, input)).json()).toEqual(winner);

    let arrived!: () => void, release!: () => void;
    const atWrite = new Promise<void>((resolve) => { arrived = resolve; });
    const proceed = new Promise<void>((resolve) => { release = resolve; });
    const slow = await boot(driverA, { ...driverA,
      withTransaction: (work) => driverA.withTransaction((tx) => work({ async query(statement) {
        if (statement.text.startsWith("UPDATE saved_charts SET name") && statement.values?.[0] === id) {
          arrived();
          await proceed;
        }
        return tx.query(statement);
      } })),
    });
    const stale = patch(slow, "被删除后的写入", 1);
    try {
      await boundedWait(atWrite);
      const removed = await second.inject({ method: "DELETE", url: path(id), headers });
      expect(removed.json()).toEqual({ ok: true });
    } finally {
      release();
    }
    expect((await stale).statusCode).toBe(404);
    await stop(slow);
    expect((await first.inject({ url: path(id), headers })).statusCode).toBe(404);
  }, 12_000);

  it("reapplies the migration and opens older archives with nullable metadata without losing JSON precision", async () => {
    const { headers, userId } = await principal(first);
    const id = randomUUID();
    await left.query("INSERT INTO saved_charts (id,user_id,name,kind,core_version,calculated_at,created_at,params_json,result_json) " +
      "VALUES ($1,$2,$3,'bazi','fixture',$4,$4,$5,$6)",
    [id, userId, "既有档案", clock, JSON.stringify(clientChart().params), '{"zero":1.0,"large":9007199254740993}']);
    await left.query(archiveMigration);
    const read = await second.inject({ url: path(id), headers });
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json()).toMatchObject({ id, revision: 0, recordType: "chart", notes: "", settings: {}, updatedAt: clock });
    expect(read.body).toContain('"zero":1.0,"large":9007199254740993');
    const edit = await first.inject({ method: "PATCH", url: path(id), headers, payload: { notes: "可更新", expectedRevision: 0 } });
    expect(edit.statusCode, edit.body).toBe(200);
    expect(edit.json()).toMatchObject({ id, notes: "可更新", revision: 1 });
    expect(edit.body).toContain('"zero":1.0,"large":9007199254740993');
  });

  it("keeps private archive reads and writes fail-closed when the configured database fails", async () => {
    const { headers } = await principal(first);
    const unavailable = async () => { throw Error("Synthetic internal database details"); };
    const broken = await boot(driverA, { query: unavailable, withTransaction: unavailable });
    try {
      expect((await broken.inject({ url: "/api/v1/charts/summaries" })).statusCode).toBe(401);
      const responses = await Promise.all([broken.inject({ url: "/api/v1/charts/summaries", headers }), save(broken, headers)]);
      for (const response of responses) {
        expect(response.statusCode).toBe(503);
        expect(response.json().code).toBe("CLOUD_CHART_STORAGE_UNAVAILABLE");
        expect(response.headers["cache-control"]).toBe("private, no-store");
        expect(response.body).not.toContain("Synthetic internal");
      }
      expect((await first.inject({ url: "/api/v1/charts/summaries", headers })).json()).toEqual([]);
    } finally {
      await stop(broken);
    }
  });

  it("enforces the same owner count limit across concurrently saving workers and permits a replay at quota", async () => {
    const { headers } = await principal(first);
    const limits = { maxOwnerCharts: 1, maxOwnerBytes: 32 * 1024 * 1024, maxDatabaseBytes: 2 * 1024 ** 3 };
    const a = await boot(driverA, driverA, limits);
    const b = await boot(driverB, driverB, limits);
    try {
      const inputs = [clientChart("甲"), clientChart("乙")];
      const replies = await Promise.all([save(a, headers, inputs[0]!), save(b, headers, inputs[1]!)]);
      expect(replies.map((response) => response.statusCode).sort()).toEqual([200, 413]);
      expect(replies.find((response) => response.statusCode === 413)?.json().code).toBe("CLOUD_CHART_LIMIT_REACHED");
      const index = replies.findIndex((response) => response.statusCode === 200);
      const winner = replies[index]!.json();
      expect((await save(b, headers, inputs[index]!)).json()).toEqual(winner);
      const changed = await save(b, headers, { ...inputs[index]!, name: "被改写" });
      expect(changed.statusCode).toBe(409);
      expect(changed.json().code).toBe("SAVE_CONFLICT");
      expect((await a.inject({ url: "/api/v1/charts/summaries", headers })).json()).toEqual([expect.objectContaining({ id: winner.id })]);
    } finally {
      await Promise.all([stop(a), stop(b)]);
    }
  });

  it.each([
    { mode: "owner bytes", limits: { maxOwnerCharts: 100, maxOwnerBytes: 1, maxDatabaseBytes: 2 * 1024 ** 3 },
      status: 413, code: "CLOUD_CHART_LIMIT_REACHED" },
    { mode: "database capacity", limits: { maxOwnerCharts: 100, maxOwnerBytes: 32 * 1024 * 1024, maxDatabaseBytes: 1 },
      status: 507, code: "CLOUD_CHART_CAPACITY_REACHED" },
  ])("preserves archive replay, shrink and delete at the $mode limit", async ({ limits, status, code }) => {
    const { headers } = await principal(first);
    const input = clientChart();
    const saved = await save(first, headers, input);
    expect(saved.statusCode, saved.body).toBe(200);
    const original = saved.json();
    const restricted = await boot(driverB, driverB, limits);
    try {
      const rejected = await save(restricted, headers);
      expect(rejected.statusCode, rejected.body).toBe(status);
      expect(rejected.json().code).toBe(code);
      expect((await save(restricted, headers, input)).json()).toEqual(original);
      const patch = (notes: string, revision: number) => restricted.inject({
        method: "PATCH", url: path(original.id), headers, payload: { notes, expectedRevision: revision },
      });
      const larger = await patch(original.notes.repeat(2), 0);
      expect(larger.statusCode, larger.body).toBe(status);
      expect(larger.json().code).toBe(code);
      const shrink = await patch("", 0);
      expect(shrink.statusCode, shrink.body).toBe(200);
      expect(shrink.json()).toMatchObject({ notes: "", revision: 1, result: input.result });
      expect((await save(restricted, headers, input)).json()).toEqual(shrink.json());
      expect((await restricted.inject({ method: "DELETE", url: path(original.id), headers })).json()).toEqual({ ok: true });
      expect((await restricted.inject({ url: "/api/v1/charts/summaries", headers })).json()).toEqual([]);
    } finally {
      await stop(restricted);
    }
  });

  it("shares the database growth lock with conversation writes", async () => {
    if (!conversationTable) throw Error("Missing conversation schema in the production initializer");
    await left.query(conversationTable);
    const { userId, headers } = await principal(first);
    let acquired!: () => void, release!: () => void, attempted!: () => void;
    const chatLock = new Promise<void>((resolve) => { acquired = resolve; });
    const releaseChat = new Promise<void>((resolve) => { release = resolve; });
    const chartLock = new Promise<void>((resolve) => { attempted = resolve; });
    const isGrowthLock = (text: string) => text.startsWith("SELECT pg_advisory_xact_lock(");
    const chat = createPgConversationStore({ ...driverA,
      withTransaction: (work) => driverA.withTransaction((tx) => work({ async query(statement) {
        const result = await tx.query(statement);
        if (isGrowthLock(statement.text)) {
          acquired();
          await releaseChat;
        }
        return result;
      } })),
    });
    const paused = await boot(driverB, { ...driverB,
      withTransaction: (work) => driverB.withTransaction((tx) => work({ query(statement) {
        if (isGrowthLock(statement.text)) attempted();
        return tx.query(statement);
      } })),
    });
    const id = randomUUID();
    const pendingChat = chat.save(userId, id, { expectedRevision: 0,
      session: { id, title: "合成对话", createdAt: 1, updatedAt: 1, messages: [] } });
    let pendingChart: ReturnType<typeof save> | undefined;
    try {
      await boundedWait(chatLock);
      pendingChart = save(paused, headers);
      await boundedWait(chartLock);
      const check = await admin.query("SELECT pg_try_advisory_xact_lock(1953655137, 1936286770) AS acquired");
      expect(check.rows).toEqual([{ acquired: false }]);
    } finally {
      release();
    }
    expect((await pendingChat).revision).toBe(1);
    expect((await pendingChart)?.statusCode).toBe(200);
    await stop(paused);
  }, 12_000);
});
