import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createToolExecution } from "../src/headless/execution.js";
import { createLocalStore, type LocalStore } from "../src/headless/store.js";
import type { ToolArgs, ToolContext } from "../src/headless/toolTypes.js";
import { randomTools } from "../src/headless/tools/random.js";

const fixtures: Array<{ dir: string; stores: LocalStore[] }> = [];
afterEach(async () => {
  for (const { dir, stores } of fixtures.splice(0)) {
    await Promise.all(stores.map(store => store.close()));
    await unlink(join(dir, "state.sqlite"));
    await rmdir(dir);
  }
});

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "horosa-headless-random-"));
  const stores = [await createLocalStore(dir)];
  fixtures.push({ dir, stores });
  const store = stores[0]!;
  const now = new Date("2026-05-04T02:00:30Z");
  const web = vi.fn(async (_name, { args }: { args: Record<string, unknown> }) => {
    const seed = "tr1-" + "ab".repeat(32);
    const time = "2026-05-04 10:00:30";
    return { module: args.caseType, title: "示例事盘", time, method: "seed", cast: "软件代摇 · 示例卦",
      params: { date: "2026-05-04", time: "10:00:30", zone: "+08:00", latitude: 39.9, longitude: 116.4, options: { seed } },
      inputs: { seed }, result: { seed }, snapshot: "[起盘]\n示例卦", assumptions: [] };
  });
  const controller = new AbortController();
  const context = { store, signal: controller.signal, now: () => now, web, progress: vi.fn(), clientName: "test" } as unknown as ToolContext;
  const cast = randomTools.find(tool => tool.name === "cast_random_case")!;
  const args = { caseType: "jingjue", question: "  示例问题  " };
  const secondContext = async () => {
    const secondStore = await createLocalStore(dir);
    stores.push(secondStore);
    return { ...context, store: secondStore };
  };
  return { cast, context, secondContext, controller, args, store, web, records: () => store.list("records") };
}

