import { spawn } from "node:child_process";
import { link, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createLocalStore, ensureCollection, type LocalStore } from "../src/headless/store.js";
import { applyRecordProposal, putLocalRecord, recordTools, undoRecordCopy } from "../src/headless/tools/records.js";

const tempDirectories: string[] = [];
const stores: LocalStore[] = [];
const time = Date.UTC(2026, 6, 1, 10);
const birth = "2000-01-01 12:00:15";

async function openStore(directory?: string): Promise<LocalStore> {
  if (!directory) {
    directory = await mkdtemp(join(tmpdir(), "horosa-headless-records-"));
    tempDirectories.push(directory);
  }
  const store = await createLocalStore(directory);
  stores.push(store);
  return store;
}

afterEach(async () => {
  await Promise.all(stores.splice(0).map(store => store.close()));
  await Promise.all(tempDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

function call(store: LocalStore, name: string, args: Record<string, unknown>, now = time) {
  const tool = recordTools.find(item => item.name === name)!;
  const context = { store, now: () => new Date(now), signal: new AbortController().signal };
  return tool.run(args, context as Parameters<typeof tool.run>[1]);
}

describe("local headless store", () => {
  it("serializes two open handles and rolls back a failed update", async () => {
    const first = await openStore(), second = await openStore(first.directory);
    let release!: () => void, entered!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const savingFirst = first.update(async draft => {
      ensureCollection(draft, "scheduleRuns")["task:slot"] = { count: 1 };
      entered();
      await pending;
    });
    await started;
    expect(second.read("scheduleRuns", "task:slot")).toBeUndefined();
    const savingSecond = second.update(draft => {
      const collection = ensureCollection(draft, "scheduleRuns");
      collection["task:slot"] = { count: (collection["task:slot"] as { count: number }).count + 1 };
    });
    release();
    await Promise.all([savingFirst, savingSecond]);
    await expect(first.update(draft => {
      ensureCollection(draft, "scheduleRuns")["task:slot"] = { count: 999 };
      throw Error("test rollback");
    })).rejects.toThrow("test rollback");
    expect(second.read("scheduleRuns", "task:slot")).toEqual({ count: 2 });
    await first.close();
    await second.close();
    expect((await openStore(first.directory)).list("scheduleRuns")).toEqual([{ count: 2 }]);
  });

  it("cannot see inherited collection names or record IDs", async () => {
    const store = await openStore();
    expect(store.list("constructor")).toEqual([]);
    expect(store.read("constructor", "prototype")).toBeUndefined();
    await store.update(draft => {
      Object.defineProperty(ensureCollection(draft, "records"), "__proto__", { value: { record: true }, enumerable: true });
    });
    expect(store.read("records", "__proto__")).toEqual({ record: true });
    expect(store.read("records", "constructor")).toBeUndefined();
    await store.update(draft => {
      const records = ensureCollection(draft, "records");
      records["__proto__"] = { record: false };
      ensureCollection(draft, "__proto__")["constructor"] = "another collection";
    });
    expect(store.read("records", "__proto__")).toEqual({ record: false });
    expect(store.read("__proto__", "constructor")).toBe("another collection");
  });

  it("lets separate processes update safely and recovers a write transaction abandoned on process exit", async () => {
    const store = await openStore();
    const script = [
      'const { createLocalStore, ensureCollection } = await import(process.argv[1]);',
      'const store = await createLocalStore(process.argv[2]);',
      'await store.update(draft => { ensureCollection(draft, "records").first = 1; });',
      'await store.update(async draft => {',
      '  ensureCollection(draft, "records").uncommitted = 2;',
      '  process.stdout.write("ready\\n");',
      '  process.stdin.resume();',
      '  await new Promise(() => {});',
      '});',
    ].join("\n");
    const source = new URL("../src/headless/store.ts", import.meta.url);
    const child = spawn(process.execPath, ["--input-type=module", "-e", script, source.href, store.directory], { stdio: ["pipe", "pipe", "pipe"] });
    const exited = once(child, "exit");
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", text => { stderr += String(text); });
    try {
      await Promise.race([
        once(child.stdout, "data"),
        exited.then(() => { throw Error(stderr || "子进程未开始测试事务"); }),
      ]);
      expect(store.read("records", "first")).toBe(1);
      expect(store.read("records", "uncommitted")).toBeUndefined();
      const committed = store.update(draft => { ensureCollection(draft, "records").second = 3; });
      child.kill();
      await exited;
      await committed;
      expect(store.snapshot().records).toEqual({ first: 1, second: 3 });
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    }
  });

  it("refuses a hard-linked database without modifying the other file", async () => {
    const directory = await mkdtemp(join(tmpdir(), "horosa-headless-records-"));
    tempDirectories.push(directory);
    const other = join(directory, "other-sqlite");
    await writeFile(other, "unrelated");
    await link(other, join(directory, "state.sqlite"));
    await expect(createLocalStore(directory)).rejects.toThrow("独立文件");
    expect(await readFile(other, "utf8")).toBe("unrelated");
  });
});

describe("local headless records", () => {
  it("proposes and atomically unlinks both directions only after explicit acceptance, then restores both on undo", async () => {
    const store = await openStore();
    await putLocalRecord(store, { id: "one", kind: "chart", title: "甲", relations: [{ cid: "two", type: "client" }, { cid: "three" }] }, time);
    await putLocalRecord(store, { id: "two", kind: "case", title: "乙", relations: [{ cid: "one", type: "chart" }] }, time);
    const result = await call(store, "propose_record_unlink", { recordId: "one", otherRecordId: "two", reason: "关系变动" });
    const { proposalId } = result as { proposalId: string };
    expect(store.read("records", "one")).toMatchObject({ revision: 1, relations: [{ cid: "two" }, { cid: "three" }] });
    expect(store.read("records", "two")).toMatchObject({ revision: 1, relations: [{ cid: "one" }] });
    await store.close();

    const reopened = await openStore(store.directory);
    await expect(applyRecordProposal(reopened, proposalId, "accept", time + 1)).resolves.toMatchObject({ ok: true, proposal: { status: "accepted" } });
    expect(reopened.read("records", "one")).toMatchObject({ revision: 2, relations: [{ cid: "three" }] });
    expect(reopened.read("records", "two")).toMatchObject({ revision: 2, relations: [] });
    await expect(applyRecordProposal(reopened, proposalId, "accept", time + 2)).resolves.toMatchObject({ ok: true, proposal: { status: "accepted" } });
    expect(reopened.read("records", "one")).toMatchObject({ revision: 2 });
    await expect(applyRecordProposal(reopened, proposalId, "revert", time + 3)).resolves.toMatchObject({ ok: true, proposal: { status: "reverted" } });
    expect(reopened.read("records", "one")).toMatchObject({ revision: 3, relations: [{ cid: "two", type: "client" }, { cid: "three" }] });
    expect(reopened.read("records", "two")).toMatchObject({ revision: 3, relations: [{ cid: "one", type: "chart" }] });
  });

  it("leaves both links intact when a pending unlink is rejected or its other record changes", async () => {
    const store = await openStore();
    const original = { id: "one", kind: "chart", title: "甲", relations: [{ cid: "two" }] } satisfies Parameters<typeof putLocalRecord>[1];
    await putLocalRecord(store, original, time);
    await putLocalRecord(store, { id: "two", kind: "case", title: "乙", relations: [{ cid: "one" }] }, time);
    const setup = async () => (await call(store, "propose_record_unlink", { recordId: "one", otherRecordId: "two" }) as { proposalId: string }).proposalId;
    const rejected = await setup(), stale = await setup();
    await expect(applyRecordProposal(store, rejected, "reject", time + 1)).resolves.toMatchObject({ ok: true, proposal: { status: "rejected" } });
    await putLocalRecord(store, { id: "two", kind: "case", title: "乙改", relations: [{ cid: "one" }] }, time + 2);
    await expect(applyRecordProposal(store, stale, "accept", time + 3)).resolves.toMatchObject({ ok: false, code: "E_PROPOSAL_CONFLICT" });
    expect(store.read("records", "one")).toMatchObject({ revision: 1, relations: [{ cid: "two" }] });
    expect(store.read("records", "two")).toMatchObject({ revision: 2, relations: [{ cid: "one" }] });
  });

  it("recovery uses the explicit trash record and refuses stale acceptance or undo", async () => {
    const store = await openStore();
    const input = { id: "removed", kind: "case", title: "回收事盘", deletedAt: time - 100 } as const;
    await putLocalRecord(store, input, time);
    const first = await call(store, "propose_record_recover", { recordId: "removed" }) as { proposalId: string };
    await putLocalRecord(store, { ...input, title: "新标题" }, time + 1);
    await expect(applyRecordProposal(store, first.proposalId, "accept", time + 2)).resolves.toMatchObject({
      ok: false, code: "E_PROPOSAL_CONFLICT", proposal: { status: "conflict" },
    });
    expect(store.read("records", "removed")).toMatchObject({ deletedAt: time - 100 });
    const second = await call(store, "propose_record_recover", { recordId: "removed" }) as { proposalId: string };
    await expect(applyRecordProposal(store, second.proposalId, "accept", time + 3)).resolves.toMatchObject({ ok: true });
    expect(store.read("records", "removed")).not.toHaveProperty("deletedAt");
    await expect(applyRecordProposal(store, second.proposalId, "revert", time + 4)).resolves.toMatchObject({ ok: true });
    expect(store.read("records", "removed")).toMatchObject({ deletedAt: time - 100 });
    const third = await call(store, "propose_record_recover", { recordId: "removed" }) as { proposalId: string };
    await applyRecordProposal(store, third.proposalId, "accept", time + 5);
    await putLocalRecord(store, { id: "removed", kind: "case", title: "已编辑" }, time + 6);
    await expect(applyRecordProposal(store, third.proposalId, "revert", time + 7)).resolves.toMatchObject({ ok: false, code: "E_UNDO_RECORD_CHANGED" });
    expect(store.read("records", "removed")).toMatchObject({ title: "已编辑" });
    expect(store.read("records", "removed")).not.toHaveProperty("deletedAt");
  });

  it("copies a selected historical revision with its settings and payload, and keeps revision lists free of private values", async () => {
    const store = await openStore();
    const source = { id: "birth", kind: "chart", title: "原名", time: birth, starred: true, archived: true, pinned: "top",
      relations: [{ cid: "other" }], celebrityId: "import-id", payload: { frozen: true }, settings: { chart: 1 }, notes: "原始私人备注" } as const;
    const entry = { ...source, relations: [...source.relations] };
    await putLocalRecord(store, entry, time);
    await putLocalRecord(store, { ...entry, title: "修改后", notes: "当前私人备注" }, time + 1);
    const listed = await call(store, "list_record_revisions", { recordId: "birth" });
    expect(listed).toMatchObject({ store: "chart", revisions: [{ at: time + 1, title: "原名", time: birth, changedFromCurrent: ["notes", "title"] }] });
    expect(JSON.stringify(listed)).not.toContain("私人备注");
    expect(recordTools.find(tool => tool.name === "copy_record")).toMatchObject({ approval: true });
    const copied = await call(store, "copy_record", { recordId: "birth", revisionAt: time + 1 }, time + 2) as {
      cid: string; undo: { payload: { cid: string; revision: number } };
    };
    expect(copied).toMatchObject({ fromRevision: true, store: "chart", title: "原名(历史版)" });
    expect(copied.cid).toMatch(/^local-/);
    expect(store.read("records", copied.cid)).toMatchObject({ settings: { chart: 1 }, payload: { frozen: true }, notes: "原始私人备注", revision: 1 });
    for (const key of ["relations", "archived", "pinned", "starred", "celebrityId"]) expect(store.read("records", copied.cid)).not.toHaveProperty(key);
    expect(store.read("records", "birth")).toMatchObject({ title: "修改后" });
    await expect(undoRecordCopy(store, copied.undo.payload, time + 3)).resolves.toBe(true);
    await expect(undoRecordCopy(store, copied.undo.payload, time + 4)).resolves.toBe(true);
    expect(store.read("records", copied.cid)).toMatchObject({ deletedAt: time + 3 });
  });

  it("finds same-name records within 24 civil hours by type and lists only trash IDs on the trash page", async () => {
    const store = await openStore();
    await putLocalRecord(store, { id: "a", kind: "chart", title: "甲", time: "-0001/02/03 12:00:10" }, time);
    await putLocalRecord(store, { id: "b", kind: "chart", title: "甲", time: "-0001-02-04T12:00:10" }, time);
    await putLocalRecord(store, { id: "c", kind: "chart", title: "甲", time: "-0001-02-03 11:59:59", deletedAt: time }, time);
    await putLocalRecord(store, { id: "d", kind: "case", title: "甲", time: "-0001-02-03 12:00:10" }, time);
    await putLocalRecord(store, { id: "e", kind: "chart", title: "甲", time: "-0001-02-10 12:00:10" }, time);
    expect(await call(store, "find_duplicate_records", {})).toMatchObject({
      total: 1, groups: [{ store: "chart", records: [{ cid: "a" }, { cid: "b" }] }],
    });
    expect(await call(store, "list_records", { inTrash: true, fields: "brief" })).toMatchObject({
      items: [{ cid: "c", kind: "chart", title: "甲" }], total: 1, nextOffset: null, truncated: false,
    });
  });

  it("groups an exact civil minute even when explicit zone offsets put records over 24 hours apart", async () => {
    const store = await openStore();
    await putLocalRecord(store, { id: "a", kind: "chart", title: "甲", time: "2000-01-01 12:00:00+14:00" }, time);
    await putLocalRecord(store, { id: "b", kind: "chart", title: "甲", time: "2000/01/01 12:00:45-12:00" }, time);
    expect(await call(store, "find_duplicate_records", {})).toMatchObject({ total: 1 });
  });

  it("withholds historical titles for removed records until they are restored", async () => {
    const store = await openStore();
    await putLocalRecord(store, { id: "removed", kind: "chart", title: "曾用标题" }, time);
    await putLocalRecord(store, { id: "removed", kind: "chart", title: "回收站中", deletedAt: time + 1 }, time + 1);
    await expect(Promise.resolve().then(() => call(store, "list_record_revisions", { recordId: "removed" })))
      .rejects.toMatchObject({ code: "E_RECORD_NOT_FOUND" });
  });

  it("undo descriptors cannot trash other records or an edited copy", async () => {
    const store = await openStore();
    const original = await putLocalRecord(store, { id: "original", kind: "chart", title: "原件" }, time);
    await expect(undoRecordCopy(store, { cid: original.id, revision: original.revision }, time + 1)).resolves.toBe(false);
    const copied = await call(store, "copy_record", { recordId: original.id }) as {
      cid: string; undo: { payload: { cid: string; revision: number } };
    };
    await putLocalRecord(store, { id: copied.cid, kind: "chart", title: "用户更新后的副本" }, time + 2);
    await expect(undoRecordCopy(store, copied.undo.payload, time + 3)).resolves.toBe(false);
    expect(store.read("records", copied.cid)).toMatchObject({ title: "用户更新后的副本", revision: 2 });
    expect(store.read("records", copied.cid)).not.toHaveProperty("deletedAt");
  });
});
