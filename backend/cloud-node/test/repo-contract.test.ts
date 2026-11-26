import { describe, expect, it } from "vitest";

import { ApiError } from "../src/errors.js";
import type { AsyncRepository } from "../src/repos/pg/driver.js";
import { createPgAiJobRepository } from "../src/repos/pg/aiJobs.js";
import { createPgChartRepository } from "../src/repos/pg/charts.js";
import { createPgOrderStores } from "../src/repos/pg/orders.js";
import { createPgSessionRepository } from "../src/repos/pg/sessions.js";
import { createPgUserRepository } from "../src/repos/pg/users.js";
import { createMemoryAiJobRepository } from "../src/repositories/aiJobs.js";
import { createMemoryChartRepository, type SavedChartRecord } from "../src/repositories/charts.js";
import { createMemoryOrderStores } from "../src/repos/orders.js";
import { createMemorySessionRepository, type SessionRepository } from "../src/repos/sessions.js";
import { createMemoryUserRepository } from "../src/repos/users.js";
import { createFakePg, type FakePg } from "./fake-pg.js";

/**
 * B8-13 契约测试：**同一批断言**分别跑内存实现（同步，本文件用 asyncPort 包一层）
 * 与 PG 适配器（假 driver，无第三方依赖），从而证明两套实现同端口同语义。
 *
 * 断言口径全部来自端口注释（src/repos/*.ts）与真实 DDL（migrations/*.sql），不是"PG 长得像内存"：
 *   · 重复 email / access_hash / (provider, transaction_id) / order_id → 409 CONFLICT
 *   · update(version 不符) → 409 CONFLICT；目标不存在 → 404 NOT_FOUND
 *   · 排序、LIMIT 100 截断、JSON 列字节往返、timestamptz 往返
 */
const NOW = new Date("2026-10-23T02:30:00Z");
const now = (): Date => NOW;

function asyncPort<T extends object>(repo: T): AsyncRepository<T> {
  const wrapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(repo)) {
    wrapped[key] =
      typeof value === "function"
        ? (...args: unknown[]): Promise<unknown> =>
            Promise.resolve().then(() => (value as (...inner: unknown[]) => unknown).apply(repo, args))
        : value;
  }
  return Object.freeze(wrapped) as AsyncRepository<T>;
}

interface Opened<T> {
  readonly port: T;
  readonly fake: FakePg | null;
}

interface Impl<T> {
  readonly id: string;
  open(): Opened<T>;
}

function impls<T>(memory: () => T, pg: (fake: FakePg) => T, blank: () => T): readonly Impl<T>[] {
  return [
    { id: "memory", open: () => ({ port: memory(), fake: null }) },
    {
      id: "pg(fake)",
      open: () => {
        const fake = createFakePg();
        return { port: pg(fake), fake };
      },
    },
    { id: "pg(fake,empty)", open: () => ({ port: blank(), fake: null }) },
  ].slice(0, 2);
}

async function expectApiError(run: () => Promise<unknown>, status: number, code: string): Promise<void> {
  const error = await run().then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  const apiError = error as ApiError;
  expect(apiError.status).toBe(status);
  expect(apiError.code).toBe(code);
}

