import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertDiscordOAuthStorage, assertLinuxDoOAuthStorage, assertOAuthStorage, assertQqOAuthStorage,
  createDiscordOAuth, createGitHubOAuth, createGoogleOAuth, createLinuxDoOAuth, createQqOAuth, oauthBrowserCookieName, pruneExpiredOAuth } from "../src/auth/oauthService.js";
import { assertAccountAvatarStorage, createAccountAvatarRuntime, recordProviderAvatar } from "../src/auth/accountAvatar.js";
import { createEmailAuthentication, type EmailCodeMessage } from "../src/auth/email.js";
import { oauthChallenge } from "../src/auth/oauth.js";
import { hashPassword } from "../src/auth/password.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createPgAuthThrottle } from "../src/auth/throttle.js";
import { sha256Hex } from "../src/auth/tokens.js";
import { query } from "../src/repos/pg/driver.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import { googleOidcFixture } from "./google-oidc-fixture.js";

const databaseUrl = process.env.HOROSA_OAUTH_TEST_PG_URL;
const env = { HOROSA_JWT_SECRET: "synthetic-github-auth-test-signing-key", HOROSA_BCRYPT_COST: "4" };
const password = "fixture-local-password";
const redirectUri = "https://oauth.example.test/api/v1/auth/github/callback";