describe("software casting tool", () => {
  it("waits for operator approval and reuses the original outcome on idempotent retries", async () => {
    const { cast, context, args, store, web, records } = await fixture();
    const settings = { store, tools: [cast], context: (_meta: unknown, signal: AbortSignal) => ({ ...context, signal }),
      verifyArguments: (_tool: unknown, value: unknown) => value as ToolArgs, policy: "auto" as const };
    const unattended = createToolExecution({ ...settings, canApprove: false });
    expect(unattended.list()).toEqual([]);
    const caller = { clientName: "test", idempotencyKey: "random-cast-1" };
    expect((await unattended.call(cast.name, args, caller)).body.error?.code).toBe("E_TOOL_DISABLED");
    const approved = createToolExecution({ ...settings, canApprove: true });
    const staged = await approved.call(cast.name, args, caller);
    expect(staged.body.error?.code).toBe("E_APPROVAL_REQUIRED");
    expect(await approved.call(cast.name, args, caller)).toEqual(staged);
    expect(web).not.toHaveBeenCalled();
    expect(records()).toEqual([]);
    const { approvalId } = staged.body.data as { approvalId: string };
    const result = await approved.approve(approvalId, "accept");
    expect(result.body).toMatchObject({ ok: true, data: { created: true, cid: expect.any(String) } });
    expect(await approved.approve(approvalId, "accept")).toEqual(result);
    expect(await approved.call(cast.name, args, caller)).toEqual(result);
    expect(web).toHaveBeenCalledTimes(1);
    expect(records()).toHaveLength(1);
  });

  it("requires approval and stores the reproducible data in a standard case record", async () => {
    const { cast, context, args, web, records } = await fixture();
    expect(cast).toMatchObject({ approval: true, level: "additive", timeoutMs: 120_000 });
    expect(cast.inputSchema).toMatchObject({ required: ["caseType", "question"], properties: { caseType: {
      enum: ["liuyao", "lingqi", "taixuan", "jingjue", "tarot", "geomancy"],
    } } });
    const response = await cast.run(args, context);
    expect(web).toHaveBeenCalledWith("buildRandomCase", { args: { ...args, question: "示例问题" }, now: "2026-05-04T02:00:30.000Z" });
    expect(response).toMatchObject({ created: true, persisted: true, record: { event: "示例事盘", caseType: args.caseType } });
    expect(records()).toEqual([expect.objectContaining({ kind: "case", caseType: "jingjue", title: "示例事盘", payload: {
      module: "jingjue", version: 1, savedAt: "2026-05-04T02:00:30.000Z", createdBy: "ai-assistant",
      inputs: expect.objectContaining({ seed: expect.stringMatching(/^tr1-\w{64}$/) }),
      params: expect.objectContaining({ zone: "+08:00" }), options: expect.objectContaining({ seed: expect.any(String) }),
      result: expect.objectContaining({ seed: expect.any(String) }), snapshot: "[起盘]\n示例卦",
      randomCast: { by: "software", question: "示例问题", at: "2026-05-04T02:00:30.000Z", method: "seed", recast: false },
    } })]);
  });

  it("allows an explicit recast and serializes concurrent same-question requests before drawing", async () => {
    const { cast, context, secondContext, args, store, web, records } = await fixture();
    const other = await secondContext();
    const concurrent = await Promise.allSettled([cast.run(args, context), cast.run({ ...args, question: "示例问题" }, other)]);
    expect(concurrent.find(result => result.status === "fulfilled")).toMatchObject({ value: { created: true, cid: expect.any(String) } });
    const duplicate = concurrent.find(result => result.status === "rejected");
    expect(["E_ARGS_INVALID", "E_CAST_IN_PROGRESS"]).toContain(duplicate?.reason.code);
    expect(web).toHaveBeenCalledTimes(1);
    await store.update(draft => {
      const saved = Object.values(draft.records ?? {})[0] as Record<string, unknown>;
      saved.archived = true;
    });
    await expect(cast.run(args, context)).rejects.toMatchObject({ code: "E_ARGS_INVALID" });
    expect(web).toHaveBeenCalledTimes(1);
    await expect(cast.run({ ...args, recast: true }, context)).resolves.toMatchObject({ created: true });
    await expect(cast.run({ ...args, caseType: "taixuan" }, context)).resolves.toMatchObject({ created: true });
    expect(records()).toHaveLength(3);
    expect(records()[1]).toMatchObject({ payload: { randomCast: { recast: true } } });
    expect(records()[2]).toMatchObject({ payload: { randomCast: { recast: false } } });
  });

  it("does not hold the database write lock while the engine is calculating", async () => {
    const { cast, context, secondContext, args, web } = await fixture();
    const other = await secondContext();
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    const original = web.getMockImplementation()!;
    web.mockImplementationOnce(async (...inputs) => {
      await waiting;
      return original(...inputs);
    });
    const casting = cast.run(args, context);
    try {
      await vi.waitFor(() => expect(web).toHaveBeenCalledTimes(1));
      let wrote = false;
      const unrelated = other.store.update(draft => { draft.unrelated = { key: true }; }).then(() => { wrote = true; });
      await vi.waitFor(() => expect(wrote).toBe(true), { timeout: 500 });
      await unrelated;
      await expect(cast.run(args, other)).rejects.toMatchObject({ code: "E_CAST_IN_PROGRESS" });
      expect(web).toHaveBeenCalledTimes(1);
    } finally {
      release();
      await casting;
    }
  });

  it("writes no record if normalization, calculation, or cancellation fails", async () => {
    const { cast, context, controller, args, web, records } = await fixture();
    await expect(cast.run({ ...args, question: "  " }, context)).rejects.toMatchObject({ code: "E_ARGS_INVALID" });
    expect(web).not.toHaveBeenCalled();
    web.mockRejectedValueOnce(new Error("backend not ready"));
    await expect(cast.run(args, context)).rejects.toMatchObject({ code: "E_CAST_BACKEND_FAILED" });
    const original = web.getMockImplementation()!;
    web.mockImplementationOnce(async (...inputs) => {
      const result = await original(...inputs);
      controller.abort(new Error("cancelled by test"));
      return result;
    });
    await expect(cast.run(args, context)).rejects.toThrow("cancelled by test");
    expect(records()).toEqual([]);
  });
});
