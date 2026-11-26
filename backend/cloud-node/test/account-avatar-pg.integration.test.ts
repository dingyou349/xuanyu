import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { FastifyInstance } from "fastify";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer, type BuildServerOptions } from "../src/app.js";
import { assertAccountAvatarStorage, createAccountAvatarRuntime, recordProviderAvatar } from "../src/auth/accountAvatar.js";
import type { OAuthProviderName } from "../src/auth/oauth.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { query } from "../src/repos/pg/driver.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

const databaseUrl = process.env.HOROSA_OAUTH_TEST_PG_URL;
const env = { HOROSA_JWT_SECRET: "synthetic-account-avatar-test-signing-key", HOROSA_BCRYPT_COST: "4" };
const avatarPath = "/api/v1/me/avatar";
const password = "fixture-local-password";
const githubUrl = "https://avatars.githubusercontent.com/u/1182";
const googleUrl = "https://lh3.googleusercontent.com/a/avatar-fixture";
const discordUrl = "https://cdn.discordapp.com/avatars/123456789012345678/0123456789abcdef0123456789abcdef.png";
const qqUrl = "https://q.qlogo.cn/qqapp/12345678/AAAABBBBCCCCDDDDEEEEFFFFAAAABBBB/100";
const linuxDoUrl = "https://cdn3.linux.do/user_avatar/linux.do/fixture/128/42.png";
const jpegPrefix = "data:image/jpeg;base64,";
// Pillow-encoded 2×2 RGB JPEG fixtures, sequential and progressive.
const jpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0" +
  "Hyc5PTgyPC4zNDL/2wBDAQgJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy" +
  "MjL/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAA" +
  "AAAAAAAAAAAAAwT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCIBkz/2Q==", "base64");
const progressive = jpegPrefix +
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0" +
  "Hyc5PTgyPC4zNDL/2wBDAQgJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy" +
  "MjL/wgARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAVAQEBAAAAAAAAAAAAAAAAAAACA//aAAwDAQACEAMQ" +
  "AAABgOX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAn//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AX//xAAUEQEA" +
  "AAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AX//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/An//xAAUEAEAAAAAAAAAAAAAAAAA" +
  "AAAA/9oACAEBAAE/IX//2gAMAwEAAgADAAAAEAf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EH//xAAUEQEAAAAAAAAAAAAA" +
  "AAAAAAAA/9oACAECAQE/EH//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EH//2Q==";
const image = jpegPrefix + jpeg.toString("base64");

function jpegWithLength(length: number): string {
  const comment = Buffer.alloc(length - jpeg.length);
  comment[0] = 0xff;
  comment[1] = 0xfe;
  comment.writeUInt16BE(comment.length - 2, 2);
  return jpegPrefix + Buffer.concat([jpeg.subarray(0, 2), comment, jpeg.subarray(2)]).toString("base64");
}

