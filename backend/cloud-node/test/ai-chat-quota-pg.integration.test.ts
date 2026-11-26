import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPgChatQuota } from "../src/ai/chatQuota.js";
import { createPgConversationStore } from "../src/ai/conversations.js";
import { buildServer } from "../src/app.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createPgAuthThrottle } from "../src/auth/throttle.js";
import { loadConfig } from "../src/config.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import type { PgTransactionalDriver } from "../src/repos/pg/driver.js";

// This suite only targets the dedicated synthetic database created for this test.
const suite = process.env.HOROSA_TEST_QUOTA_DB === "1" ? describe : describe.skip;
suite("PostgreSQL daily chat quotas", () => {
  const schema = `quota_test_${randomUUID().replace(/-/g, "")}`;
  const connection = { host: "127.0.0.1", port: 15432, database: "horosa_quota_test",
    user: "horosa_test", password: "synthetic-test-only", max: 12, connectionTimeoutMillis: 5000 };
  const admin = new pg.Pool(connection);
  let pool: pg.Pool;
  let schemaCreated = false;
  const limits = { userDailyLimit: 10, globalDailyLimit: 200 };
  const quotaError = (result: PromiseSettledResult<void>) =>
    result.status === "rejected" && result.reason?.code === "AI_DAILY_QUOTA_EXCEEDED";

  beforeAll(async () => {
    const identity = await admin.query("SELECT current_database() AS db, current_user AS role");
    expect(identity.rows[0]).toEqual({ db: "horosa_quota_test", role: "horosa_test" });
    await admin.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    pool = new pg.Pool({ ...connection, options: `-c search_path=${schema}` });
    const initialization = readFileSync(new URL("../../../scripts/initialize-ai-postgres.sql", import.meta.url), "utf8");
    await pool.query(initialization);
    const migration = readFileSync(new URL("../migrations/ai/202611100001_chat_quota.sql", import.meta.url), "utf8");
    await pool.query(migration.split("-- Down Migration")[0] ?? "");
  }, 30_000);

  beforeEach(async () => { await pool.query("DELETE FROM ai_chat_daily_usage"); });

  afterAll(async () => {
    if (pool) await pool.end();
    if (schemaCreated) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }, 30_000);

  it("serializes concurrent account reservations and rolls back the global counter on account limit", async () => {
    await pool.query(`INSERT INTO ai_chat_daily_usage VALUES
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, '', 5),
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, 'alice', 9)`);
    const driver = createNodePgDriver(pool);
    const first = createPgChatQuota(driver, limits), second = createPgChatQuota(driver, limits);
    const result = await Promise.allSettled([first.reserve("alice"), second.reserve("alice"),
      first.reserve("alice"), second.reserve("alice")]);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(result.filter(quotaError)).toHaveLength(3);
    const rows = await pool.query("SELECT owner_id, request_count FROM ai_chat_daily_usage ORDER BY owner_id");
    expect(rows.rows).toEqual([{ owner_id: "", request_count: 6 }, { owner_id: "alice", request_count: 10 }]);
    // A newly constructed adapter must see the persisted count, not start over.
    await expect(createPgChatQuota(driver, limits).reserve("alice")).rejects.toMatchObject({ code: "AI_DAILY_QUOTA_EXCEEDED" });
    await second.reserve("bob");
    const global = await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id = $1", [""]);
    expect(global.rows[0].request_count).toBe(7);
  }, 30_000);

  it("admits only the 200th global request across different accounts and instances", async () => {
    await pool.query(`INSERT INTO ai_chat_daily_usage VALUES
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, '', 199)`);
    const driver = createNodePgDriver(pool);
    const result = await Promise.allSettled(["a", "b", "c", "d"].map((owner) =>
      createPgChatQuota(driver, limits).reserve(owner)));
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(result.filter(quotaError)).toHaveLength(3);
    const rows = await pool.query("SELECT owner_id, request_count FROM ai_chat_daily_usage ORDER BY owner_id");
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[0]).toEqual({ owner_id: "", request_count: 200 });
    expect(rows.rows[1]?.request_count).toBe(1);
  }, 30_000);

  it("uses Shanghai calendar days and ignores the previous day's exhausted counters", async () => {
    await pool.query(`INSERT INTO ai_chat_daily_usage VALUES
      (((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date - 1), '', 200),
      (((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date - 1), 'alice', 10)`);
    await createPgChatQuota(createNodePgDriver(pool), limits).reserve("alice");
    const rows = await pool.query(`SELECT quota_day::text AS day, owner_id, request_count
      FROM ai_chat_daily_usage WHERE quota_day = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date ORDER BY owner_id`);
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date());
    const value = (type: string) => parts.find((part) => part.type === type)?.value;
    const today = `${value("year")}-${value("month")}-${value("day")}`;
    expect(rows.rows).toEqual([{ day: today, owner_id: "", request_count: 1 }, { day: today, owner_id: "alice", request_count: 1 }]);
  }, 30_000);

  it("rolls back the global reservation if the account write fails", async () => {
    const driver = createNodePgDriver(pool);
    const failing: PgTransactionalDriver = { query: driver.query,
      withTransaction: (work) => driver.withTransaction(async (tx) => {
        return work({ query: (statement) => {
          // Target the account INSERT itself. Switch validation adds queries
          // before the global reservation, so ordinal call counts no longer
          // exercise rollback of an already reserved global attempt.
          if (statement.text.includes("INSERT INTO ai_chat_daily_usage") && statement.values?.[0] === "alice")
            throw new Error("synthetic storage failure");
          return tx.query(statement);
        } });
      }),
    };
    await expect(createPgChatQuota(failing, limits).reserve("alice")).rejects.toThrow("synthetic storage failure");
    const rows = await pool.query("SELECT owner_id FROM ai_chat_daily_usage");
    expect(rows.rows).toEqual([]);
  }, 30_000);

  it("fails rather than holding a chat slot indefinitely when the global quota row is locked", async () => {
    const held = await pool.connect();
    await held.query("BEGIN");
    await held.query(`INSERT INTO ai_chat_daily_usage VALUES
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, '', 1)`);
    const release = setTimeout(() => { void held.query("ROLLBACK").catch(() => undefined); }, 7000);
    try {
      await expect(createPgChatQuota(createNodePgDriver(pool), limits).reserve("alice"))
        .rejects.toThrow("PostgreSQL operation failed");
    } finally {
      clearTimeout(release);
      await held.query("ROLLBACK");
      held.release();
    }
  }, 25_000);

  it("keeps the quota across a server restart and isolates a second signed-in account", async () => {
    const driver = createNodePgDriver(pool);
    const env = { HOROSA_JWT_SECRET: "synthetic-integration-signing-secret-at-least-32-bytes", HOROSA_BCRYPT_COST: "4" };
    const configuration = () => ({ endpoint: "https://fixture.example/chat/completions", apiKey: "synthetic-key",
      model: "fixture-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 10_000 });
    let upstreamCalls = 0;
    const chatFetch: typeof fetch = async () => {
      upstreamCalls += 1;
      return new Response('data: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } });
    };
    const server = () => buildServer({ config: loadConfig({ env: { NODE_ENV: "production" } }),
      auth: createPersistentAuthRuntime({ driver, env }), authThrottle: createPgAuthThrottle(driver, env.HOROSA_JWT_SECRET),
      chatStore: createPgConversationStore(driver), chatQuota: createPgChatQuota(driver, limits),
      chatConfig: configuration, chatFetch });
    let app = await server();
    try {
      const register = async (email: string) => app.inject({ method: "POST", url: "/api/v1/auth/register",
        payload: { email, password: "Synthetic-42!", displayName: "Test" } });
      const alice = await register("quota-alice@example.test");
      expect(alice.statusCode).toBe(200);
      const id = alice.json().user.id as string;
      const aliceHeaders = { authorization: `Bearer ${alice.json().accessToken}` };
      const session = { id: "alice-chat", title: "Alice", createdAt: 1, updatedAt: 1, messages: [] };
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/conversations/alice-chat", headers: aliceHeaders,
        payload: { expectedRevision: 0, session } })).statusCode).toBe(200);
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/analyses", headers: aliceHeaders, payload: {} })).statusCode).toBe(404);
      await pool.query(`INSERT INTO ai_chat_daily_usage VALUES
        ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, '', 9),
        ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, $1, 9)`, [id]);
      const request = (token: string) => ({ method: "POST" as const, url: "/api/v1/ai/chat/stream",
        headers: { authorization: `Bearer ${token}` }, payload: { messages: [{ role: "user", content: "hello" }] } });
      expect((await app.inject(request(alice.json().accessToken))).statusCode).toBe(200);
      await app.close();
      app = await server();
      const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload:
        { email: "quota-alice@example.test", password: "Synthetic-42!" } });
      expect(login.statusCode).toBe(200);
      const restored = await app.inject({ url: "/api/v1/ai/conversations", headers: { authorization: `Bearer ${login.json().accessToken}` } });
      expect(restored.json()).toEqual([{ revision: 1, session }]);
      const limited = await app.inject(request(login.json().accessToken));
      expect(limited.statusCode).toBe(429);
      expect(limited.body).toContain("您的今日模型调用次数已达上限");
      const bob = await register("quota-bob@example.test");
      expect(bob.statusCode).toBe(200);
      const bobList = await app.inject({ url: "/api/v1/ai/conversations", headers: { authorization: `Bearer ${bob.json().accessToken}` } });
      expect(bobList.json()).toEqual([]);
      expect((await app.inject(request(bob.json().accessToken))).statusCode).toBe(200);
      expect(upstreamCalls).toBe(2);
      const rows = await pool.query("SELECT owner_id, request_count FROM ai_chat_daily_usage WHERE owner_id = $1", [""]);
      expect(rows.rows).toEqual([{ owner_id: "", request_count: 11 }]);
    } finally { await app.close(); }
  }, 90_000);
});
