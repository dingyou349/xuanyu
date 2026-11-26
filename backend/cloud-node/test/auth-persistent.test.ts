import { describe, expect, it, vi } from "vitest";

import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { createAuthService } from "../src/auth/service.js";
import { createJwtService } from "../src/auth/tokens.js";
import type { PgDriver, PgQuery, PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { createMemorySessionRepository } from "../src/repos/sessions.js";
import { createMemoryUserRepository } from "../src/repos/users.js";
import { createFakePg, type FakePg } from "./fake-pg.js";

const env = { HOROSA_JWT_SECRET: "synthetic-auth-transaction-test-signing-secret", HOROSA_BCRYPT_COST: "4" };
const account = { email: "persistent@example.test", password: "Synthetic-42!", displayName: "Fixture" };

/** Runs the real persistent adapter with isolated transaction state and a one-shot write failure. */
function authWithFailingWrite() {
  let committed = createFakePg();
  let failSession = false;
  const execute = async (store: FakePg, statement: PgQuery) => {
    if (failSession && statement.text.startsWith("INSERT INTO sessions")) {
      failSession = false;
      throw Error("synthetic session insert failure");
    }
    const text = statement.text.endsWith(" FOR UPDATE")
      ? statement.text.slice(0, -" FOR UPDATE".length).replace(/\s*=\s*/g, " = ") : statement.text;
    return store.driver.query({ ...statement, text });
  };
  let previous = Promise.resolve();
  const driver: PgTransactionalDriver = {
    query: statement => execute(committed, statement),
    withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
      const task = previous.then(async () => {
        const snapshot = createFakePg({ schema: committed.schema });
        for (const table of ["accounts", "sessions"]) {
          for (const row of committed.rows(table)) snapshot.seed(table, { ...row });
        }
        const result = await work({ query: statement => execute(snapshot, statement) });
        committed = snapshot;
        return result;
      });
      previous = task.then(() => undefined, () => undefined);
      return task;
    },
  };
  return { auth: createPersistentAuthRuntime({ driver, env }), failNextSessionInsert: () => { failSession = true; } };
}

/** Exercise the same asynchronous boundary as PostgreSQL, including a restart. */
describe("persistent account authentication", () => {
  it("lets registration retry after the initial session insert fails", async () => {
    const { auth, failNextSessionInsert } = authWithFailingWrite();
    failNextSessionInsert();
    await expect(auth.service.register(account)).rejects.toThrow("synthetic session insert failure");
    expect(await auth.users.findByEmail(account.email)).toBeNull();
    expect(await auth.sessions.entries()).toEqual([]);

    const registered = await auth.service.register(account);
    expect(registered.user.email).toBe(account.email);
    expect(await auth.service.authenticate(`Bearer ${registered.accessToken}`)).toMatchObject({ user: { id: registered.user.id } });
  });

  it("lets refresh retry after the replacement session insert fails", async () => {
    const { auth, failNextSessionInsert } = authWithFailingWrite();
    const registered = await auth.service.register(account);
    const previous = await auth.service.authenticate(`Bearer ${registered.accessToken}`);
    failNextSessionInsert();
    const body = { refreshToken: registered.refreshToken };
    await expect(auth.service.refresh(body)).rejects.toThrow("synthetic session insert failure");
    expect(await auth.sessions.findById(previous.session.id)).toMatchObject({ revoked: false });
    expect(await auth.sessions.entries()).toHaveLength(1);

    const rotations = await Promise.allSettled([auth.service.refresh(body), auth.service.refresh(body)]);
    expect(rotations.map(result => result.status === "fulfilled" ? result.value.user.id : result.reason.code))
      .toEqual(expect.arrayContaining([registered.user.id, "UNAUTHORIZED"]));
    expect(await auth.sessions.findById(previous.session.id)).toMatchObject({ revoked: true });
    expect(await auth.sessions.entries()).toHaveLength(2);
  });

  it("reports the same email conflict when two registrations start together", async () => {
    const { auth } = authWithFailingWrite();
    const results = await Promise.allSettled([auth.service.register(account), auth.service.register(account)]);
    expect(results.map(result => result.status === "fulfilled" ? result.value.user.email : [result.reason.status, result.reason.code]))
      .toEqual(expect.arrayContaining([account.email, [409, "EMAIL_EXISTS"]]));
    expect(await auth.users.listAll()).toHaveLength(1);
    expect(await auth.sessions.entries()).toHaveLength(1);
  });

  it("uses async account/session stores across service instances and consumes a refresh only once", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    const asyncUsers = {
      findByEmail: async (email: string) => users.findByEmail(email),
      findById: async (id: string) => users.findById(id),
      insert: async (value: Parameters<typeof users.insert>[0]) => users.insert(value),
      listAll: async () => users.listAll(),
      updateStatus: async (id: string, status: string) => users.updateStatus(id, status),
    };
    const asyncSessions = {
      insert: async (value: Parameters<typeof sessions.insert>[0]) => sessions.insert(value),
      findById: async (id: string) => sessions.findById(id),
      findByAccessHash: async (hash: string) => sessions.findByAccessHash(hash),
      findByRefreshHash: async (hash: string) => sessions.findByRefreshHash(hash),
      revoke: async (id: string) => sessions.revoke(id),
      revokeAllForUser: async (id: string) => sessions.revokeAllForUser(id),
      entries: async () => sessions.entries(),
    };
    const jwt = createJwtService({ algorithm: "HS256", kid: null,
      secret: Buffer.from("persistent-test-signing-secret-at-least-32-bytes"), privateKeyPem: null, publicKeyPem: null });
    const makeService = () => createAuthService({ users: asyncUsers, sessions: asyncSessions, jwt, bcryptCost: 4,
      rotateSession: async (_user, previous, next) => sessions.rotateRefresh(previous, next, new Date()) });
    const first = makeService();
    const registered = await first.register({ email: "persist@example.test", password: "Synthetic-42!", displayName: "Test" });
    const restarted = makeService();
    const login = await restarted.login({ email: "persist@example.test", password: "Synthetic-42!" }, "127.0.0.1");
    expect(login.user.id).toBe(registered.user.id);
    expect((await restarted.authenticate(`Bearer ${registered.accessToken}`)).user.id).toBe(registered.user.id);

    const rotations = await Promise.allSettled([
      first.refresh({ refreshToken: login.refreshToken }),
      restarted.refresh({ refreshToken: login.refreshToken }),
    ]);
    expect(rotations.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(rotations.filter((result) => result.status === "rejected")).toHaveLength(1);
  });
});

