import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/app.js";
import { createAccountMerge } from "../src/auth/accountMerge.js";
import { createEmailAuthentication } from "../src/auth/email.js";
import { oauthChallenge } from "../src/auth/oauth.js";
import { createLinuxDoOAuth } from "../src/auth/oauthService.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createPgAuthThrottle } from "../src/auth/throttle.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

const database = process.env.HOROSA_OAUTH_TEST_PG_URL;
const password = "existing-account-fixture-password";
const secret = "synthetic-account-merge-fixture-secret";
const ip = "192.0.2.11";
const bearer = (token: string) => `Bearer ${token}`;

describe.runIf(Boolean(database))("PostgreSQL third-party onboarding and account merge", () => {
  const schema = `horosa_account_merge_${randomUUID().replaceAll("-", "")}`;
  let administrative: Pool;
  let pool: Pool;
  let created = false;

  beforeAll(async () => {
    const url = new URL(database!);
    if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" || url.username !== "horosa_test" ||
        !/^\/horosa_test_[a-z0-9_]+$/.test(url.pathname) || url.search || url.hash) {
      throw new Error("Account merge tests require a dedicated loopback PostgreSQL fixture");
    }
    administrative = new Pool({ connectionString: url.href });
    await administrative.query(`CREATE SCHEMA ${schema}`);
    created = true;
    pool = new Pool({ connectionString: url.href, options: `-c search_path=${schema}` });
    for (const file of ["1700000000000_baseline.sql", "ai/202611100002_auth_throttle.sql", "auth/001_oauth.sql",
      "auth/002_email_verification.sql", "auth/003_google_oauth.sql", "auth/004_account_avatars.sql", "auth/005_discord_oauth.sql",
      "auth/006_qq_oauth.sql", "auth/007_linuxdo_oauth.sql", "auth/008_account_merge.sql"]) {
      const migration = await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8");
      await pool.query(migration.split("-- Down Migration")[0]!);
    }
  });

  afterAll(async () => {
    await pool?.end();
    if (created) await administrative.query(`DROP SCHEMA ${schema} CASCADE`);
    await administrative?.end();
  });

  function fixture(subject: number) {
    const driver = createNodePgDriver(pool);
    const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: secret, HOROSA_BCRYPT_COST: "4" } });
    const throttle = createPgAuthThrottle(driver, secret);
    const send = vi.fn(async () => {});
    const emailAuth = createEmailAuthentication({ driver, auth, throttle, secret, send });
    const admitRegistration = vi.fn(async (_ip: string, _key: string) => {});
    const oauth = createLinuxDoOAuth({
      driver, auth, allowWithoutEmail: true, registerWithEmailProof: emailAuth.registerWithProof, admitRegistration,
      clientId: "fixture-id", clientSecret: "fixture-secret",
      redirectUri: "https://account.example.test/api/v1/auth/oauth/linuxdo/callback",
      fetch: async input => String(input).endsWith("/oauth2/token")
        ? Response.json({ access_token: "fixture-token", token_type: "bearer" })
        : Response.json({ id: subject, active: true, username: "fixture" }),
    });
    const merge = createAccountMerge({ driver, auth, secret });
    return { auth, oauth, merge, send, admitRegistration, emailAuth, throttle };
  }

  async function authorize(oauth: ReturnType<typeof createLinuxDoOAuth>) {
    const verifier = randomBytes(32).toString("base64url");
    const start = await oauth.start({ intent: "login", challenge: oauthChallenge(verifier) }, undefined, ip);
    const result = await oauth.callback({ code: "fixture-code", state: new URL(start.authorizationUrl).searchParams.get("state") });
    if (result.status !== "complete") throw new Error("Expected an OAuth confirmation code");
    return { attemptId: start.attemptId, verifier, completionCode: result.completionCode };
  }

  async function directSignIn(oauth: ReturnType<typeof createLinuxDoOAuth>) {
    const proof = await authorize(oauth);
    const result = await oauth.finish({ ...proof, continueWithoutEmail: true }, undefined, ip);
    if (result.status !== "signed-in") throw new Error("Expected a signed-in provider-only account");
    return result.session;
  }

  it("keeps the email choice, creates a unique provider-only account without mail, and signs it in again", async () => {
    const { oauth, send, admitRegistration } = fixture(8823401);
    const proof = await authorize(oauth);
    await expect(oauth.finish(proof, undefined, ip)).resolves.toEqual({
      status: "email-verification-required", emailOptional: true,
    });
    const result = await oauth.finish({ ...proof, continueWithoutEmail: true }, undefined, ip);
    expect(result).toMatchObject({ status: "signed-in", session: { user: { email: "" } } });
    if (result.status !== "signed-in") throw new Error("Expected a signed-in provider-only account");
    expect((await pool.query("SELECT email FROM accounts WHERE id=$1", [result.session.user.id])).rows).toEqual([{ email: null }]);
    await expect(oauth.finish(await authorize(oauth), undefined, ip)).resolves.toMatchObject({
      status: "signed-in", session: { user: { id: result.session.user.id } },
    });
    expect(admitRegistration).toHaveBeenCalledExactlyOnceWith(ip, "linuxdo:8823401");
    expect(send).not.toHaveBeenCalled();
  });

  it("validates both sessions, previews the move, preserves both archives and the original account, and rejects replay", async () => {
    const { auth, oauth, merge } = fixture(8823402);
    const source = await directSignIn(oauth);
    const primary = await auth.service.register({ email: "old-archive-owner@example.test", displayName: "Old account", password });
    const saved = randomUUID();
    const originalChart = randomUUID();
    const newChart = randomUUID();
    await pool.query("INSERT INTO saved_charts (id,user_id,client_save_id,name) VALUES ($1,$2,$3,'Old archive'), ($4,$5,$3,'New archive')",
      [originalChart, primary.user.id, saved, newChart, source.user.id]);
    const proof = { existingAccessToken: primary.accessToken };
    await expect(merge.preview(proof, undefined)).rejects.toMatchObject({ status: 401 });
    await expect(merge.preview({ existingAccessToken: source.accessToken }, bearer(source.accessToken))).rejects.toMatchObject({ status: 409 });
    const preview = await merge.preview(proof, bearer(source.accessToken));
    expect(preview).toMatchObject({ email: primary.user.email, archives: 1, providers: ["linuxdo"] });
    await expect(merge.confirm({ ...proof, confirmation: "invalid" }, bearer(source.accessToken))).rejects.toMatchObject({ status: 400 });
    const unpreviewed = randomUUID();
    await pool.query("INSERT INTO saved_charts (id,user_id) VALUES ($1,$2)", [unpreviewed, source.user.id]);
    await expect(merge.confirm({ ...proof, confirmation: preview.confirmation }, bearer(source.accessToken)))
      .rejects.toMatchObject({ code: "ACCOUNT_MERGE_PREVIEW_CHANGED" });
    await pool.query("DELETE FROM saved_charts WHERE id=$1", [unpreviewed]);
    expect((await pool.query("SELECT user_id FROM saved_charts WHERE id=$1", [newChart])).rows[0]?.user_id).toBe(source.user.id);
    await expect(merge.confirm({ ...proof, confirmation: preview.confirmation }, bearer(source.accessToken))).resolves.toEqual({ merged: true });
    expect((await pool.query("SELECT id,user_id,client_save_id,name FROM saved_charts WHERE id=ANY($1) ORDER BY name DESC", [[newChart, originalChart]])).rows)
      .toEqual([
        { id: originalChart, user_id: primary.user.id, client_save_id: saved, name: "Old archive" },
        { id: newChart, user_id: primary.user.id, client_save_id: null, name: "New archive" },
      ]);
    await expect(auth.service.refresh({ refreshToken: source.refreshToken })).rejects.toMatchObject({ status: 401 });
    await expect(merge.confirm({ ...proof, confirmation: preview.confirmation }, bearer(source.accessToken))).rejects.toMatchObject({ status: 401 });
    await expect(oauth.finish(await authorize(oauth), undefined, ip)).resolves.toMatchObject({
      status: "signed-in", session: { user: { id: primary.user.id, email: primary.user.email } },
    });
    await expect(pool.query("INSERT INTO saved_charts (id,user_id) VALUES ($1,$2)", [randomUUID(), source.user.id]))
      .rejects.toMatchObject({ code: "23514" });
  });

  it("requires a fresh interactive login, and stops when either account has a conflicting provider", async () => {
    const { auth, oauth, merge } = fixture(8823403);
    const source = await directSignIn(oauth);
    const primary = await auth.service.register({ email: "existing-collision@example.test", displayName: "Old account", password });
    await pool.query("UPDATE sessions SET created_at=clock_timestamp()-interval '1 hour' WHERE user_id=$1", [source.user.id]);
    const rotated = await auth.service.refresh({ refreshToken: source.refreshToken });
    const proof = { existingAccessToken: primary.accessToken };
    await expect(merge.preview(proof, bearer(rotated.accessToken))).rejects.toMatchObject({ code: "ACCOUNT_MERGE_REAUTH_REQUIRED" });
    const fresh = await authorize(oauth);
    const result = await oauth.finish(fresh, undefined, ip);
    if (result.status !== "signed-in") throw new Error("Expected a fresh account session");
    await pool.query("INSERT INTO auth_oauth_identities (provider,provider_subject,account_id) VALUES ('linuxdo','8823499',$1)", [primary.user.id]);
    await expect(merge.preview(proof, bearer(result.session.accessToken))).rejects.toMatchObject({ code: "ACCOUNT_MERGE_PROVIDER_CONFLICT" });
  });

  it("exposes the private merge flow over HTTP and blocks source commerce from being stranded", async () => {
    const { auth, oauth, merge, emailAuth, throttle } = fixture(8823404);
    const source = await directSignIn(oauth);
    const primary = await auth.service.register({ email: "existing-purchase@example.test", displayName: "Old account", password });
    const chatQuota = { reserve: async () => {} } as never;
    const app = await buildServer({ auth, publicApi: true, emailAuth, authThrottle: throttle, chatQuota, accountMerge: merge });
    try {
      const headers = { authorization: bearer(source.accessToken) };
      const status = await app.inject({ url: "/api/v1/auth/email/status", headers });
      expect(status.json()).toMatchObject({ enabled: true, accountMergeAvailable: true });
      const request = { method: "POST" as const, url: "/api/v1/auth/account/merge/preview", headers,
        payload: { existingAccessToken: primary.accessToken } };
      const anonymous = await app.inject({ ...request, headers: {} });
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.headers["cache-control"]).toBe("private, no-store");
      const eligible = await app.inject(request);
      expect(eligible.statusCode).toBe(200);
      expect(eligible.json()).toMatchObject({ email: primary.user.email, archives: 0 });
      await pool.query("INSERT INTO purchase_orders (id,user_id,amount_fen,duration_days,refund_requested,version) VALUES ($1,$2,100,7,false,0)",
        [randomUUID(), source.user.id]);
      const blocked = await app.inject(request);
      expect(blocked.statusCode).toBe(409);
      expect(blocked.json()).toMatchObject({ code: "ACCOUNT_MERGE_COMMERCE_REVIEW" });
    } finally {
      await app.close();
    }
  });
});
