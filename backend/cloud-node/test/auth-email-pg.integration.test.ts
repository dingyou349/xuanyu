import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/app.js";
import { createEmailAuthentication, type EmailCodeMessage } from "../src/auth/email.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createPgAuthThrottle } from "../src/auth/throttle.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";

const databaseUrl = process.env.HOROSA_EMAIL_TEST_PG_URL;
const env = { HOROSA_JWT_SECRET: "synthetic-email-auth-test-signing-key", HOROSA_BCRYPT_COST: "4" };
const password = "fixture-password-123";
const ip = "127.0.0.1";

describe.runIf(Boolean(databaseUrl))("PostgreSQL email authentication", () => {
  const schema = `horosa_email_${randomUUID().replaceAll("-", "")}`;
  let admin: Pool;
  let pool: Pool;
  let schemaCreated = false;

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" || url.username !== "horosa_test" ||
        !/^\/horosa_test_[a-z0-9_]+$/.test(url.pathname) || url.search || url.hash) {
      throw Error("Email auth tests require a dedicated loopback PostgreSQL fixture");
    }
    admin = new Pool({ connectionString: url.href });
    await admin.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    pool = new Pool({ connectionString: url.href, options: `-c search_path=${schema}` });
    for (const file of ["1700000000000_baseline.sql", "ai/202611100002_auth_throttle.sql", "auth/002_email_verification.sql"]) {
      const sql = await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8");
      await pool.query(sql.split("-- Down Migration")[0]!);
    }
  });

  afterAll(async () => {
    await pool?.end();
    if (schemaCreated) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin?.end();
  });

  function fixture(sender: (message: EmailCodeMessage) => Promise<void> = async () => {}, rejectReservedRegistrationEmail = false) {
    const driver = createNodePgDriver(pool);
    const auth = createPersistentAuthRuntime({ driver, env });
    const throttle = createPgAuthThrottle(driver, env.HOROSA_JWT_SECRET);
    const send = vi.fn(sender);
    const emailAuth = createEmailAuthentication({
      driver, auth, throttle, secret: "synthetic-email-code-secret-for-tests", send, rejectReservedRegistrationEmail,
    });
    const code = () => send.mock.calls.at(-1)![0].code;
    return { auth, throttle, emailAuth, code, send };
  }

  it("verifies email at registration and signs in once with the latest mailbox proof", async () => {
    const { auth, emailAuth, code, send } = fixture();
    const email = "register@example.test";
    expect(await emailAuth.send({ purpose: "register", email: " Register@EXAMPLE.TEST " }, undefined, ip)).toEqual({ expiresIn: 600, retryAfter: 60 });
    await emailAuth.drain();
    expect(send).toHaveBeenCalledExactlyOnceWith({ purpose: "register", to: email, code: expect.stringMatching(/^\d{6}$/) });
    const registration = { purpose: "register", email, code: code(), displayName: "Fixture", password };
    await expect(emailAuth.complete({ purpose: "login", email, code: code() }, undefined, ip)).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    const session = await emailAuth.complete(registration, undefined, ip);
    expect(session).toMatchObject({ user: { email } });
    if (!("accessToken" in session)) throw Error("Expected registration session");
    expect(await emailAuth.status(`Bearer ${session.accessToken}`)).toEqual({ enabled: true, registrationRequiresCode: true, emailVerified: true });
    await expect(emailAuth.complete(registration, undefined, ip)).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });

    await emailAuth.send({ purpose: "login", email }, undefined, ip);
    await emailAuth.drain();
    const result = await Promise.allSettled([
      emailAuth.complete({ purpose: "login", email, code: code() }, undefined, ip),
      emailAuth.complete({ purpose: "login", email, code: code() }, undefined, ip),
    ]);
    expect(result.filter(value => value.status === "fulfilled")).toEqual([{ status: "fulfilled", value: expect.objectContaining({ user: session.user }) }]);
    expect(result.filter(value => value.status === "rejected")).toEqual([{ status: "rejected", reason: expect.objectContaining({ code: "EMAIL_CODE_INVALID" }) }]);
    expect(await auth.service.login({ email, password }, ip)).toMatchObject({ user: session.user });
  });

  it("rejects invalid and disposable signup addresses before issuing a code or checking a proof", async () => {
    const { emailAuth, send } = fixture(async () => {}, true);
    for (const [email, expected] of [
      ["register@relay.tempmail.plus", "EMAIL_DISPOSABLE"],
      ["bad..local@outlook.com", "EMAIL_ADDRESS_INVALID"],
      ["register@sub.example.org", "EMAIL_ADDRESS_INVALID"],
      ["register@sample.invalid", "EMAIL_ADDRESS_INVALID"],
    ]) {
      const input = { purpose: "register", email };
      await expect(emailAuth.send(input, undefined, "192.0.2.20")).rejects.toMatchObject({ status: 400, code: expected });
      await expect(emailAuth.complete({ ...input, code: "234567", password, displayName: "Fixture" }, undefined, "192.0.2.20"))
        .rejects.toMatchObject({ status: 400, code: expected });
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("shares signup limits across Gmail aliases and IPs while binding each code to its delivery address", async () => {
    const { emailAuth, code, send } = fixture();
    const register = { purpose: "register", displayName: "Alias fixture", password };
    const firstEmail = "h.orosa.fixture+one@gmail.com";
    const nextEmail = "horosafixture+two@googlemail.com";
    const sendTo = (email: string, source: number) => emailAuth.send({ purpose: "register", email }, undefined, "192.0.2." + source);
    await sendTo(firstEmail, 21);
    await emailAuth.drain();
    await sendTo(nextEmail, 22);
    await emailAuth.drain();
    const nextCode = code();
    await expect(emailAuth.complete({ ...register, email: "horosafixture+unsent@gmail.com", code: nextCode }, undefined, "192.0.2.23"))
      .rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    await expect(emailAuth.complete({ ...register, email: nextEmail, code: nextCode }, undefined, "192.0.2.22"))
      .resolves.toMatchObject({ user: { email: nextEmail } });
    await expect(emailAuth.complete({ ...register, email: firstEmail, code: send.mock.calls[0]![0].code }, undefined, "192.0.2.21"))
      .rejects.toMatchObject({ status: 429, code: "AUTH_RATE_LIMITED" });
    await sendTo("horosa.fixture+three@gmail.com", 23);
    await emailAuth.drain();
    await expect(sendTo("horosafixture+four@googlemail.com", 24)).rejects.toMatchObject({ status: 429, code: "AUTH_RATE_LIMITED" });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("limits rotating IPv6 addresses as one signup network and keeps login independent", async () => {
    const { throttle } = fixture();
    for (let host = 1; host <= 5; host++) {
      await throttle.check("register", "2001:db8:ff:10::" + host, "fixture" + host + "@example.test");
    }
    await expect(throttle.check("register", "2001:0db8:00ff:0010:abcd::6", "fixture6@example.test"))
      .rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
    await throttle.check("register", "2001:db8:ff:11::6", "fixture6@example.test");
    await throttle.check("login", "2001:db8:ff:10::6", "fixture6@example.test");
  });

  it("checks existing registration before dispatch and gives both addresses the same public receipt", async () => {
    const { auth, emailAuth, send } = fixture();
    const existing = "preflight-registered@example.test";
    const available = "preflight-available@example.test";
    await auth.service.register({ email: existing, password, displayName: "Existing account" });
    const old = await emailAuth.send({ purpose: "register", email: existing }, undefined, "192.0.2.81");
    const next = await emailAuth.send({ purpose: "register", email: available }, undefined, "192.0.2.82");
    await emailAuth.drain();
    expect(old).toEqual(next);
    expect(send).toHaveBeenCalledExactlyOnceWith({ purpose: "register", to: available, code: expect.stringMatching(/^\d{6}$/) });
  });

  it("requires a signed-in owner to verify legacy mailboxes and reset revokes old sessions", async () => {
    const { auth, emailAuth, code, send } = fixture();
    const email = "legacy@example.test";
    const old = await auth.service.register({ email, password, displayName: "Legacy" });
    const authorization = `Bearer ${old.accessToken}`;
    expect(await emailAuth.status(authorization)).toMatchObject({ emailVerified: false });
    await expect(emailAuth.send({ purpose: "login", email }, undefined, ip)).resolves.toEqual({ expiresIn: 600, retryAfter: 60 });
    expect(send).not.toHaveBeenCalled();
    await expect(emailAuth.send({ purpose: "verify", email: "other@example.test" }, authorization, ip)).rejects.toMatchObject({ status: 400 });
    await expect(emailAuth.send({ purpose: "verify", password: "wrong" }, authorization, ip))
      .rejects.toMatchObject({ code: "EMAIL_VERIFICATION_PASSWORD_INVALID" });
    await emailAuth.send({ purpose: "verify", password }, authorization, ip);
    const another = await auth.service.login({ email, password }, ip);
    await expect(emailAuth.complete({ purpose: "verify", code: code() }, `Bearer ${another.accessToken}`, ip))
      .rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    await expect(emailAuth.complete({ purpose: "verify", code: code() }, undefined, ip)).rejects.toMatchObject({ status: 401 });
    const refreshed = await auth.service.refresh({ refreshToken: old.refreshToken });
    const refreshedAuthorization = `Bearer ${refreshed.accessToken}`;
    await expect(emailAuth.complete({ purpose: "verify", code: code() }, refreshedAuthorization, ip)).resolves.toEqual({ verified: true });
    // The first, ineligible request occupies the same cooldown as a delivery.
    await pool.query("UPDATE auth_email_challenges SET sent_at=clock_timestamp()-interval '61 seconds' WHERE purpose='login' AND account_id IS NULL");
    await emailAuth.send({ purpose: "login", email }, undefined, "127.0.0.6");
    await emailAuth.drain();
    const oldLoginCode = code();
    const nextPassword = "new-fixture-password";
    await emailAuth.send({ purpose: "reset", email }, undefined, ip);
    await emailAuth.drain();
    expect(await emailAuth.complete({ purpose: "reset", email, password: nextPassword, code: code() }, undefined, ip))
      .toMatchObject({ user: old.user });
    await expect(auth.service.authenticate(refreshedAuthorization)).rejects.toMatchObject({ status: 401 });
    await expect(auth.service.refresh({ refreshToken: refreshed.refreshToken })).rejects.toMatchObject({ status: 401 });
    await expect(emailAuth.complete({ purpose: "login", email, code: oldLoginCode }, undefined, "127.0.0.6"))
      .rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    await expect(auth.service.login({ email, password }, ip)).rejects.toMatchObject({ status: 401 });
    await expect(auth.service.login({ email, password: nextPassword }, ip)).resolves.toMatchObject({ user: old.user });
  });

  it("enforces delivery cooldown, stores a keyed digest and retires codes after five incorrect guesses", async () => {
    const { emailAuth, code, send } = fixture();
    const email = "retry@example.test";
    const start = { purpose: "register", email };
    await emailAuth.send(start, undefined, "127.0.0.2");
    await emailAuth.drain();
    await expect(emailAuth.send(start, undefined, "127.0.0.2")).rejects.toMatchObject({ code: "EMAIL_CODE_COOLDOWN", status: 429 });
    expect(send).toHaveBeenCalledOnce();
    const correct = code();
    const { rows } = await pool.query("SELECT email_key, code_hash FROM auth_email_challenges WHERE purpose = 'register'");
    expect(rows.some(row => /^[a-f0-9]{64}$/.test(row.email_key) && /^[a-f0-9]{64}$/.test(row.code_hash ?? ""))).toBe(true);
    const input = { ...start, displayName: "Fixture", password, code: correct === "000000" ? "000001" : "000000" };
    for (let count = 0; count < 5; count++) {
      await expect(emailAuth.complete(input, undefined, "127.0.0.2")).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    }
    await expect(emailAuth.complete({ ...input, code: correct }, undefined, "127.0.0.2")).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
  });

  it("acknowledges anonymous requests before delivery and does not accept expired or unconfirmed deliveries", async () => {
    let finishDelivery!: () => void;
    const slowDelivery = new Promise<void>(resolve => { finishDelivery = resolve; });
    const { auth, emailAuth, send } = fixture(async () => slowDelivery);
    const email = "expiry@example.test";
    const status = await emailAuth.send({ purpose: "register", email }, undefined, "127.0.0.3");
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    const code = send.mock.calls[0]![0].code;
    const details = { purpose: "register", email, code, password, displayName: "Expired" };
    await expect(emailAuth.complete(details, undefined, "127.0.0.3")).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    await pool.query("UPDATE auth_email_challenges SET expires_at = clock_timestamp() - interval '1 second' WHERE code_hash IS NULL AND purpose='register'");
    finishDelivery();
    await emailAuth.drain();
    await expect(emailAuth.complete(details, undefined, "127.0.0.3")).rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
    expect(await auth.users.findByEmail(email)).toBeNull();
    const unavailable = fixture(async () => { throw Error("fixture mail failure"); });
    await expect(unavailable.emailAuth.send({ purpose: "login", email: "unknown@example.test" }, undefined, "127.0.0.3")).resolves.toEqual(status);
    await expect(unavailable.emailAuth.send({ purpose: "register", email: "bounced@example.test" }, undefined, "127.0.0.3")).resolves.toEqual(status);
    await unavailable.emailAuth.drain();
    const codeFromFailedSend = unavailable.code();
    await expect(unavailable.emailAuth.complete({ ...details, email: "bounced@example.test", code: codeFromFailedSend }, undefined, "127.0.0.3"))
      .rejects.toMatchObject({ code: "EMAIL_CODE_INVALID" });
  });

  it("leaves operator passwords on password auth even if their mailbox was verified earlier", async () => {
    const { auth, emailAuth, send } = fixture();
    const email = "operator@example.test";
    const operator = await auth.service.register({ email, password, displayName: "Operator" });
    await pool.query("UPDATE accounts SET email_verified_at=clock_timestamp(),role='ADMIN' WHERE id=$1", [operator.user.id]);
    for (const purpose of ["login", "reset"]) {
      await expect(emailAuth.send({ purpose, email }, undefined, "127.0.0.4")).resolves.toEqual({ expiresIn: 600, retryAfter: 60 });
    }
    expect(send).not.toHaveBeenCalled();
    expect(await auth.service.login({ email, password }, "127.0.0.4")).toMatchObject({ user: { role: "ADMIN" } });
  });

  it("publishes discoverable no-store routes and requires confirmation on legacy registration when enabled", async () => {
    const { auth, emailAuth, throttle } = fixture();
    const app = await buildServer({ auth, emailAuth, authThrottle: throttle });
    try {
      const status = await app.inject("/api/v1/auth/email/status");
      expect(status.headers["cache-control"]).toBe("private, no-store");
      expect(status.json()).toEqual({ enabled: true, registrationRequiresCode: true });
      const legacy = await app.inject({ method: "POST", url: "/api/v1/auth/register",
        payload: { email: "blocked@example.test", password, displayName: "Fixture" } });
      expect(legacy.statusCode).toBe(400);
      expect(legacy.json()).toMatchObject({ code: "EMAIL_CODE_REQUIRED" });
      const send = await app.inject({ method: "POST", url: "/api/v1/auth/email/code", payload: { purpose: "register", email: "http@example.test" } });
      expect(send.statusCode).toBe(200);
      expect(send.headers["cache-control"]).toBe("private, no-store");
      expect(send.json()).toEqual({ expiresIn: 600, retryAfter: 60 });
    } finally { await app.close(); }
  });

  it("preserves password login during schema rollout without turning off the registration proof requirement", async () => {
    const { auth } = fixture();
    const email = "compat@example.test";
    await auth.service.register({ email, password, displayName: "Compat" });
    const app = await buildServer({ auth, emailRegistrationRequired: true });
    try {
      const status = await app.inject("/api/v1/auth/email/status");
      expect(status.json()).toEqual({ enabled: false, registrationRequiresCode: false });
      const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password } });
      expect(login.statusCode).toBe(200);
      const signup = await app.inject({ method: "POST", url: "/api/v1/auth/register",
        payload: { email: "during-rollout@example.test", password, displayName: "Fixture" } });
      expect(signup.statusCode).toBe(503);
      expect(signup.json()).toMatchObject({ code: "EMAIL_AUTH_DISABLED" });
    } finally { await app.close(); }
  });
});