describe("account session guard", () => {
  const jwt = createJwtService({ algorithm: "HS256", kid: null, secret: Buffer.from(env.HOROSA_JWT_SECRET),
    privateKeyPem: null, publicKeyPem: null });

  it("a provider-only account never passes password login, even when the dummy comparison matches", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    users.insert({ email: account.email, displayName: account.displayName, passwordHash: null });
    const verifyPassword = vi.fn(async () => true);
    const service = createAuthService({ users, sessions, jwt, verifyPassword, dummyPasswordHash: "synthetic-dummy-hash",
      rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, new Date()) });
    await expect(service.login({ email: account.email, password: account.password }, "127.0.0.1")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(verifyPassword).toHaveBeenCalledWith(account.password, "synthetic-dummy-hash");
    expect(sessions.entries()).toEqual([]);
  });

  it("reserves pending verifications against the same login limit", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    let complete!: () => void;
    const blocked = new Promise<void>(resolve => { complete = resolve; });
    const verifyPassword = vi.fn(async () => { await blocked; return false; });
    const service = createAuthService({ users, sessions, jwt, verifyPassword, loginAttemptLimit: 2,
      rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, new Date()) });
    const login = () => service.login({ email: account.email, password: account.password }, "127.0.0.1");
    const batch = Promise.allSettled([login(), login(), login()]);
    complete();
    const results = await batch;
    expect(verifyPassword).toHaveBeenCalledTimes(2);
    expect(results).toEqual([
      { status: "rejected", reason: expect.objectContaining({ code: "UNAUTHORIZED" }) },
      { status: "rejected", reason: expect.objectContaining({ code: "UNAUTHORIZED" }) },
      { status: "rejected", reason: expect.objectContaining({ code: "LOGIN_THROTTLED" }) },
    ]);
    await expect(login()).rejects.toMatchObject({ code: "LOGIN_THROTTLED" });
  });

  it("anchors the failure window to when verification was admitted", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    const start = Date.parse("2026-01-01T00:00:00Z");
    let clock = start;
    const now = () => new Date(clock);
    const verifyPassword = vi.fn(async () => { clock += 4_000; return false; });
    const service = createAuthService({ users, sessions, now, jwt, verifyPassword,
      loginAttemptLimit: 1, loginAttemptWindowSeconds: 10,
      rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, now()) });
    const login = () => service.login({ email: account.email, password: account.password }, "127.0.0.1");
    await expect(login()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    clock = start + 10_000;
    await expect(login()).rejects.toMatchObject({ code: "LOGIN_THROTTLED" });
    clock += 1;
    await expect(login()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(verifyPassword).toHaveBeenCalledTimes(2);
  });

  it("clears prior credential failures when valid credentials encounter a session write failure", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    users.insert({ email: account.email, displayName: account.displayName, passwordHash: "synthetic" });
    const issueSession = vi.fn(async (_user, row: Parameters<typeof sessions.insert>[0]) => sessions.insert(row))
      .mockRejectedValueOnce(Error("synthetic session insert failure"));
    const service = createAuthService({ users, sessions, jwt, issueSession,
      verifyPassword: async password => password === account.password, loginAttemptLimit: 2,
      rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, new Date()) });
    const login = (password: string) => service.login({ email: account.email, password }, "127.0.0.1");
    await expect(login("wrong-password")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(login(account.password)).rejects.toThrow("synthetic session insert failure");
    await expect(login("wrong-password")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(login(account.password)).resolves.toMatchObject({ user: { email: account.email } });
  });

  it("rejects access when its persisted expiry has elapsed, while refresh remains valid", async () => {
    const users = createMemoryUserRepository();
    const sessions = createMemorySessionRepository();
    const now = () => new Date("2026-01-01T00:00:00Z");
    const service = createAuthService({ users, sessions: { ...sessions, findById(id) {
      const row = sessions.findById(id);
      return row === null ? null : { ...row, accessExpires: now() };
    } }, now, jwt, bcryptCost: 4, rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, now()) });
    const registered = await service.register(account);
    await expect(service.authenticate(`Bearer ${registered.accessToken}`)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(service.refresh({ refreshToken: registered.refreshToken })).resolves.toMatchObject({ user: registered.user });
  });
});