describe.runIf(Boolean(databaseUrl))("PostgreSQL account avatar", () => {
  const schema = "horosa_account_avatar_" + randomUUID().replaceAll("-", "");
  let administrative: Pool;
  let pool: Pool;
  let schemaCreated = false;
  let driver: ReturnType<typeof createNodePgDriver>;
  let auth: ReturnType<typeof createPersistentAuthRuntime>;
  let existing: Awaited<ReturnType<typeof registered>>;

  async function migrate(file: string) {
    const sql = await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8");
    await pool.query(sql.split("-- Down Migration")[0]!);
  }

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" || url.username !== "horosa_test" ||
        !/^\/horosa_test_[a-z0-9_]+$/.test(url.pathname) || url.search || url.hash) {
      throw Error("Account avatar tests require a dedicated loopback PostgreSQL fixture");
    }
    administrative = new Pool({ connectionString: url.href });
    await administrative.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    pool = new Pool({ connectionString: url.href, options: `-c search_path=${schema}` });
    await migrate("1700000000000_baseline.sql");
    await migrate("auth/001_oauth.sql");
    await migrate("auth/003_google_oauth.sql");
    driver = createNodePgDriver(pool);
    auth = createPersistentAuthRuntime({ driver, env });
    existing = await registered("before-avatar@example.test");
    await expect(assertAccountAvatarStorage(driver)).rejects.toThrow("PostgreSQL operation failed");
    await migrate("auth/004_account_avatars.sql");
    await migrate("auth/004_account_avatars.sql");
    await assertAccountAvatarStorage(driver);
    await migrate("auth/005_discord_oauth.sql");
    await migrate("auth/006_qq_oauth.sql");
    await migrate("auth/007_linuxdo_oauth.sql");
  });

  afterAll(async () => {
    await pool?.end();
    if (schemaCreated) await administrative.query(`DROP SCHEMA ${schema} CASCADE`);
    await administrative?.end();
  });

  function registered(email: string) {
    return auth.service.register({ email, password, displayName: "Avatar Fixture" });
  }

  function server(options: BuildServerOptions = {}): Promise<FastifyInstance> {
    return buildServer({ publicApi: true, auth, authThrottle: { check: async () => {} },
      chatQuota: { reserve: async () => {} } as never, ...options });
  }

  it("keeps existing sessions usable when the avatar runtime is unavailable", async () => {
    const authorization = `Bearer ${existing.accessToken}`;
    const app = await server();
    try {
      const account = await app.inject({ url: "/api/v1/me", headers: { authorization } });
      expect(account.statusCode).toBe(200);

      for (const request of [{ method: "GET" as const }, { method: "PATCH" as const, payload: { source: "default" } }]) {
        const authenticated = await app.inject({ ...request, url: avatarPath, headers: { authorization } });
        expect(authenticated.statusCode).toBe(503);
        expect(authenticated.json()).toMatchObject({ code: "AVATAR_STORAGE_UNAVAILABLE" });
        expect(authenticated.headers["cache-control"]).toBe("private, no-store");

        const anonymous = await app.inject({ ...request, url: avatarPath });
        expect(anonymous.statusCode).toBe(401);
        expect(anonymous.headers["cache-control"]).toBe("private, no-store");
      }
    } finally {
      await app.close();
    }
  });

  function record(accountId: string, provider: OAuthProviderName, url: string) {
    return driver.withTransaction(async tx => {
      await tx.query(query("SELECT id FROM accounts WHERE id = $1 FOR UPDATE", [accountId]));
      await recordProviderAvatar(tx, accountId, provider, url);
    });
  }

  it("loads the latest provider avatar while preserving local choices and account isolation", async () => {
    const app = await server({ accountAvatar: createAccountAvatarRuntime(driver, auth.resolvePrincipal) });
    const authorization = `Bearer ${existing.accessToken}`;
    const other = await registered("separate-avatar@example.test");
    const defaultAvatar = { source: "default", url: null, provider: null };
    const get = () => app.inject({ url: avatarPath, headers: { authorization } });
    const patch = (source: string) => app.inject({ method: "PATCH", url: avatarPath, headers: { authorization },
      payload: { source, ...(source === "custom" ? { image } : {}) } });
    try {
      const first = await get();
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual(defaultAvatar);
      expect(first.headers["cache-control"]).toBe("private, no-store");
      expect((await patch("provider")).json()).toEqual(defaultAvatar);

      await record(existing.user.id, "github", githubUrl);
      expect((await get()).json()).toEqual({ source: "github", url: githubUrl, provider: "github" });

      const [custom] = await Promise.all([patch("custom"), record(existing.user.id, "google", googleUrl)]);
      expect(custom.statusCode).toBe(200);
      expect((await get()).json()).toEqual({ source: "custom", url: image, provider: "google" });

      const fallback = await patch("default");
      expect(fallback.statusCode).toBe(200);
      expect(fallback.json()).toEqual({ source: "default", url: null, provider: "google" });
      expect(fallback.headers["cache-control"]).toBe("private, no-store");
      expect((await pool.query("SELECT custom_image FROM auth_account_avatars WHERE account_id = $1", [existing.user.id])).rows)
        .toEqual([{ custom_image: null }]);

      await record(existing.user.id, "github", githubUrl + "?v=2");
      expect((await get()).json()).toEqual({ source: "default", url: null, provider: "github" });
      expect((await patch("provider")).json()).toEqual({ source: "github", url: githubUrl + "?v=2", provider: "github" });

      const separate = await app.inject({ url: avatarPath, headers: { authorization: `Bearer ${other.accessToken}` } });
      expect(separate.json()).toEqual(defaultAvatar);
      const otherHeaders = { authorization: `Bearer ${other.accessToken}` };
      expect((await app.inject({ method: "PATCH", url: avatarPath, headers: otherHeaders, payload: { source: "default" } })).json())
        .toEqual(defaultAvatar);
      await record(other.user.id, "github", githubUrl);
      expect((await app.inject({ url: avatarPath, headers: otherHeaders })).json())
        .toEqual({ source: "default", url: null, provider: "github" });
      const rejected = await app.inject({ url: avatarPath, headers: { authorization: "Bearer invalid" } });
      expect(rejected.statusCode).toBe(401);
      expect(rejected.headers["cache-control"]).toBe("private, no-store");
    } finally {
      await app.close();
    }
  });

  it.each([
    ["discord", discordUrl], ["qq", qqUrl], ["linuxdo", linuxDoUrl],
  ] as const)("serves %s avatars on updated clients and keeps legacy clients able to edit avatars", async (provider, providerUrl) => {
    const app = await server({ accountAvatar: createAccountAvatarRuntime(driver, auth.resolvePrincipal) });
    const account = await registered(`${provider}-avatar@example.test`);
    const headers = { authorization: `Bearer ${account.accessToken}` };
    const currentUrl = avatarPath + `?${provider}Avatar=1`;
    try {
      await record(account.user.id, provider, providerUrl);
      expect((await app.inject({ url: currentUrl, headers })).json()).toEqual({ source: provider, url: providerUrl, provider });
      expect((await app.inject({ url: avatarPath, headers })).json()).toEqual({ source: "default", url: null, provider: null });
      const saved = await app.inject({ method: "PATCH", url: avatarPath, headers, payload: { source: "custom", image } });
      expect(saved.statusCode).toBe(200);
      expect(saved.json()).toEqual({ source: "custom", url: image, provider: null });
      expect((await app.inject({ url: currentUrl, headers })).json()).toEqual({ source: "custom", url: image, provider });
      const restored = await app.inject({ method: "PATCH", url: currentUrl, headers, payload: { source: "provider" } });
      expect(restored.json()).toEqual({ source: provider, url: providerUrl, provider });
    } finally {
      await app.close();
    }
  });

  it("bounds the raw body and accepts structurally valid canonical JPEG uploads", async () => {
    const app = await server({ accountAvatar: createAccountAvatarRuntime(driver, auth.resolvePrincipal) });
    const account = await registered("upload-avatar@example.test");
    const authorization = `Bearer ${account.accessToken}`;
    const patch = (payload: string | object, contentType = "application/json") => app.inject({ method: "PATCH", url: avatarPath,
      headers: { authorization, "content-type": contentType }, payload });
    const encoded = (bytes: Buffer) => jpegPrefix + bytes.toString("base64");
    const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    const scan = jpeg.indexOf(Buffer.from([0xff, 0xda]));
    function withFrameSize(width: number, height: number): string {
      const modified = Buffer.from(jpeg);
      modified.writeUInt16BE(height, frame + 5);
      modified.writeUInt16BE(width, frame + 7);
      return encoded(modified);
    }
    try {
      const atLimit = jpegWithLength(48 * 1024);
      for (const input of [image, progressive]) {
        const saved = await patch({ source: "custom", image: input });
        expect(saved.statusCode).toBe(200);
        expect(saved.json()).toEqual({ source: "custom", url: input, provider: null });
      }
      const stripped = await patch({ source: "custom", image: atLimit });
      expect(stripped.statusCode).toBe(200);
      expect(stripped.json().url).toHaveLength(image.length);
      expect(stripped.json()).toEqual({ source: "custom", url: image, provider: null });

      for (const invalid of [
        "https://avatars.githubusercontent.com/u/1182",
        image.replace("image/jpeg", "image/png"),
        encoded(Buffer.from("GIF89a")),
        encoded(Buffer.from([0xff, 0xd8, 0xff, 0xd9])),
        `${image}\n`,
        image.slice(0, -2),
        image.replace(/Q==$/, "R=="),
        jpegWithLength(48 * 1024 + 1),
        withFrameSize(257, 257),
        withFrameSize(2, 1),
        withFrameSize(0, 0),
        encoded(jpeg.subarray(0, -1)),
        encoded(Buffer.concat([jpeg, Buffer.from("data after EOI")])),
        encoded(Buffer.concat([jpeg.subarray(0, scan), Buffer.from([0xff, 0xd9])])),
        encoded(Buffer.concat([jpeg.subarray(0, scan + 2 + jpeg.readUInt16BE(scan + 2)), Buffer.from([0xff, 0xd9])])),
        encoded(Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, 0xff, 0xff]), jpeg.subarray(2)])),
        encoded(Buffer.concat([jpeg.subarray(0, scan), jpeg.subarray(frame, frame + 19), jpeg.subarray(scan)])),
      ]) {
        const rejected = await patch({ source: "custom", image: invalid });
        expect(rejected.statusCode).toBe(400);
        expect(rejected.json()).toMatchObject({ code: "INVALID_INPUT" });
        expect(rejected.headers["cache-control"]).toBe("private, no-store");
      }
      for (const payload of [{ source: "provider", url: githubUrl }, { source: "default", image },
        { source: "custom", image, accountId: existing.user.id }, { source: "github" }, { source: "custom" }]) {
        expect((await patch(payload)).statusCode).toBe(400);
      }
      const oversized = await patch(" ".repeat(68 * 1024) + '{"source":"default"}');
      expect(oversized.statusCode).toBe(413);
      expect(oversized.json()).toMatchObject({ code: "BODY_TOO_LARGE" });
      expect(oversized.headers["cache-control"]).toBe("private, no-store");
      const nonJson = await patch('{"source":"default"}', "text/plain");
      expect(nonJson.statusCode).toBe(415);
      expect(nonJson.json()).toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });

      const unauthorized = await app.inject({ method: "PATCH", url: avatarPath, payload: { source: "default" } });
      expect(unauthorized.statusCode).toBe(401);
      expect(unauthorized.headers["cache-control"]).toBe("private, no-store");

      const current = await app.inject({ url: avatarPath, headers: { authorization } });
      expect(current.json()).toEqual({ source: "custom", url: image, provider: null });
    } finally {
      await app.close();
    }
  });
});
