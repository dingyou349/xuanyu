import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgChatQuota } from "../src/ai/chatQuota.js";
import { createPgTrialQuota } from "../src/ai/trial.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

// The suite only runs against the named, synthetic trial test database.
const suite = process.env.HOROSA_TEST_TRIAL_DB === "1" ? describe : describe.skip;
suite("durable anonymous trial counters", () => {
  const schema = `trial_test_${randomUUID().replace(/-/g, "")}`;
  const connection = { host: "127.0.0.1", port: 15433, database: "horosa_trial_test",
    user: "horosa_trial_test", password: "synthetic-trial-test-only", max: 20, connectionTimeoutMillis: 5000 };
  const admin = new pg.Pool(connection);
  let pool: pg.Pool;
  let created = false;
  const secret = "synthetic-trial-hmac-secret-at-least-32-bytes";
  const device = () => randomBytes(32).toString("base64url");
  const quota = () => createPgTrialQuota(createNodePgDriver(pool), secret,
    { globalDailyLimit: 200, globalTrialLimit: 500, identityLimit: 5 });
  const limited = (result: PromiseSettledResult<unknown>) => result.status === "rejected" && result.reason?.code === "AI_TRIAL_LIMIT_EXCEEDED";
  beforeAll(async () => {
    const identity = await admin.query("SELECT current_database() AS db, current_user AS role");
    expect(identity.rows[0]).toEqual({ db: "horosa_trial_test", role: "horosa_trial_test" });
    await admin.query(`CREATE SCHEMA ${schema}`); created = true;
    pool = new pg.Pool({ ...connection, options: `-c search_path=${schema}` });
    await pool.query(readFileSync(new URL("../../../scripts/initialize-ai-postgres.sql", import.meta.url), "utf8"));
    await pool.query((readFileSync(new URL("../migrations/ai/202611110001_trial.sql", import.meta.url), "utf8").split("-- Down Migration")[0])!);
  }, 30_000);
  beforeEach(async () => { await pool.query("DELETE FROM ai_trial_usage"); await pool.query("DELETE FROM ai_chat_daily_usage"); });
  afterAll(async () => {
    if (pool) await pool.end();
    if (created) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }, 30_000);

  it("serializes simultaneous requests to the fifth device use across networks", async () => {
    const id = device(), q = quota();
    for (let i = 1; i <= 4; i++) await q.reserve(id, `198.51.100.${i}`);
    const results = await Promise.allSettled([5, 6, 7, 8].map((i) => quota().reserve(id, `198.51.100.${i}`)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(limited)).toHaveLength(3);
    const daily = await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id = ''");
    expect(daily.rows[0].request_count).toBe(5);
    const records = await pool.query("SELECT scope, subject, request_count FROM ai_trial_usage");
    expect(records.rows.some((row) => row.subject === id || String(row.subject).includes("198.51.100"))).toBe(false);
    expect(records.rows.find((row) => row.scope === "global").request_count).toBe(5);
  }, 30_000);

  it("limits a shared network across devices, including IPv6 interface changes", async () => {
    for (let i = 1; i <= 5; i++) await quota().reserve(device(), `2001:db8:1234:abcd::${i}`);
    await expect(quota().reserve(device(), "2001:0db8:1234:abcd:ffff::1")).rejects.toMatchObject({ code: "AI_TRIAL_LIMIT_EXCEEDED" });
    await quota().reserve(device(), "2001:db8:1234:abce::1");
    expect((await pool.query("SELECT request_count FROM ai_trial_usage WHERE scope='global'")).rows[0].request_count).toBe(6);
  }, 30_000);

  it("allows only the 500th trial under concurrency without disabling registered users", async () => {
    await pool.query("INSERT INTO ai_trial_usage (scope, subject, request_count) VALUES ('global', '', 499)");
    const results = await Promise.allSettled([1, 2, 3].map((i) => quota().reserve(device(), `192.0.2.${i}`)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(limited)).toHaveLength(2);
    await createPgChatQuota(createNodePgDriver(pool), { userDailyLimit: 10, globalDailyLimit: 200 }).reserve("registered-user");
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id = ''")).rows[0].request_count).toBe(2);
  }, 30_000);

  it("does not consume trial allowance when the shared daily quota is exhausted", async () => {
    await pool.query("INSERT INTO ai_chat_daily_usage VALUES ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, '', 200)");
    await expect(quota().reserve(device(), "192.0.2.1")).rejects.toMatchObject({ code: "AI_DAILY_QUOTA_EXCEEDED" });
    expect((await pool.query("SELECT * FROM ai_trial_usage")).rows).toEqual([]);
  });
});
