import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgConversationStore } from "../src/ai/conversations.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

const suite = process.env.HOROSA_TEST_QUOTA_DB === "1" ? describe : describe.skip;
suite("PostgreSQL conversation storage limits", () => {
  const schema = `conversation_limit_${randomUUID().replace(/-/g, "")}`;
  const connection = { host: "127.0.0.1", port: 15432, database: "horosa_quota_test",
    user: "horosa_test", password: "synthetic-test-only", max: 10, connectionTimeoutMillis: 5000 };
  const admin = new pg.Pool(connection);
  let pool: pg.Pool;
  let created = false;
  const limits = { maxConversations: 2, maxOwnerBytes: 1100, maxConversationBytes: 1000, maxDatabaseBytes: 1_000_000_000 };
  const session = (id: string, content = "hello") => ({ id, title: "测试", createdAt: 1, updatedAt: 2,
    messages: [{ id: "m", role: "user", content, createdAt: 2 }] });
  const store = () => createPgConversationStore(createNodePgDriver(pool), limits);
  beforeAll(async () => {
    expect((await admin.query("SELECT current_database() AS db, current_user AS role")).rows[0])
      .toEqual({ db: "horosa_quota_test", role: "horosa_test" });
    await admin.query(`CREATE SCHEMA ${schema}`); created = true;
    pool = new pg.Pool({ ...connection, options: `-c search_path=${schema}` });
    await pool.query(readFileSync(new URL("../../../scripts/initialize-ai-postgres.sql", import.meta.url), "utf8"));
  }, 30_000);
  beforeEach(async () => { await pool.query("DELETE FROM ai_chat_conversations"); });
  afterAll(async () => {
    if (pool) await pool.end();
    if (created) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }, 30_000);

  it("keeps per-account count safe under concurrent inserts and allows updates at the limit", async () => {
    const attempts = await Promise.allSettled(["a", "b", "c"].map(id => store().save("alice", id, { expectedRevision: 0, session: session(id) })));
    expect(attempts.filter(a => a.status === "fulfilled").length).toBeLessThanOrEqual(2);
    const rows = await store().list("alice");
    for (const id of ["a", "b", "c"].filter(id => !rows.some(r => r.session.id === id)).slice(0, 2 - rows.length)) {
      await store().save("alice", id, { expectedRevision: 0, session: session(id) });
    }
    const current = await store().list("alice");
    expect(current).toHaveLength(2);
    const unused = ["a", "b", "c"].find(id => !current.some(r => r.session.id === id))!;
    await expect(store().save("alice", unused, { expectedRevision: 0, session: session(unused) }))
      .rejects.toMatchObject({ code: "AI_HISTORY_LIMIT_REACHED" });
    const id = String(current[0]!.session.id);
    expect((await store().save("alice", id, { expectedRevision: 1, session: session(id, "updated") })).revision).toBe(2);
    await expect(store().save("alice", id, { expectedRevision: 1, session: session(id) }))
      .rejects.toMatchObject({ code: "AI_CONVERSATION_CONFLICT" });
    await store().save("bob", unused, { expectedRevision: 0, session: session(unused) });
    expect(await store().list("bob")).toHaveLength(1);
  }, 30_000);

  it("bounds actual UTF-8 payload, per-account total, and database growth", async () => {
    await expect(store().save("alice", "big", { expectedRevision: 0, session: session("big", "字".repeat(400)) }))
      .rejects.toMatchObject({ code: "AI_HISTORY_LIMIT_REACHED" });
    await store().save("alice", "a", { expectedRevision: 0, session: session("a", "字".repeat(180)) });
    await expect(store().save("alice", "b", { expectedRevision: 0, session: session("b", "字".repeat(180)) }))
      .rejects.toMatchObject({ code: "AI_HISTORY_LIMIT_REACHED" });
    const full = createPgConversationStore(createNodePgDriver(pool), { ...limits, maxDatabaseBytes: 1 });
    await expect(full.save("bob", "new", { expectedRevision: 0, session: session("new") }))
      .rejects.toMatchObject({ code: "AI_HISTORY_CAPACITY_REACHED" });
    expect((await full.save("alice", "a", { expectedRevision: 1, session: session("a", "short") })).revision).toBe(2);
  }, 30_000);
});
