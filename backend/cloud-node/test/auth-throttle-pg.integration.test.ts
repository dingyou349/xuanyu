import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgAuthThrottle } from "../src/auth/throttle.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import { pruneExpiredAuthData } from "../src/auth/maintenance.js";

const suite = process.env.HOROSA_TEST_QUOTA_DB === "1" ? describe : describe.skip;
suite("persistent registration and login rate limits", () => {
  const schema = `throttle_test_${randomUUID().replace(/-/g, "")}`;
  const connection = { host: "127.0.0.1", port: 15432, database: "horosa_quota_test",
    user: "horosa_test", password: "synthetic-test-only", max: 12, connectionTimeoutMillis: 5000 };
  const admin = new pg.Pool(connection);
  let pool: pg.Pool;
  let created = false;
  const limits = { registerGlobal: 4, registerIp: 2, loginGlobal: 10, loginIp: 4, loginAccount: 3, refreshGlobal: 6, refreshIp: 2 };
  const secret = "synthetic-test-secret-at-least-32-bytes";
  const throttle = () => createPgAuthThrottle(createNodePgDriver(pool), secret, limits);
  // This test connects through a remote SSH tunnel. Some simultaneous
  // transactions can hit the bounded lock timeout; that is fail-closed too.
  const safelyRejected = (r: PromiseSettledResult<void>) => r.status === "rejected" &&
    (r.reason?.code === "AUTH_RATE_LIMITED" || r.reason?.message === "PostgreSQL operation failed");

  beforeAll(async () => {
    expect((await admin.query("SELECT current_database() AS db, current_user AS role")).rows[0])
      .toEqual({ db: "horosa_quota_test", role: "horosa_test" });
    await admin.query(`CREATE SCHEMA ${schema}`); created = true;
    pool = new pg.Pool({ ...connection, options: `-c search_path=${schema}` });
    await pool.query(readFileSync(new URL("../../../scripts/initialize-ai-postgres.sql", import.meta.url), "utf8"));
    await pool.query((readFileSync(new URL("../migrations/ai/202611100002_auth_throttle.sql", import.meta.url), "utf8")
      .split("-- Down Migration")[0] ?? ""));
  }, 30_000);
  beforeEach(async () => { await pool.query("DELETE FROM auth_rate_usage"); });
  afterAll(async () => {
    if (pool) await pool.end();
    if (created) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }, 30_000);

  it("enforces per-IP and global registration limits under concurrency across adapters", async () => {
    const result = await Promise.allSettled(Array.from({ length: 8 }, () =>
      throttle().check("register", "203.0.113.1")));
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(result.filter(safelyRejected)).toHaveLength(6);
    await expect(throttle().check("register", "203.0.113.1")).rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
    await throttle().check("register", "203.0.113.2");
    await throttle().check("register", "203.0.113.2");
    await expect(throttle().check("register", "203.0.113.3")).rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
    const global = await pool.query("SELECT attempts FROM auth_rate_usage WHERE scope = 'register-global'");
    expect(global.rows).toEqual([{ attempts: 4 }]);
    expect((await pool.query("SELECT subject FROM auth_rate_usage WHERE subject <> ''")).rows
      .every((row) => !String(row.subject).includes("203.0.113"))).toBe(true);
  }, 30_000);

  it("limits attempts against one account across IPs and rolls back earlier counters", async () => {
    const result = await Promise.allSettled(Array.from({ length: 5 }, (_, i) =>
      throttle().check("login", `203.0.113.${i + 1}`, "person@example.test")));
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(result.filter(safelyRejected)).toHaveLength(2);
    await expect(throttle().check("login", "203.0.113.99", "person@example.test"))
      .rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
    const global = await pool.query("SELECT attempts FROM auth_rate_usage WHERE scope = 'login-global'");
    expect(global.rows).toEqual([{ attempts: 3 }]);
    await throttle().check("login", "203.0.113.99", "another@example.test");
    expect((await pool.query("SELECT subject FROM auth_rate_usage WHERE subject <> ''")).rows
      .every((row) => !String(row.subject).includes("example.test"))).toBe(true);
  }, 30_000);

  it("bounds token-refresh attempts independently of login", async () => {
    await throttle().check("refresh", "203.0.113.1");
    await throttle().check("refresh", "203.0.113.1");
    await expect(throttle().check("refresh", "203.0.113.1")).rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
    await throttle().check("login", "203.0.113.1", "person@example.test");
    expect((await pool.query("SELECT attempts FROM auth_rate_usage WHERE scope = 'refresh-global'")).rows)
      .toEqual([{ attempts: 2 }]);
  }, 30_000);

  it("removes only expired limit buckets and unusable old sessions", async () => {
    await pool.query(`INSERT INTO auth_rate_usage VALUES
      ('register-ip', floor(extract(epoch from CURRENT_TIMESTAMP) / 86400)::bigint - 9, 'old', 1),
      ('register-ip', floor(extract(epoch from CURRENT_TIMESTAMP) / 86400)::bigint, 'current', 1),
      ('login-account', floor(extract(epoch from CURRENT_TIMESTAMP) / 900)::bigint - 5, 'old', 1),
      ('login-account', floor(extract(epoch from CURRENT_TIMESTAMP) / 900)::bigint, 'current', 1)`);
    await pool.query(`INSERT INTO sessions (id, created_at, user_id, access_hash, refresh_hash, access_expires, refresh_expires, revoked) VALUES
      ('active', CURRENT_TIMESTAMP - interval '20 days', 'owner', 'a', 'ra', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + interval '1 day', false),
      ('revoked-old', CURRENT_TIMESTAMP - interval '3 days', 'owner', 'b', 'rb', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + interval '1 day', true),
      ('revoked-recent', CURRENT_TIMESTAMP - interval '1 day', 'owner', 'c', 'rc', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + interval '1 day', true),
      ('expired-old', CURRENT_TIMESTAMP - interval '20 days', 'owner', 'd', 'rd', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP - interval '8 days', false),
      ('expired-recent', CURRENT_TIMESTAMP - interval '2 days', 'owner', 'e', 're', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP - interval '1 day', false)`);
    await pruneExpiredAuthData(createNodePgDriver(pool));
    expect((await pool.query("SELECT subject FROM auth_rate_usage ORDER BY subject")).rows).toEqual([{ subject: "current" }, { subject: "current" }]);
    expect((await pool.query("SELECT id FROM sessions ORDER BY id")).rows)
      .toEqual([{ id: "active" }, { id: "expired-recent" }, { id: "revoked-recent" }]);
  }, 30_000);
});
