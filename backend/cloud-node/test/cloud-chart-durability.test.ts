import { expect, it, vi } from "vitest";
import { buildServer } from "../src/app.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import type { PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { createFakePg } from "./fake-pg.js";

it("refuses cloud chart writes until the default store is durable", async () => {
  const app = await buildServer();
  try {
    const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
      { email: "chart-durability@example.test", password: "Synthetic-42!", displayName: "Test" } });
    expect(registration.statusCode).toBe(200);
    const headers = { authorization: `Bearer ${registration.json().accessToken}` };
    const chart = { kind: "bazi", name: "示例", params: { date: "1990-01-01", time: "08:00:00",
      zone: "+08:00", latitude: 31.2, longitude: 121.4, gender: "male" }, coreVersion: "fixture",
      result: { kind: "bazi" }, calculatedAt: "2026-10-23T01:59:58Z" };
    for (const [method, url] of [
      ["POST", "/api/v1/charts"],
      ["PATCH", "/api/v1/charts/example"],
      ["DELETE", "/api/v1/charts/example"],
    ] as const) {
      const response = await app.inject({ method, url, headers, payload: method === "POST" ? chart : {} });
      expect(response.statusCode, `${method} ${url}`).toBe(503);
      expect(response.json().code).toBe("CLOUD_CHART_STORAGE_UNAVAILABLE");
    }
    const calculation = await app.inject({ method: "POST", url: "/api/v1/charts/calculate", payload: {} });
    expect(calculation.statusCode).not.toBe(503);
    const read = await app.inject({ method: "GET", url: "/api/v1/charts/summaries" });
    expect(read.statusCode).toBe(401);
    const listed = await app.inject({ url: "/api/v1/charts/summaries", headers });
    expect(listed.json()).toEqual([]);
  } finally {
    await app.close();
  }
});

it("serves a durable chart on a public worker, on another worker, and after a fresh login", async () => {
  const database = createFakePg();
  // The no-database suite checks routing and owner binding. Lock contention is verified on PostgreSQL.
  const query: PgTransactionalDriver["query"] = (statement) => {
    if (statement.text.startsWith("SELECT count(*) AS chart_count")) {
      const rows = database.rows("saved_charts").filter((record) => record.user_id === statement.values?.[0]);
      const bytes = rows.reduce((total, row) => total + ["name", "notes", "params_json", "settings_json", "result_json"]
        .reduce((sum, key) => sum + Buffer.byteLength(String(row[key] ?? "")), 0), 0);
      return Promise.resolve({ rows: [{ chart_count: rows.length, owner_bytes: bytes, database_bytes: 0 }] });
    }
    if (statement.text.startsWith("SELECT set_config(") || statement.text.startsWith("SELECT pg_advisory_xact_lock("))
      return Promise.resolve({ rows: [] });
    return database.driver.query({ ...statement, text: statement.text.replace(/ FOR UPDATE$/, "") });
  };
  const driver: PgTransactionalDriver = { query, withTransaction: (run) => run({ query }) };
  const auth = () => createPersistentAuthRuntime({ driver, env: { NODE_ENV: "test", HOROSA_BCRYPT_COST: "4",
    HOROSA_JWT_SECRET: "synthetic-cloud-archive-worker-37f8a68f" } });
  const replacement = vi.fn();
  const publicOptions = {
    publicApi: true, chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} }, chartDriver: driver,
    implemented: { "POST /api/v1/charts": replacement },
  };
  const first = await buildServer({ ...publicOptions, auth: auth() });
  const second = await buildServer({ ...publicOptions, auth: auth() });
  try {
    const owner = { email: "chart-durable-owner@example.test", password: "Synthetic-42!", displayName: "Owner" };
    const login = async (use: typeof first, credentials: typeof owner) => {
      const login = await use.inject({ method: "POST", url: "/api/v1/auth/login",
        payload: { email: credentials.email, password: credentials.password } });
      expect(login.statusCode).toBe(200);
      return { authorization: `Bearer ${login.json().accessToken}`, id: login.json().user.id };
    };
    const principal = async (use: typeof first, credentials: typeof owner) => {
      const registered = await use.inject({ method: "POST", url: "/api/v1/auth/register", payload: credentials });
      expect(registered.statusCode).toBe(200);
      return login(use, credentials);
    };
    const mine = await principal(first, owner);
    const other = await principal(second, { ...owner, email: "chart-durable-other@example.test" });
    const headers = { authorization: mine.authorization };
    const foreignHeaders = { authorization: other.authorization };
    const chart = { kind: "bazi", name: "归档命盘", recordType: "case", notes: "归档说明", settings: { school: "audit" },
      params: { date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.4, gender: "male" },
      coreVersion: "fixture", result: { kind: "bazi", points: [1, 2] }, calculatedAt: "2026-10-23T01:59:58Z",
      clientSaveId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    expect((await first.inject({ url: "/api/v1/charts/summaries" })).statusCode).toBe(401);
    const save = await first.inject({ method: "POST", url: "/api/v1/charts", headers, payload: chart });
    expect(save.statusCode, save.body).toBe(200);
    expect(save.headers["cache-control"]).toBe("private, no-store");
    expect(replacement).not.toHaveBeenCalled();
    const body = save.json();
    expect(body).toMatchObject({ recordType: chart.recordType, notes: chart.notes, settings: chart.settings, result: chart.result, revision: 0 });
    expect(database.rows("saved_charts")).toEqual([expect.objectContaining({ id: body.id, user_id: mine.id })]);

    const summaries = await first.inject({ url: "/api/v1/charts/summaries", headers });
    expect(summaries.json()).toEqual([expect.objectContaining({ id: body.id, revision: 0 })]);
    expect(summaries.json()[0]).not.toHaveProperty("result");
    expect((await first.inject({ url: "/api/v1/charts" })).statusCode).toBe(404);
    expect((await first.inject({ url: "/api/v1/charts", headers })).statusCode).toBe(404);
    expect((await second.inject({ url: "/api/v1/charts/summaries", headers: foreignHeaders })).json()).toEqual([]);
    const item = `/api/v1/charts/${body.id}`;
    for (const method of ["GET", "PATCH", "DELETE"] as const) {
      const response = await second.inject({ method, url: item, headers: foreignHeaders,
        ...(method === "PATCH" ? { payload: { expectedRevision: 0, name: "他人改写" } } : {}) });
      expect(response.statusCode).toBe(404);
    }
    const foreign = await second.inject({ method: "POST", url: "/api/v1/charts", headers: foreignHeaders, payload: chart });
    expect(foreign.statusCode).toBe(200);
    expect(foreign.json().id).not.toBe(body.id);
    const fresh = await login(second, owner);
    expect(fresh.id).toBe(mine.id);
    expect((await second.inject({ url: item, headers: { authorization: fresh.authorization } })).json()).toEqual(body);
    expect((await first.inject({ method: "POST", url: "/api/v1/charts/calculate", headers, payload: chart })).statusCode).toBe(404);
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});