describe("PG 适配器 ↔ 内存实现契约：users（accounts）", () => {
  const variants = impls(
    () => asyncPort(createMemoryUserRepository({ now })),
    (fake) => createPgUserRepository(fake.driver),
    () => asyncPort(createMemoryUserRepository({ now })),
  );

  it.each(variants)("$id insert/find/listAll/updateStatus", async (impl) => {
    const { port, fake } = impl.open();
    const alice = await port.insert({
      email: "alice@example.test",
      passwordHash: "hash-a",
      displayName: "Alice",
      createdAt: new Date("2026-10-23T02:30:00Z"),
    });
    expect(alice.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(alice.role).toBe("USER");
    expect(alice.status).toBe("ACTIVE");
    expect((await port.findByEmail("alice@example.test"))?.id).toBe(alice.id);
    expect(await port.findById(alice.id)).toMatchObject({ email: "alice@example.test", displayName: "Alice" });

    await port.insert({
      email: "bob@example.test",
      passwordHash: "hash-b",
      displayName: "Bob",
      role: "ADMIN",
      createdAt: new Date("2026-10-23T02:31:00Z"),
    });
    const listed = await port.listAll();
    expect(listed.map((row) => row.email)).toEqual(["bob@example.test", "alice@example.test"]);

    const disabled = await port.updateStatus(alice.id, "DISABLED");
    expect(disabled.status).toBe("DISABLED");
    expect((await port.findById(alice.id))?.status).toBe("DISABLED");
    await expectApiError(() => port.updateStatus("missing-id", "DISABLED"), 404, "NOT_FOUND");
    if (fake !== null) {
      const bound = fake.queries.find(
        (entry) => entry.statement.kind === "select" && entry.statement.where.some((condition) => condition.column === "id"),
      );
      expect(bound?.text).toContain("$1");
      expect(bound?.values[0]).toBe(alice.id);
      expect(fake.queries.every((entry) => !entry.text.includes("alice@example.test"))).toBe(true);
    }
  });

  it.each(variants)("$id 重复 email → 409 CONFLICT", async (impl) => {
    const { port } = impl.open();
    await port.insert({ email: "dup@example.test", passwordHash: "h", displayName: "Dup" });
    await expectApiError(
      () => port.insert({ email: "dup@example.test", passwordHash: "h2", displayName: "Dup2" }),
      409,
      "CONFLICT",
    );
    expect(await port.findByEmail("dup@example.test")).not.toBeNull();
  });
});

describe("PG 适配器 ↔ 内存实现契约：sessions", () => {
  const variants = impls<AsyncRepository<SessionRepository>>(
    () => asyncPort(createMemorySessionRepository({ now })),
    (fake) => createPgSessionRepository(fake.driver),
    () => asyncPort(createMemorySessionRepository({ now })),
  );

  const session = (suffix: string, createdAt: string) => ({
    userId: "user-1",
    accessHash: "access-" + suffix,
    refreshHash: "refresh-" + suffix,
    accessExpires: new Date("2026-10-23T03:30:00Z"),
    refreshExpires: new Date("2026-11-22T02:30:00Z"),
    createdAt: new Date(createdAt),
  });

  it.each(variants)("$id insert/find/revoke/entries", async (impl) => {
    const { port } = impl.open();
    const first = await port.insert(session("a", "2026-10-23T02:30:00Z"));
    expect(first.revoked).toBe(false);
    await port.insert(session("b", "2026-10-23T02:31:00Z"));

    expect((await port.findByAccessHash("access-a"))?.id).toBe(first.id);
    expect((await port.findByRefreshHash("refresh-b"))?.accessHash).toBe("access-b");
    expect(await port.findById("missing-session")).toBeNull();
    expect((await port.entries()).map((row) => row.accessHash)).toEqual(["access-a", "access-b"]);

    const revoked = await port.revoke(first.id);
    expect(revoked.revoked).toBe(true);
    await expectApiError(() => port.revoke("missing-session"), 404, "NOT_FOUND");
  });

  it.each(variants)("$id revokeAllForUser 只算未吊销的行", async (impl) => {
    const { port } = impl.open();
    const one = await port.insert(session("c", "2026-10-23T02:30:00Z"));
    await port.insert(session("d", "2026-10-23T02:31:00Z"));
    await port.revoke(one.id);
    expect(await port.revokeAllForUser("user-1")).toBe(1);
    expect(await port.revokeAllForUser("user-1")).toBe(0);
  });

  it.each(variants)("$id 重复 access_hash → 409 CONFLICT", async (impl) => {
    const { port } = impl.open();
    await port.insert(session("e", "2026-10-23T02:30:00Z"));
    await expectApiError(() => port.insert(session("e", "2026-10-23T02:31:00Z")), 409, "CONFLICT");
  });
});

describe("PG 适配器 ↔ 内存实现契约：products / orders / entitlements / audits", () => {
  const variants = impls(
    () => {
      const stores = createMemoryOrderStores({ now });
      return {
        products: asyncPort(stores.products),
        orders: asyncPort(stores.orders),
        entitlements: asyncPort(stores.entitlements),
        audits: asyncPort(stores.audits),
      };
    },
    (fake) => {
      const stores = createPgOrderStores(fake.driver);
      return stores;
    },
    () => {
      const stores = createMemoryOrderStores({ now });
      return {
        products: asyncPort(stores.products),
        orders: asyncPort(stores.orders),
        entitlements: asyncPort(stores.entitlements),
        audits: asyncPort(stores.audits),
      };
    },
  );

  it.each(variants)("$id products 只列 enabled 且按 createdAt 升序", async (impl) => {
    const { port } = impl.open();
    const { products } = port;
    await products.insert({
      id: "p-late",
      createdAt: new Date("2026-10-23T02:32:00Z"),
      name: "晚期会员",
      description: "desc",
      amountFen: 9900,
      durationDays: 30,
      enabled: true,
    });
    await products.insert({
      id: "p-off",
      createdAt: new Date("2026-10-23T02:31:30Z"),
      name: "下架",
      description: "desc",
      amountFen: 100,
      durationDays: 1,
      enabled: false,
    });
    await products.insert({
      id: "p-early",
      createdAt: new Date("2026-10-23T02:30:00Z"),
      name: "早期会员",
      description: "desc",
      amountFen: 1000,
      durationDays: 7,
      enabled: true,
    });
    expect((await products.listEnabled()).map((row) => row.id)).toEqual(["p-early", "p-late"]);
    expect(await products.findById("p-off")).toMatchObject({ enabled: false, amountFen: 100 });
    expect(await products.findById("p-missing")).toBeNull();
  });

  const order = (id: string, createdAt: string, extra: Record<string, unknown> = {}) => ({
    id,
    createdAt: new Date(createdAt),
    userId: "user-1",
    productId: "99999999-8888-7777-6666-555555555555",
    productName: "开发演示会员",
    amountFen: 9900,
    durationDays: 30,
    status: "PENDING" as const,
    provider: null,
    transactionId: null,
    refundRequested: false,
    ...extra,
  });

  it.each(variants)("$id orders insert/find/list/lock", async (impl) => {
    const { port } = impl.open();
    const { orders } = port;
    const first = await orders.insert(order("o-1", "2026-10-23T02:30:00Z"));
    expect(first.version).toBe(0);
    await orders.insert(order("o-2", "2026-10-23T02:31:00Z"));
    await orders.insert(order("o-3", "2026-10-23T02:29:00Z", { userId: "user-2" }));

    expect((await orders.findById("o-1"))?.productName).toBe("开发演示会员");
    expect((await orders.listByUser("user-1")).map((row) => row.id)).toEqual(["o-2", "o-1"]);
    expect((await orders.listAll()).map((row) => row.id)).toEqual(["o-2", "o-1", "o-3"]);
    expect((await orders.lock("o-1")).version).toBe(0);
    await expectApiError(() => orders.lock("o-missing"), 404, "NOT_FOUND");
  });

  it.each(variants)("$id orders 乐观并发：版本不符 409，缺失 404", async (impl) => {
    const { port } = impl.open();
    const { orders } = port;
    const created = await orders.insert(order("o-9", "2026-10-23T02:30:00Z"));
    const paid = await orders.update(
      { ...created, status: "PAID", provider: "wechat", transactionId: "wx-1", refundRequested: true },
      0,
    );
    expect(paid.version).toBe(1);
    expect(paid.status).toBe("PAID");
    expect((await orders.findById("o-9"))?.transactionId).toBe("wx-1");
    expect((await orders.findByProviderTransaction("wechat", "wx-1"))?.id).toBe("o-9");

    await expectApiError(() => orders.update({ ...paid, status: "CLOSED" }, 0), 409, "CONFLICT");
    await expectApiError(() => orders.update({ ...paid, id: "o-missing" }, 0), 404, "NOT_FOUND");
  });

  it.each(variants)("$id 重复 (provider, transaction_id) → 409 CONFLICT", async (impl) => {
    const { port } = impl.open();
    const { orders } = port;
    await orders.insert(order("o-10", "2026-10-23T02:30:00Z", { provider: "wechat", transactionId: "wx-dup" }));
    await expectApiError(
      () => orders.insert(order("o-11", "2026-10-23T02:31:00Z", { provider: "wechat", transactionId: "wx-dup" })),
      409,
      "CONFLICT",
    );
  });

  const entitlement = (id: string, orderId: string, createdAt: string, revoked = false) => ({
    id,
    createdAt: new Date(createdAt),
    orderId,
    userId: "user-1",
    productId: "99999999-8888-7777-6666-555555555555",
    startsAt: new Date("2026-10-23T02:30:00Z"),
    expiresAt: new Date("2026-11-22T02:30:00Z"),
    revoked,
  });

  it.each(variants)("$id entitlements 唯一 order_id + 只列未吊销 + update", async (impl) => {
    const { port } = impl.open();
    const { entitlements } = port;
    await entitlements.insert(entitlement("e-1", "o-1", "2026-10-23T02:30:00Z"));
    await entitlements.insert(entitlement("e-2", "o-2", "2026-10-23T02:31:00Z"));
    await expectApiError(
      () => entitlements.insert(entitlement("e-3", "o-1", "2026-10-23T02:32:00Z")),
      409,
      "CONFLICT",
    );
    expect((await entitlements.findByOrderId("o-1"))?.id).toBe("e-1");
    expect((await entitlements.listActiveByUser("user-1")).map((row) => row.id)).toEqual(["e-2", "e-1"]);

    const current = await entitlements.findByOrderId("o-2");
    expect(current).not.toBeNull();
    const revoked = await entitlements.update({ ...current!, revoked: true });
    expect(revoked.revoked).toBe(true);
    expect((await entitlements.listActiveByUser("user-1")).map((row) => row.id)).toEqual(["e-1"]);
  });

  it.each(variants)("$id audits 只追加且可读回", async (impl) => {
    const { port } = impl.open();
    const { audits } = port;
    const first = await audits.append("admin@example.test", "ENTITLEMENT_GRANTED", "o-1");
    expect(first.actor).toBe("admin@example.test");
    expect(first.action).toBe("ENTITLEMENT_GRANTED");
    expect(first.target).toBe("o-1");
    await audits.append("admin@example.test", "REFUND_CONFIRMED", "o-1");
    const entries = await audits.entries();
    expect(entries).toHaveLength(2);
    expect(entries.map((row) => row.action).sort()).toEqual(["ENTITLEMENT_GRANTED", "REFUND_CONFIRMED"]);
  });
});

describe("PG 适配器 ↔ 内存实现契约：saved_charts", () => {
  const variants = impls(
    () => asyncPort(createMemoryChartRepository()),
    (fake) => createPgChartRepository(fake.driver),
    () => asyncPort(createMemoryChartRepository()),
  );

  const chart = (id: string, createdAt: number, extra: Partial<SavedChartRecord> = {}): SavedChartRecord => ({
    id,
    userId: "user-1",
    name: "本命盘",
    kind: "bazi",
    coreVersion: "1.0.0",
    calculatedAt: 1761206400123,
    calculatedAtText: "2026-10-23 10:30",
    recordType: "CHART",
    notes: "备注",
    settingsJson: '{"houseSystem":"PLACIDUS"}',
    revision: 1,
    updatedAt: createdAt,
    createdAt,
    paramsJson: '{"date":"1990-01-01"}',
    resultJson: '{"a":1.0,"b":[1,2]}',
    ...extra,
  });

  it.each(variants)("$id insert/get/findByClientSaveId/replace/remove", async (impl) => {
    const { port } = impl.open();
    const record = chart("c-1", 1761206400000, { clientSaveId: "save-1" });
    await port.insert(record);
    const loaded = await port.get("c-1");
    expect(loaded).toMatchObject({ name: "本命盘", kind: "bazi", revision: 1 });
    expect((await port.findByClientSaveId("user-1", "save-1"))?.id).toBe("c-1");
    expect(await port.findByClientSaveId("user-2", "save-1")).toBeUndefined();
    expect(await port.get("c-missing")).toBeUndefined();

    await port.replace({ ...record, name: "本命盘 v2", revision: 2, updatedAt: 1761206400999 });
    expect((await port.get("c-1"))?.name).toBe("本命盘 v2");
    await expect(port.replace(chart("c-missing", 1761206400000))).rejects.toThrow("saved chart not found: c-missing");

    await port.remove("c-1");
    expect(await port.get("c-1")).toBeUndefined();
  });

  it.each(variants)("$id JSON 列字节往返（1.0 不塌陷、键序不变）+ timestamptz 往返", async (impl) => {
    const { port, fake } = impl.open();
    await port.insert(
      chart("c-json", 1761206400000, {
        settingsJson: '{"z":1,"a":2.0}',
        paramsJson: '{"x":1e3,"nested":{"k":1.50}}',
        resultJson: '{"long":1.0000000000000002}',
      }),
    );
    const loaded = await port.get("c-json");
    expect(loaded?.settingsJson).toBe('{"z":1,"a":2.0}');
    expect(loaded?.paramsJson).toBe('{"x":1e3,"nested":{"k":1.50}}');
    expect(loaded?.resultJson).toBe('{"long":1.0000000000000002}');
    expect(loaded?.calculatedAt).toBe(1761206400123);
    expect(loaded?.createdAt).toBe(1761206400000);
    if (fake !== null) {
      const written = fake.rows("saved_charts")[0];
      expect(written?.settings_json).toBe('{"z":1,"a":2.0}');
      // 1761206400000 = 2025-10-23T08:00:00Z（JDK Instant 真值，见 lib/instant.ts 文件头）
    expect(written?.created_at).toBe("2025-10-23T08:00:00Z");
    }
  });

  it.each(variants)("$id 汇总按 createdAt desc, id desc 分页，默认返回前 100 条", async (impl) => {
    const { port, fake } = impl.open();
    for (let index = 0; index < 105; index += 1) {
      await port.insert(chart("chart-" + String(index).padStart(3, "0"), 1761206400000 + Math.floor(index / 2)));
    }
    const summaries = await port.listSummaries("user-1");
    expect(summaries).toHaveLength(100);
    expect(summaries[0]?.id).toBe("chart-104");
    expect(summaries[99]?.id).toBe("chart-005");
    expect(summaries[0]).not.toHaveProperty("resultJson");
    if (fake) {
      const statement = fake.queries.at(-1)?.statement;
      expect(statement).toMatchObject({ kind: "select", limit: "$2", offset: "$3", orderBy: [
        { column: "created_at", direction: "DESC" }, { column: "id", direction: "DESC" },
      ] });
      if (statement?.kind === "select") expect(statement.columns).not.toContain("result_json");
    }
    const last = await port.listSummaries("user-1", { limit: 3, offset: 102 });
    expect(last.map((summary) => summary.id)).toEqual(["chart-002", "chart-001", "chart-000"]);
    expect(await port.listByUser("user-1")).toHaveLength(105);
    expect(await port.listByUser("user-2")).toHaveLength(0);
    expect((await port.all()).length).toBe(105);
  });

  it.each(variants)("$id 重复 id → Error（唯一约束口径）", async (impl) => {
    const { port } = impl.open();
    await port.insert(chart("c-dup", 1761206400000));
    await expect(port.insert(chart("c-dup", 1761206400001))).rejects.toThrow("saved chart already exists: c-dup");
  });

  it.each(variants)("$id saves each owner/key once and rejects stale or foreign mutations", async (impl) => {
    const { port } = impl.open();
    const birth = 1761206400000;
    const original = chart("original", birth, { clientSaveId: "replay", payloadHash: "original-hash" });
    const other = chart("other", birth, { clientSaveId: "replay", userId: "user-2" });
    const [a, b] = await Promise.all([port.saveOnce(original), port.saveOnce({ ...original, id: "duplicate" })]);
    expect(a).toMatchObject({ id: "original", payloadHash: "original-hash" });
    expect(b).toEqual(a);
    expect((await port.saveOnce(other)).id).toBe("other");
    expect(await port.getOwned("user-2", "original")).toBeUndefined();
    const [first, stale] = await Promise.all([
      port.updateOwnedMetadata("user-1", "original", 1, { name: "重命名", notes: "留存备注", updatedAt: birth + 1 }),
      port.updateOwnedMetadata("user-1", "original", 1, { name: "陈旧请求", notes: "", updatedAt: birth + 2 }),
    ]);
    expect(first).toMatchObject({ name: "重命名", notes: "留存备注", revision: 2, payloadHash: "original-hash", resultJson: original.resultJson });
    expect(stale).toBeUndefined();
    expect((await port.saveOnce({ ...original, id: "retry-after-edit" }))).toEqual(first);
    expect(await port.removeOwned("user-2", "original")).toBe(false);
    expect(await port.removeOwned("user-1", "original")).toBe(true);
    expect(await port.removeOwned("user-1", "original")).toBe(false);
    expect(await port.updateOwnedMetadata("user-1", "original", 2, { name: "陈旧请求", notes: "", updatedAt: birth + 2 })).toBeUndefined();
    expect(await port.getOwned("user-1", "original")).toBeUndefined();
    expect((await port.getOwned("user-2", "other"))?.id).toBe("other");
  });
});

describe("PG 适配器 ↔ 内存实现契约：ai_jobs / ai_admissions", () => {
  const variants = impls(
    () => asyncPort(createMemoryAiJobRepository()),
    (fake) => createPgAiJobRepository(fake.driver),
    () => asyncPort(createMemoryAiJobRepository()),
  );

  const job = (id: string, createdAt: number, extra: Record<string, unknown> = {}) => ({
    id,
    userId: "user-1",
    sourceIdsJson: '["c-1"]',
    summariesJson: "[]",
    question: "这张盘怎么样",
    template: "CHART_SUMMARY",
    providerLabel: "heuristic",
    model: "local",
    promptVersion: "v1",
    createdAt,
    status: "QUEUED" as const,
    version: 0,
    ...extra,
  });

  it.each(variants)("$id insert/get/save/remove/listByUser", async (impl) => {
    const { port } = impl.open();
    await port.insert(job("j-1", 1761206400000));
    expect((await port.get("j-1"))?.status).toBe("QUEUED");
    expect(await port.get("j-missing")).toBeUndefined();

    const running = await port.get("j-1");
    await port.save({ ...running!, status: "RUNNING", startedAt: 1761206400100, version: 1 });
    expect(await port.get("j-1")).toMatchObject({ status: "RUNNING", startedAt: 1761206400100, version: 1 });

    await port.insert(job("j-2", 1761206401000));
    expect((await port.listByUser("user-1")).map((row) => row.id)).toEqual(["j-2", "j-1"]);
    await port.remove("j-2");
    expect(await port.get("j-2")).toBeUndefined();
  });

  it.each(variants)("$id save 对不存在的 id 退化为插入", async (impl) => {
    const { port } = impl.open();
    await port.save(job("j-new", 1761206400000, { status: "SUCCEEDED", output: "ok" }));
    expect(await port.get("j-new")).toMatchObject({ status: "SUCCEEDED", output: "ok" });
  });

  it.each(variants)("$id countUnfinished 只算 QUEUED/RUNNING", async (impl) => {
    const { port } = impl.open();
    await port.insert(job("j-q", 1761206400000));
    await port.insert(job("j-r", 1761206400001, { status: "RUNNING" }));
    await port.insert(job("j-s", 1761206400002, { status: "SUCCEEDED" }));
    await port.insert(job("j-f", 1761206400003, { status: "FAILED" }));
    expect(await port.countUnfinished("user-1")).toBe(2);
    expect(await port.countUnfinished("user-2")).toBe(0);
  });

  it.each(variants)("$id 准入计数（> since）与清理（<= before）", async (impl) => {
    const { port } = impl.open();
    await port.recordAdmission("user-1", 1761206400000);
    await port.recordAdmission("user-1", 1761206401000);
    await port.recordAdmission("user-2", 1761206401000);
    expect(await port.countRecentAdmissions("user-1", 1761206400000)).toBe(1);
    expect(await port.countRecentAdmissions("user-1", 1761206399000)).toBe(2);
    await port.cleanAdmissions(1761206400000);
    expect(await port.countRecentAdmissions("user-1", 0)).toBe(1);
  });

  it.each(variants)("$id 列表最多 100 条且 createdAt desc, id desc", async (impl) => {
    const { port } = impl.open();
    for (let index = 0; index < 105; index += 1) {
      await port.insert(job("job-" + String(index).padStart(3, "0"), 1761206400000 + index));
    }
    const listed = await port.listByUser("user-1");
    expect(listed).toHaveLength(100);
    expect(listed[0]?.id).toBe("job-104");
    expect((await port.all()).length).toBe(105);
  });
});
