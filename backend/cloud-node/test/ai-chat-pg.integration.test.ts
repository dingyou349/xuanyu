import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createPgConversationStore } from "../src/ai/conversations.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;

suite("Node account and chat against PostgreSQL", () => {
  const database = new URL(databaseUrl ?? "postgresql://127.0.0.1/test");
  const pool = new pg.Pool({ host: database.hostname, port: Number(database.port || 5432),
    database: database.pathname.slice(1), user: process.env.HOROSA_TEST_PG_USER,
    password: process.env.HOROSA_TEST_PG_PASSWORD, max: 5 });
  const driver = createNodePgDriver(pool);
  const ownerIds: string[] = [];
  const emailPrefix = `ai-node-test-${randomUUID()}`;
  const authEnv = { HOROSA_JWT_SECRET: "node-integration-signing-secret-at-least-32-bytes", HOROSA_BCRYPT_COST: "4" };
  const chatConfig = () => ({ endpoint: "https://example.test/chat/completions", apiKey: "test-server-key",
    model: "fixture-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });
  const chatFetch: typeof fetch = async (_url, init) => {
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-server-key");
    return new Response('data: {"choices":[{"delta":{"content":"你好"}}]}\n\ndata: [DONE]\n\n',
      { status: 200, headers: { "Content-Type": "text/event-stream" } });
  };
  async function server() {
    return buildServer({ logger: { level: "error" }, auth: createPersistentAuthRuntime({ driver, env: authEnv }),
      chatStore: createPgConversationStore(driver), chatConfig, chatFetch });
  }
  afterAll(async () => {
    // Only rows belonging to accounts created by this test are removed.
    for (const owner of ownerIds) {
      await pool.query("DELETE FROM ai_chat_conversations WHERE owner_id = $1", [owner]);
      await pool.query("DELETE FROM sessions WHERE user_id = $1", [owner]);
      await pool.query("DELETE FROM accounts WHERE id = $1", [owner]);
    }
    await pool.end();
  });

  it("persists identities, isolates conversations, resolves concurrent writes and streams through Node", async () => {
    let app = await server();
    const register = async (suffix: string) => {
      const response = await app.inject({ method: "POST", url: "/api/v1/auth/register",
        payload: { email: `${emailPrefix}-${suffix}@example.test`, password: "Synthetic-42!", displayName: "Test" } });
      expect(response.statusCode).toBe(200);
      const body = response.json(); ownerIds.push(body.user.id); return body;
    };
    const alice = await register("a"), bob = await register("b");
    const auth = (token: string) => ({ authorization: `Bearer ${token}` });
    const session = { id: `conversation-${randomUUID()}`, title: "测试", createdAt: 1, updatedAt: 2,
      messages: [{ id: "m1", role: "user", content: "hello", createdAt: 1 }] };
    const save = (token: string, revision: number, value = session) => app.inject({ method: "POST",
      url: `/api/v1/ai/conversations/${session.id}`, headers: auth(token),
      payload: { expectedRevision: revision, session: value } });
    expect((await save(alice.accessToken, 0)).json().revision).toBe(1);
    expect((await app.inject({ url: "/api/v1/ai/conversations", headers: auth(bob.accessToken) })).json()).toEqual([]);
    const writes = await Promise.all([save(alice.accessToken, 1), save(alice.accessToken, 1)]);
    expect(writes.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const stream = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers: auth(alice.accessToken),
      payload: { messages: [{ role: "user", content: "hi" }] } });
    expect(stream.statusCode).toBe(200);
    expect(stream.body).toContain("你好");
    expect(stream.body).toContain("[DONE]");
    expect(stream.body).not.toContain("test-server-key");
    await app.close();

    app = await server();
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login",
      payload: { email: `${emailPrefix}-a@example.test`, password: "Synthetic-42!" } });
    expect(login.statusCode).toBe(200);
    expect(login.json().user.id).toBe(alice.user.id);
    const list = await app.inject({ url: "/api/v1/ai/conversations", headers: auth(login.json().accessToken) });
    expect(list.json()).toEqual([{ revision: 2, session }]);
    const refresh = login.json().refreshToken;
    const rotations = await Promise.all([1, 2].map(() => app.inject({ method: "POST", url: "/api/v1/auth/refresh", payload: { refreshToken: refresh } })));
    expect(rotations.map((r) => r.statusCode).sort()).toEqual([200, 401]);
    await app.close();
  });
});