describe.runIf(Boolean(databaseUrl))("PostgreSQL account OAuth", () => {
  const schema = "horosa_oauth_domain_" + randomUUID().replaceAll("-", "");
  let administrative: Pool;
  let pool: Pool;
  let schemaCreated = false;
  const legacyState = randomBytes(32).toString("base64url");
  const legacyProof = { attemptId: randomUUID(), verifier: randomBytes(32).toString("base64url") };
  const legacyEmail = "oauth-before-google@example.test";
  let legacyAccountId: string;

  async function applyMigration(migration: string) {
    await pool.query(await readFile(new URL(`../migrations/auth/${migration}`, import.meta.url), "utf8"));
  }

  async function applyOAuthMigration() {
    for (const migration of ["001_oauth.sql", "003_google_oauth.sql"]) {
      await applyMigration(migration);
    }
  }

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" || !/^\/horosa_test_[a-z0-9_]+$/.test(url.pathname) || url.search || url.hash) {
      throw Error("GitHub OAuth tests require a dedicated loopback PostgreSQL fixture");
    }
    administrative = new Pool({ connectionString: url.href });
    await administrative.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    pool = new Pool({ connectionString: url.href, options: `-c search_path=${schema}` });
    const baseline = await readFile(new URL("../migrations/1700000000000_baseline.sql", import.meta.url), "utf8");
    await pool.query(baseline.split("-- Down Migration")[0]!);
    await applyMigration("001_oauth.sql");
    const driver = createNodePgDriver(pool);
    const { user } = await createPersistentAuthRuntime({ driver, env }).service.register({ email: legacyEmail, password, displayName: "Before Google" });
    legacyAccountId = user.id;
    await pool.query("INSERT INTO auth_oauth_identities (provider, provider_subject, account_id) VALUES ('github', '9052', $1)", [user.id]);
    await pool.query(`INSERT INTO auth_oauth_attempts (id, state_hash, initiator_challenge, provider_verifier, intent, status, expires_at)
      VALUES ($1, $2, $3, $4, 'login', 'waiting', clock_timestamp() + interval '5 minutes')`,
    [legacyProof.attemptId, sha256Hex(legacyState), oauthChallenge(legacyProof.verifier), randomBytes(32).toString("base64url")]);
    await applyMigration("003_google_oauth.sql");
    await assertOAuthStorage(driver);
  });

  afterAll(async () => {
    await pool?.end();
    if (schemaCreated) await administrative.query(`DROP SCHEMA ${schema} CASCADE`);
    await administrative?.end();
  });

  function fixture(admitRegistration?: (ip: string, mailbox: string) => Promise<void>, captureAvatar = false) {
    const driver = createNodePgDriver(pool);
    const auth = createPersistentAuthRuntime({ driver, env });
    const profile = new Map<string, { id: number; email: string | null; avatarUrl?: string }>();
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      if (url === "https://github.com/login/oauth/access_token") {
        const code = (init?.body as URLSearchParams).get("code");
        if (!code || !profile.has(code)) return Response.json({ error: "provider-details" }, { status: 400 });
        return Response.json({ access_token: `fixture-${code}`, token_type: "bearer" });
      }
      const code = new Headers(init?.headers).get("authorization")?.replace(/^Bearer fixture-/, "");
      const subject = profile.get(code ?? "");
      if (!subject) throw Error("Unexpected request");
      if (url === "https://api.github.com/user") return Response.json({
        id: subject.id, login: "fixture", email: "ignored@example.test", avatar_url: subject.avatarUrl,
      });
      if (url === "https://api.github.com/user/emails") return Response.json(subject.email ? [{ email: subject.email, verified: true, primary: true }] : []);
      throw Error("Unexpected endpoint");
    });
    const makeOAuth = (issueSessionForLockedAccount = auth.issueSessionForLockedAccount) => createGitHubOAuth({
      driver, auth: { ...auth, issueSessionForLockedAccount }, redirectUri, clientId: "fixture-id", clientSecret: "fixture-secret", fetch, admitRegistration,
      ...(captureAvatar ? { recordProviderAvatar } : {}),
    });
    const oauth = makeOAuth();
    return { driver, auth, oauth, makeOAuth, fetch, profile };
  }

  async function begin(oauth: ReturnType<typeof createGitHubOAuth>, authorization?: string) {
    const verifier = randomBytes(32).toString("base64url");
    const start = await oauth.start({ challenge: oauthChallenge(verifier), intent: authorization ? "link" : "login",
      ...(authorization ? { password } : {}) }, authorization, "127.0.0.1");
    expect(start.expiresIn).toBe(300);
    const params = new URL(start.authorizationUrl).searchParams;
    return { state: params.get("state"), nonce: params.get("nonce"), proof: { attemptId: start.attemptId, verifier } };
  }

  it("preserves a GitHub binding and a pending login created before the Google migration", async () => {
    const { oauth, profile } = fixture();
    profile.set("before-google", { id: 9052, email: null });
    const request = { state: legacyState, nonce: null, proof: legacyProof };
    expect(await oauth.finish(await authorize(oauth, request, "before-google"))).toMatchObject({
      status: "signed-in", session: { user: { id: legacyAccountId, email: legacyEmail } },
    });
  });

  async function authorize(oauth: ReturnType<typeof createGitHubOAuth>, attempt: Awaited<ReturnType<typeof begin>>, code: string) {
    const result = await oauth.callback({ state: attempt.state, code });
    if (result.status !== "complete") throw Error("Expected completed callback");
    expect(result.completionCode).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
    return { ...attempt.proof, completionCode: result.completionCode };
  }

  it("blocks verified temporary mailboxes from creating accounts and keeps existing links usable", async () => {
    const admit = vi.fn(async () => {});
    const { oauth, auth, profile } = fixture(admit);
    const email = "new-account@relay.mailinator.com";
    profile.set("temporary-mailbox", { id: 9011, email });
    const proof = await authorize(oauth, await begin(oauth), "temporary-mailbox");
    await expect(oauth.finish(proof, undefined, "192.0.2.30")).rejects.toMatchObject({ status: 400, code: "EMAIL_DISPOSABLE" });
    expect(await auth.users.findByEmail(email)).toBeNull();
    profile.set("changed-mailbox", { id: 9052, email });
    await expect(oauth.finish(await authorize(oauth, await begin(oauth), "changed-mailbox"))).resolves.toMatchObject({
      status: "signed-in", session: { user: { id: legacyAccountId, email: legacyEmail } },
    });
    expect(admit).not.toHaveBeenCalled();
  });

  it("binds the desktop return to the exact provider state and requires the initiating verifier", async () => {
    const { oauth, profile } = fixture();
    profile.set("desktop", { id: 9052, email: null });
    const verifier = randomBytes(32).toString("base64url");
    const token = randomBytes(32).toString("base64url");
    const desktopReturn = { port: 49153, token };
    const input = { intent: "login", challenge: oauthChallenge(verifier), desktopReturn };
    for (const port of [0, 80, 65536, "49153", "https://other.example.test/"]) {
      await expect(oauth.start({ ...input, desktopReturn: { port, token } })).rejects.toMatchObject({ status: 400 });
    }
    const attempt = await oauth.start(input);
    const state = new URL(attempt.authorizationUrl).searchParams.get("state")!;
    await expect(oauth.callback({ state: state.replace(".49153.", ".49154."), code: "desktop" }))
      .rejects.toMatchObject({ status: 400 });
    const result = await oauth.callback({ state, code: "desktop" });
    expect(result).toMatchObject({ status: "complete", desktopReturn: { ...desktopReturn, attemptId: attempt.attemptId } });
    if (result.status !== "complete") throw Error("Expected a desktop handoff");
    const proof = { attemptId: attempt.attemptId, verifier };
    expect(await oauth.finish(proof)).toEqual({ status: "confirmation-required" });
    await expect(oauth.finish({ ...proof, verifier: token, completionCode: result.completionCode })).rejects.toMatchObject({ status: 401 });
    await expect(oauth.finish({ ...proof, completionCode: result.completionCode })).resolves.toMatchObject({
      status: "signed-in", session: { user: { id: legacyAccountId } },
    });
    await expect(oauth.finish({ ...proof, completionCode: result.completionCode })).rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });
  });

  it("redeems GitHub in the initiating browser and falls back when authorization opens elsewhere", async () => {
    const { oauth, profile } = fixture();
    profile.set("browser", { id: 9052, email: null });
    const verifier = randomBytes(32).toString("base64url");
    const start = () => oauth.start({ intent: "login", challenge: oauthChallenge(verifier) }, undefined, "127.0.0.1", true);
    const sameBrowser = await start();
    const firstState = new URL(sameBrowser.authorizationUrl).searchParams.get("state");
    const cookie = `__Host-horosa-github-${sameBrowser.attemptId}=${sameBrowser.browserBinding}`;
    const proof = { attemptId: sameBrowser.attemptId, verifier };
    expect(await oauth.callback({ state: firstState, code: "browser" }, cookie)).toEqual({ status: "browser-complete" });
    expect(await oauth.finish(proof)).toEqual({ status: "confirmation-required" });
    await expect(oauth.finish(proof, undefined, "127.0.0.1", cookie)).resolves.toMatchObject({
      status: "signed-in", session: { user: { id: legacyAccountId } },
    });
    await expect(oauth.finish(proof, undefined, "127.0.0.1", cookie)).rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });

    const separate = await start();
    const separateState = new URL(separate.authorizationUrl).searchParams.get("state");
    await expect(oauth.callback({ state: separateState, code: "browser" }, cookie)).resolves.toMatchObject({
      status: "complete", completionCode: expect.stringMatching(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/),
    });
  });

  it("records a GitHub portrait only when the verified login is redeemed", async () => {
    await applyMigration("004_account_avatars.sql");
    const { driver, oauth, profile } = fixture(undefined, true);
    await assertAccountAvatarStorage(driver);
    const avatarUrl = "https://avatars.githubusercontent.com/u/9033?v=4";
    profile.set("github-with-avatar", { id: 9033, email: "github-avatar@example.test", avatarUrl });
    const proof = await authorize(oauth, await begin(oauth), "github-with-avatar");
    expect((await pool.query("SELECT account_id FROM auth_account_avatars WHERE provider_url = $1", [avatarUrl])).rows).toEqual([]);
    const signed = await oauth.finish(proof);
    if (signed.status !== "signed-in") throw Error("Expected a GitHub session");
    expect((await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1", [signed.session.user.id])).rows)
      .toEqual([{ provider: "github", provider_url: avatarUrl }]);
    expect((await pool.query("SELECT avatar_url FROM auth_oauth_attempts WHERE id = $1", [proof.attemptId])).rows)
      .toEqual([{ avatar_url: null }]);
  });

  it("isolates Google and GitHub attempts, and links an existing email only with its local password", async () => {
    const { driver, auth, oauth: github, profile } = fixture();
    const subject = "8117";
    profile.set("github-cross-provider", { id: Number(subject), email: "github-cross-provider@example.test" });
    const githubSession = await github.finish(await authorize(github, await begin(github), "github-cross-provider"));
    expect(githubSession.status).toBe("signed-in");
    const original = await auth.service.register({ email: "google-cross-provider@gmail.com", displayName: "Existing account", password });
    const { jwk, idToken } = googleOidcFixture();
    const clientId = "fixture.apps.googleusercontent.com";
    let nonce: string | null = null;
    const google = createGoogleOAuth({
      driver, auth, clientId, clientSecret: "synthetic-client-secret",
      redirectUri: "https://oauth.example.test/api/v1/auth/oauth/google/callback",
      async fetch(input) {
        if (String(input) === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
        expect(String(input)).toBe("https://oauth2.googleapis.com/token");
        return Response.json({ id_token: idToken({
          iss: "https://accounts.google.com", aud: clientId, sub: subject, nonce,
          name: "Google account", email: original.user.email, email_verified: true,
        }) });
      },
    });
    const approve = async (value: Awaited<ReturnType<typeof begin>>) => {
      nonce = value.nonce;
      return authorize(google, value, "google-code");
    };
    const attempt = await begin(google);
    await expect(github.callback({ state: attempt.state, code: "github-cross-provider" })).rejects.toMatchObject({ status: 400 });
    await expect(github.finish(attempt.proof)).rejects.toMatchObject({ status: 401 });
    await expect(google.finish(await approve(attempt))).rejects.toMatchObject({ code: "OAUTH_ACCOUNT_CONFLICT" });
    const token = `Bearer ${original.accessToken}`;
    const bind = await begin(google, token);
    await expect(google.finish(await approve(bind), token)).resolves.toEqual({ status: "linked" });
    expect(await google.providers(token)).toMatchObject({ providers: ["google"], googleLinked: true, githubLinked: false });
    expect(await github.providers(token)).toMatchObject({ providers: ["github"], githubLinked: false });
    expect(await google.finish(await approve(await begin(google))))
      .toMatchObject({ status: "signed-in", session: { user: original.user } });
  });

  it("creates and signs in to a Google account only when the browser and initiator proofs match", async () => {
    await applyMigration("004_account_avatars.sql");
    const { driver, auth } = fixture();
    const { jwk, idToken } = googleOidcFixture();
    const clientId = "fixture.apps.googleusercontent.com";
    const email = "google-browser-login@gmail.com";
    const initialPicture = "https://lh3.googleusercontent.com/a/fixture=s96-c";
    let picture: string | undefined = initialPicture;
    let identity = { sub: "8118", email };
    let nonce: string | null = null;
    const google = createGoogleOAuth({
      driver, auth, clientId, clientSecret: "synthetic-client-secret", recordProviderAvatar,
      redirectUri: "https://oauth.example.test/api/v1/auth/oauth/google/callback",
      async fetch(input) {
        if (String(input) === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
        return Response.json({ id_token: idToken({
          iss: "https://accounts.google.com", aud: clientId, nonce, ...identity,
          email_verified: true, name: "Google browser account", picture,
        }) });
      },
    });
    async function startBrowser() {
      const verifier = randomBytes(32).toString("base64url");
      const start = await google.start({ intent: "login", challenge: oauthChallenge(verifier) }, undefined, "127.0.0.1", true);
      expect(start.browserBinding).toMatch(/^[\w-]{43}$/);
      const params = new URL(start.authorizationUrl).searchParams;
      return {
        state: params.get("state"), nonce: params.get("nonce"), proof: { attemptId: start.attemptId, verifier },
        cookie: `__Host-horosa-google-${start.attemptId}=${start.browserBinding}`,
      };
    }
    const first = await startBrowser();
    const separate = await startBrowser();
    expect(await google.finish(first.proof, undefined, "127.0.0.1", first.cookie)).toEqual({ status: "pending" });
    nonce = first.nonce;
    expect(await google.callback({ state: first.state, code: "google-browser-code" }, first.cookie))
      .toEqual({ status: "browser-complete" });
    await expect(google.finish({ ...first.proof, verifier: separate.proof.verifier }, undefined, "127.0.0.1", first.cookie))
      .rejects.toMatchObject({ status: 401 });
    expect(await google.finish(first.proof, undefined, "127.0.0.1", separate.cookie))
      .toEqual({ status: "confirmation-required" });
    const hasWrongCookie = first.cookie.replace(/=.*/, "=" + "A".repeat(43));
    expect(await google.finish(first.proof, undefined, "127.0.0.1", hasWrongCookie))
      .toEqual({ status: "confirmation-required" });
    const signedIn = await google.finish(first.proof, undefined, "127.0.0.1", first.cookie);
    if (signedIn.status !== "signed-in") throw Error("Expected a new signed-in Google account");
    expect(signedIn.session.user.email).toBe(email);
    const savedAvatar = async () => (await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1",
      [signedIn.session.user.id])).rows;
    expect(await savedAvatar()).toEqual([{ provider: "google", provider_url: initialPicture }]);
    await expect(google.finish(first.proof, undefined, "127.0.0.1", first.cookie))
      .rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });

    nonce = separate.nonce;
    const fallback = await google.callback({ state: separate.state, code: "google-outside-browser" }, first.cookie);
    if (fallback.status !== "complete") throw Error("Expected a manual confirmation for the separate browser");
    expect(await google.finish(separate.proof, undefined, "127.0.0.1", separate.cookie)).toEqual({ status: "confirmation-required" });
    expect(await google.finish({ ...separate.proof, completionCode: fallback.completionCode }))
      .toMatchObject({ status: "signed-in", session: { user: signedIn.session.user } });

    picture = undefined;
    const returning = await startBrowser();
    nonce = returning.nonce;
    await google.callback({ state: returning.state, code: "google-returning-browser" }, returning.cookie);
    expect(await google.finish(returning.proof, undefined, "127.0.0.1", returning.cookie))
      .toMatchObject({ status: "signed-in", session: { user: signedIn.session.user } });
    expect(await savedAvatar()).toEqual([{ provider: "google", provider_url: initialPicture }]);

    const original = await auth.service.register({ email: "google-browser-collision@gmail.com", displayName: "Existing account", password });
    identity = { sub: "8119", email: original.user.email };
    const collision = await startBrowser();
    nonce = collision.nonce;
    await google.callback({ state: collision.state, code: "google-browser-collision" }, collision.cookie);
    await expect(google.finish(collision.proof, undefined, "127.0.0.1", collision.cookie))
      .rejects.toMatchObject({ code: "OAUTH_ACCOUNT_CONFLICT" });
    expect(await google.providers(`Bearer ${original.accessToken}`)).toMatchObject({ googleLinked: false });
  });

  it("creates a provider-only account after proof and signs in by stable provider ID when email changes", async () => {
    const { oauth, auth, profile, fetch } = fixture();
    profile.set("first", { id: 101, email: "first@example.test" });
    profile.set("changed", { id: 101, email: "changed@example.test" });
    const attempt = await begin(oauth);
    const { state, proof } = attempt;
    expect(await oauth.finish(proof)).toEqual({ status: "pending" });
    await expect(oauth.finish({ ...proof, verifier: randomBytes(32).toString("base64url") })).rejects.toMatchObject({ status: 401 });
    const approved = await authorize(oauth, attempt, "first");
    const wrongCode = (approved.completionCode.startsWith("Z") ? "Y" : "Z") + approved.completionCode.slice(1);
    expect(await oauth.finish(proof)).toEqual({ status: "confirmation-required" });
    await expect(oauth.finish({ ...proof, completionCode: wrongCode })).rejects.toMatchObject({ code: "OAUTH_CONFIRMATION_INVALID" });
    await expect(oauth.finish({ ...proof, completionCode: "invalid-code" })).rejects.toMatchObject({ code: "OAUTH_CONFIRMATION_INVALID" });
    await expect(oauth.finish({ ...approved, verifier: randomBytes(32).toString("base64url") })).rejects.toMatchObject({ status: 401 });
    expect(await auth.users.findByEmail("first@example.test")).toBeNull();
    await expect(oauth.callback({ state, code: "first" })).rejects.toMatchObject({ status: 400 });
    const grouped = approved.completionCode.match(/.{4}/g)!.join("-").toLowerCase();
    const signed = await oauth.finish({ ...approved, completionCode: grouped });
    if (signed.status !== "signed-in") throw Error("Expected sign in");
    expect(await auth.users.findById(signed.session.user.id)).toMatchObject({ passwordHash: null });
    await applyOAuthMigration();
    expect(await oauth.providers(`Bearer ${signed.session.accessToken}`)).toEqual({ providers: ["github"], githubLinked: true });
    await expect(oauth.finish(approved)).rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });
    await expect(auth.service.login({ email: "first@example.test", password }, "127.0.0.1")).rejects.toMatchObject({ status: 401 });
    const next = await begin(oauth);
    const nextApproved = await authorize(oauth, next, "changed");
    await expect(oauth.finish({ ...nextApproved, completionCode: approved.completionCode })).rejects.toMatchObject({ code: "OAUTH_CONFIRMATION_INVALID" });
    expect(await oauth.finish(nextApproved)).toMatchObject({ status: "signed-in", session: { user: signed.session.user } });
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/emails"))).toHaveLength(1);
    expect((await pool.query("SELECT provider_verifier, provider_subject, verified_email, completion_hash FROM auth_oauth_attempts WHERE id = $1", [proof.attemptId])).rows[0])
      .toEqual({ provider_verifier: null, provider_subject: null, verified_email: null, completion_hash: null });
  });

  it("keeps an existing email account separate until that account explicitly links", async () => {
    const { oauth, auth, profile } = fixture();
    const original = await auth.service.register({ email: "local@example.test", password, displayName: "Local name" });
    const bearer = `Bearer ${original.accessToken}`;
    const other = await auth.service.register({ email: "different@example.test", password, displayName: "Another" });
    profile.set("link", { id: 102, email: "local@example.test" });
    const collision = await begin(oauth);
    await expect(oauth.finish(await authorize(oauth, collision, "link"))).rejects.toMatchObject({ code: "OAUTH_ACCOUNT_CONFLICT" });
    expect((await oauth.providers(bearer)).githubLinked).toBe(false);
    await expect(oauth.start({ intent: "link", challenge: oauthChallenge(randomBytes(32).toString("base64url")), password: "wrong" }, bearer))
      .rejects.toMatchObject({ status: 403, code: "OAUTH_LINK_PASSWORD_INVALID" });
    const linking = await begin(oauth, bearer);
    const approved = await authorize(oauth, linking, "link");
    expect(await oauth.finish(linking.proof, bearer)).toEqual({ status: "confirmation-required" });
    expect((await oauth.providers(bearer)).githubLinked).toBe(false);
    await expect(oauth.finish(approved, `Bearer ${other.accessToken}`)).rejects.toMatchObject({ status: 401 });
    const refreshed = await auth.service.refresh({ refreshToken: original.refreshToken });
    await expect(oauth.finish(approved, bearer)).rejects.toMatchObject({ status: 401 });
    const currentBearer = `Bearer ${refreshed.accessToken}`;
    expect(await oauth.finish(approved, currentBearer)).toEqual({ status: "linked" });
    expect((await oauth.providers(currentBearer)).githubLinked).toBe(true);
    const otherBearer = `Bearer ${other.accessToken}`;
    const conflictingLink = await begin(oauth, otherBearer);
    await expect(oauth.finish(await authorize(oauth, conflictingLink, "link"), otherBearer)).rejects.toMatchObject({ code: "OAUTH_ACCOUNT_CONFLICT" });
    expect((await oauth.providers(otherBearer)).githubLinked).toBe(false);
    const signIn = await begin(oauth);
    expect(await oauth.finish(await authorize(oauth, signIn, "link"))).toMatchObject({ status: "signed-in", session: { user: original.user } });
  });

  it("rechecks the link password under the account lock and applies safe callback errors", async () => {
    const { oauth, auth, profile } = fixture();
    const registered = await auth.service.register({ email: "recheck@example.test", password, displayName: "Fixture" });
    const bearer = `Bearer ${registered.accessToken}`;
    profile.set("proof", { id: 103, email: null });
    const linking = await begin(oauth, bearer);
    const approved = await authorize(oauth, linking, "proof");
    await pool.query("UPDATE accounts SET password_hash = $2 WHERE id = $1", [registered.user.id, await hashPassword("new-test-password", 4)]);
    await expect(oauth.finish(approved, bearer)).rejects.toMatchObject({ status: 403, code: "OAUTH_LINK_PASSWORD_INVALID" });
    const denied = await begin(oauth);
    expect(await oauth.callback({ state: denied.state, error: "access_denied" })).toEqual({ status: "cancelled" });
    await expect(oauth.finish(denied.proof)).rejects.toMatchObject({ code: "OAUTH_CANCELLED" });
    const failed = await begin(oauth);
    await expect(oauth.callback({ state: failed.state, code: "unknown" })).rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
    await expect(oauth.finish(failed.proof)).rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
    const noEmail = await begin(oauth);
    await expect(oauth.finish(await authorize(oauth, noEmail, "proof"))).rejects.toMatchObject({ code: "OAUTH_VERIFIED_EMAIL_REQUIRED" });
  });

  it("reserves new-account admission once across instances and prunes expired attempts", async () => {
    let entered!: () => void;
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { entered = resolve; });
    const allowed = new Promise<void>(resolve => { release = resolve; });
    const admit = vi.fn(async () => { entered(); await allowed; });
    const { oauth, makeOAuth, profile } = fixture(admit);
    profile.set("race", { id: 104, email: "horosa.oauth.race+fixture@googlemail.com" });
    const attempt = await begin(oauth);
    const proof = await authorize(oauth, attempt, "race");
    expect(await oauth.finish(attempt.proof, undefined, "127.0.0.1")).toEqual({ status: "confirmation-required" });
    expect(admit).not.toHaveBeenCalled();
    const first = oauth.finish(proof, undefined, "127.0.0.1");
    // An unexpected early denial must fail the test before the barrier.
    await Promise.race([waiting, first]);
    try { expect(await makeOAuth().finish(proof, undefined, "127.0.0.1")).toEqual({ status: "pending" }); }
    finally { release(); }
    expect(await first).toMatchObject({ status: "signed-in" });
    expect(admit).toHaveBeenCalledExactlyOnceWith("127.0.0.1", "horosaoauthrace@gmail.com");
    await pool.query("UPDATE auth_oauth_attempts SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [proof.attemptId]);
    await pruneExpiredOAuth(createNodePgDriver(pool));
    expect((await pool.query("SELECT id FROM auth_oauth_attempts WHERE id = $1", [proof.attemptId])).rowCount).toBe(0);
  });

  it("converges on a single account for concurrent attempts for the same provider ID", async () => {
    const { oauth, makeOAuth, profile } = fixture();
    profile.set("concurrent", { id: 105, email: "same-id-race@example.test" });
    const other = makeOAuth();
    const [first, second] = await Promise.all([begin(oauth), begin(other)]);
    const [leftProof, rightProof] = await Promise.all([authorize(oauth, first, "concurrent"), authorize(other, second, "concurrent")]);
    const results = await Promise.all([oauth.finish(leftProof), other.finish(rightProof)]);
    const [left, right] = results;
    if (left.status !== "signed-in" || right.status !== "signed-in") throw Error("Expected both sessions");
    expect(left.session.user).toEqual(right.session.user);
    expect(left.session.accessToken).not.toBe(right.session.accessToken);
  });

  it("rolls back a new identity and session if the attempt expires before its final update", async () => {
    const { auth, oauth, makeOAuth, profile } = fixture();
    profile.set("expiring", { id: 106, email: "expiring@example.test" });
    const proof = await authorize(oauth, await begin(oauth), "expiring");
    let accountId: string | undefined;
    const expiring = makeOAuth(async (tx, user) => {
      accountId = user.id;
      const session = await auth.issueSessionForLockedAccount(tx, user);
      await tx.query(query("UPDATE auth_oauth_attempts SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [proof.attemptId]));
      return session;
    });
    await expect(expiring.finish(proof).then(result => result.status)).rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });
    expect(accountId).toBeDefined();
    expect(await auth.users.findByEmail("expiring@example.test")).toBeNull();
    expect((await pool.query("SELECT 1 FROM auth_oauth_identities WHERE provider_subject = $1", ["106"])).rowCount).toBe(0);
    expect((await pool.query("SELECT 1 FROM sessions WHERE user_id = $1", [accountId])).rowCount).toBe(0);
  });

  it("validates the Discord issuer before exchange and persists avatars only after proof and binding", async () => {
    const { driver, auth } = fixture();
    await applyMigration("004_account_avatars.sql");
    await expect(assertDiscordOAuthStorage(driver)).rejects.toThrow("Discord OAuth storage requires migration 005_discord_oauth.sql");
    await applyMigration("005_discord_oauth.sql");
    await applyMigration("005_discord_oauth.sql");
    await assertDiscordOAuthStorage(driver);

    const original = await auth.service.register({ email: "discord-existing@example.test", password, displayName: "Existing account" });
    const bearer = `Bearer ${original.accessToken}`;
    const subject = "18446744073709551615";
    const avatar = "8342729096ea3675442027381ff50dfe";
    const url = `https://cdn.discordapp.com/avatars/${subject}/${avatar}.png`;
    let profile = { id: subject, verified: true, email: original.user.email, username: "fixture", avatar };
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      if (String(input) === "https://discord.com/api/oauth2/token") return Response.json({ access_token: "fixture", token_type: "Bearer" });
      expect(String(input)).toBe("https://discord.com/api/v10/users/@me");
      return Response.json(profile);
    });
    const discord = createDiscordOAuth({ driver, auth, clientId: "157730590492196864", clientSecret: "fixture-secret",
      redirectUri: "https://oauth.example.test/api/v1/auth/oauth/discord/callback", fetch, recordProviderAvatar });
    const authorizeDiscord = async ({ state, proof }: Awaited<ReturnType<typeof begin>>) => {
      const result = await discord.callback({ state, code: "fixture-code", iss: "https://discord.com" });
      if (result.status !== "complete") throw Error("Expected a Discord confirmation code");
      return { ...proof, completionCode: result.completionCode };
    };

    const login = await begin(discord);
    const cancelled = await begin(discord);
    await expect(discord.callback({ state: cancelled.state, error: "access_denied", iss: "https://discord.com" }))
      .resolves.toEqual({ status: "cancelled" });
    await expect(discord.finish(cancelled.proof)).rejects.toMatchObject({ code: "OAUTH_CANCELLED" });
    for (const iss of [undefined, "https://discord.com/", "https://accounts.google.com", ["https://discord.com", "https://discord.com"]]) {
      await expect(discord.callback({ state: login.state, code: "fixture-code", iss })).rejects.toMatchObject({ status: 400 });
    }
    expect(fetch).not.toHaveBeenCalled();
    await expect(discord.finish(await authorizeDiscord(login))).rejects.toMatchObject({ code: "OAUTH_ACCOUNT_CONFLICT" });
    expect(await discord.providers(bearer)).toEqual({ providers: ["discord"], githubLinked: false, discordLinked: false });

    const linking = await authorizeDiscord(await begin(discord, bearer));
    expect((await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1", [original.user.id])).rows).toEqual([]);
    await expect(discord.finish(linking, bearer)).resolves.toEqual({ status: "linked" });
    expect(await discord.providers(bearer)).toEqual({ providers: ["discord"], githubLinked: false, discordLinked: true });
    expect((await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1", [original.user.id])).rows)
      .toEqual([{ provider: "discord", provider_url: url }]);
    const avatars = createAccountAvatarRuntime(driver, auth.resolvePrincipal);
    const avatarRequest = { headers: { authorization: bearer } } as Parameters<typeof avatars.get>[0];
    expect(await avatars.get(avatarRequest)).toEqual({ source: "discord", provider: "discord", url });
    expect((await pool.query("SELECT avatar_url FROM auth_oauth_attempts WHERE id = $1", [linking.attemptId])).rows)
      .toEqual([{ avatar_url: null }]);

    profile = { ...profile, verified: false, email: "changed@example.test" };
    expect(await discord.finish(await authorizeDiscord(await begin(discord))))
      .toMatchObject({ status: "signed-in", session: { user: original.user } });

    profile = { ...profile, id: "157730590492196864", email: "discord-new@example.test" };
    await expect(discord.finish(await authorizeDiscord(await begin(discord))))
      .rejects.toMatchObject({ code: "OAUTH_VERIFIED_EMAIL_REQUIRED" });
    expect(await auth.users.findByEmail(profile.email)).toBeNull();
    profile.verified = true;
    await expect(discord.finish(await authorizeDiscord(await begin(discord))))
      .resolves.toMatchObject({ status: "signed-in", session: { user: { email: profile.email } } });
  });

  it("requires original QQ authorization and a verified email before passwordless account creation", async () => {
    const { driver, auth } = fixture();
    for (const migration of ["002_email_verification.sql", "004_account_avatars.sql", "005_discord_oauth.sql"]) await applyMigration(migration);
    const throttleMigration = await readFile(new URL("../migrations/ai/202611100002_auth_throttle.sql", import.meta.url), "utf8");
    await pool.query(throttleMigration.split("-- Down Migration")[0]!);
    await expect(assertQqOAuthStorage(driver)).rejects.toThrow("006_qq_oauth.sql");
    await applyMigration("006_qq_oauth.sql");
    await applyMigration("006_qq_oauth.sql");
    await assertQqOAuthStorage(driver);
    await assertDiscordOAuthStorage(driver);

    const ip = "192.0.2.61";
    const send = vi.fn(async (_message: EmailCodeMessage) => {});
    const emailAuth = createEmailAuthentication({
      driver, auth, throttle: createPgAuthThrottle(driver, env.HOROSA_JWT_SECRET),
      secret: "synthetic-qq-email-proof-tests-secret", send,
    });
    let openid = "A".repeat(32);
    const clientId = "12345678";
    const avatarUrl = "https://q.qlogo.cn/qqapp/12345678/fixture/100";
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://graph.qq.com");
      if (url.pathname === "/oauth2.0/token") return Response.json({ access_token: "fixture" });
      if (url.pathname === "/oauth2.0/me") return Response.json({ client_id: clientId, openid });
      expect(url.pathname).toBe("/user/get_user_info");
      return Response.json({ ret: 0, nickname: "QQ Fixture", figureurl_qq_2: avatarUrl, email: "ignored@example.test" });
    });
    const qq = createQqOAuth({ driver, auth, clientId, clientSecret: "fixture-secret",
      redirectUri: "https://oauth.example.test/api/v1/auth/oauth/qq/callback", fetch, recordProviderAvatar,
      registerWithEmailProof: emailAuth.registerWithProof });
    const beginBrowser = async () => {
      const verifier = randomBytes(32).toString("base64url");
      const start = await qq.start({ intent: "login", challenge: oauthChallenge(verifier), display: "mobile" }, undefined, ip, true);
      const params = new URL(start.authorizationUrl).searchParams;
      expect(params.get("display")).toBe("mobile");
      const cookie = `${oauthBrowserCookieName("qq", start.attemptId)}=${start.browserBinding}`;
      await expect(qq.callback({ state: params.get("state"), code: "fixture-code" }, cookie)).resolves.toEqual({ status: "browser-complete" });
      return { proof: { attemptId: start.attemptId, verifier }, cookie };
    };
    const codeFor = async (email: string) => {
      await emailAuth.send({ purpose: "register", email }, undefined, ip);
      await emailAuth.drain();
      const delivered = send.mock.calls.at(-1)![0];
      expect(delivered.to).toBe(email);
      return delivered.code;
    };

    const { proof, cookie } = await beginBrowser();
    const email = "qq-new@example.test";
    const code = await codeFor(email);
    const registration = { ...proof, emailRegistration: { email, code } };
    await expect(qq.finish(registration, undefined, ip)).resolves.toEqual({ status: "confirmation-required" });
    await expect(qq.finish(proof, undefined, ip, cookie)).resolves.toEqual({ status: "email-verification-required" });
    await expect(qq.finish({ ...proof, emailRegistration: { email: "bot@relay.tempmail.plus", code } }, undefined, ip, cookie))
      .rejects.toMatchObject({ code: "EMAIL_DISPOSABLE" });
    await expect(qq.finish({ ...proof, emailRegistration: { email, code: code === "654321" ? "123456" : "654321" } }, undefined, ip, cookie))
      .rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    expect(await auth.users.findByEmail(email)).toBeNull();
    const result = await qq.finish(registration, undefined, ip, cookie);
    if (result.status !== "signed-in") throw Error("Expected a QQ session after verifying email");
    const bearer = `Bearer ${result.session.accessToken}`;
    expect(result.session.user).toMatchObject({ email, displayName: "QQ Fixture" });
    expect(await auth.users.findByEmail(email)).toMatchObject({ passwordHash: null });
    expect(await emailAuth.status(bearer)).toMatchObject({ emailVerified: true });
    expect(await qq.providers(bearer)).toEqual({ providers: ["qq"], githubLinked: false, qqLinked: true });
    expect((await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1", [result.session.user.id])).rows)
      .toEqual([{ provider: "qq", provider_url: avatarUrl }]);
    await expect(qq.finish(registration, undefined, ip, cookie)).rejects.toMatchObject({ code: "OAUTH_ATTEMPT_EXPIRED" });
    const repeat = await beginBrowser();
    await expect(qq.finish(repeat.proof, undefined, ip, repeat.cookie)).resolves.toMatchObject({ status: "signed-in", session: { user: result.session.user } });

    openid = "B".repeat(32);
    const existingEmail = "qq-existing@example.test";
    const availableCode = await codeFor(existingEmail);
    const existing = await auth.service.register({ email: existingEmail, password, displayName: "Existing user" });
    const collision = await beginBrowser();
    await expect(qq.finish({ ...collision.proof, emailRegistration: { email: existingEmail, code: availableCode } }, undefined, ip, collision.cookie))
      .rejects.toMatchObject({ code: "EMAIL_EXISTS" });
    const existingBearer = `Bearer ${existing.accessToken}`;
    expect((await qq.providers(existingBearer)).qqLinked).toBe(false);
    const linking = await begin(qq, existingBearer);
    const approval = await qq.callback({ state: linking.state, code: "fixture-code" });
    if (approval.status !== "complete") throw Error("Expected confirmation for manual account binding");
    await expect(qq.finish({ ...linking.proof, completionCode: approval.completionCode }, existingBearer)).resolves.toEqual({ status: "linked" });
    const afterLink = await beginBrowser();
    await expect(qq.finish(afterLink.proof, undefined, ip, afterLink.cookie)).resolves.toMatchObject({ status: "signed-in", session: { user: existing.user } });
  });

  it("registers LINUX DO with local email proof and keeps the same account after a forum rename", async () => {
    const { driver, auth } = fixture();
    await applyMigration("002_email_verification.sql");
    await applyMigration("004_account_avatars.sql");
    const throttleMigration = await readFile(new URL("../migrations/ai/202611100002_auth_throttle.sql", import.meta.url), "utf8");
    await pool.query(throttleMigration.split("-- Down Migration")[0]!);
    await expect(assertLinuxDoOAuthStorage(driver)).rejects.toThrow("007_linuxdo_oauth.sql");
    await applyMigration("007_linuxdo_oauth.sql");
    await applyMigration("007_linuxdo_oauth.sql");
    await assertLinuxDoOAuthStorage(driver);
    await assertQqOAuthStorage(driver);
    await assertDiscordOAuthStorage(driver);
    expect((await pool.query("SELECT account_id FROM auth_oauth_identities WHERE provider = 'github' AND provider_subject = '9052'")).rows)
      .toEqual([{ account_id: legacyAccountId }]);

    const ip = "192.0.2.62";
    const send = vi.fn(async (_message: EmailCodeMessage) => {});
    const email = "forum-member@example.test";
    const emailAuth = createEmailAuthentication({ driver, auth, throttle: createPgAuthThrottle(driver, env.HOROSA_JWT_SECRET),
      secret: "synthetic-linuxdo-email-proof-test-secret", send });
    const forumProfile = { id: 3107, active: true, username: "before_rename", name: "Forum member",
      email: "u3107@linux.do", avatar_template: "/user_avatar/linux.do/fixture/{size}/42.png" };
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = String(input);
      if (url === "https://connect.linux.do/oauth2/token") return Response.json({ access_token: "fixture", token_type: "Bearer" });
      expect(url).toBe("https://connect.linux.do/api/user");
      return Response.json(forumProfile);
    });
    const linuxdo = createLinuxDoOAuth({ driver, auth, clientId: "fixture-id", clientSecret: "fixture-secret", fetch,
      redirectUri: "https://oauth.example.test/api/v1/auth/oauth/linuxdo/callback", recordProviderAvatar,
      registerWithEmailProof: emailAuth.registerWithProof });
    const startBrowser = async () => {
      const verifier = randomBytes(32).toString("base64url");
      const start = await linuxdo.start({ intent: "login", challenge: oauthChallenge(verifier) }, undefined, ip, true);
      const state = new URL(start.authorizationUrl).searchParams.get("state");
      const cookie = `${oauthBrowserCookieName("linuxdo", start.attemptId)}=${start.browserBinding}`;
      await expect(linuxdo.callback({ state, code: "fixture-code" }, cookie)).resolves.toEqual({ status: "browser-complete" });
      return { proof: { attemptId: start.attemptId, verifier }, cookie };
    };
    const { proof, cookie } = await startBrowser();
    await expect(linuxdo.finish(proof, undefined, ip)).resolves.toEqual({ status: "confirmation-required" });
    await expect(linuxdo.finish(proof, undefined, ip, cookie)).resolves.toEqual({ status: "email-verification-required" });
    expect(await auth.users.findByEmail(forumProfile.email)).toBeNull();
    await emailAuth.send({ purpose: "register", email }, undefined, ip);
    await emailAuth.drain();
    expect(send).toHaveBeenCalledExactlyOnceWith({ to: email, purpose: "register", code: expect.stringMatching(/^\d{6}$/) });
    const result = await linuxdo.finish({ ...proof, emailRegistration: { email, code: send.mock.calls[0]![0].code } }, undefined, ip, cookie);
    if (result.status !== "signed-in") throw Error("Expected a LINUX DO session after verifying email");
    const bearer = `Bearer ${result.session.accessToken}`;
    expect(result.session.user).toMatchObject({ email, displayName: "Forum member" });
    expect(await auth.users.findByEmail(email)).toMatchObject({ passwordHash: null });
    expect(await emailAuth.status(bearer)).toMatchObject({ emailVerified: true });
    expect(await linuxdo.providers(bearer)).toEqual({ providers: ["linuxdo"], githubLinked: false, linuxdoLinked: true });
    expect((await pool.query("SELECT provider, provider_url FROM auth_account_avatars WHERE account_id = $1", [result.session.user.id])).rows)
      .toEqual([{ provider: "linuxdo", provider_url: "https://linux.do/user_avatar/linux.do/fixture/128/42.png" }]);

    forumProfile.username = "after_rename";
    forumProfile.name = "Changed name";
    const repeat = await startBrowser();
    await expect(linuxdo.finish(repeat.proof, undefined, ip, repeat.cookie)).resolves
      .toMatchObject({ status: "signed-in", session: { user: result.session.user } });

    forumProfile.id = 3108;
    const existing = await auth.service.register({ email: "forum-link@example.test", password, displayName: "Local user" });
    const existingBearer = `Bearer ${existing.accessToken}`;
    const linking = await begin(linuxdo, existingBearer);
    const approval = await linuxdo.callback({ state: linking.state, code: "fixture-code" });
    if (approval.status !== "complete") throw Error("Expected confirmation for account linking");
    await expect(linuxdo.finish({ ...linking.proof, completionCode: approval.completionCode }, existingBearer)).resolves.toEqual({ status: "linked" });
    const linked = await startBrowser();
    await expect(linuxdo.finish(linked.proof, undefined, ip, linked.cookie)).resolves
      .toMatchObject({ status: "signed-in", session: { user: existing.user } });
  });
});
