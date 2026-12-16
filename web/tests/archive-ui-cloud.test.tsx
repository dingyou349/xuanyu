import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  IDBFactory,
  IDBObjectStore,
  IDBDatabase as FakeDatabase,
} from "fake-indexeddb";
import App from "../src/App";
import { getSessionGeneration, logout, setSession } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import { exportBackup } from "../src/archive/backup";
import { SavePanel, type SaveOperation } from "../src/archive/SavePanel";
import type { Chart, Session } from "../src/types";
import type { PcChart } from "../src/pc/contract";
import type { ArchiveRecord } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";
import { a, b, calculate, chart, delayRouteRead, resultAnchor, server, uploads } from "./helpers/archiveUiHarness";
import { isCloudSummaries } from "./helpers/cloudArchiveResponses";
import { listScheduledSources } from "../src/ai/scheduledSource";
import { loadAllCloudSummaries } from "../src/archive/cloudPagination";

it("continues at the cloud cursor after another device deletes the first page anchor", async () => {
  setSession(a);
  const first = Array.from({ length: 25 }, (_, i) => ({
    id: `cloud-${i}`, name: `档案 ${i}`, kind: "astrology", ...(i === 24 ? { nextCursor: "legacy_1" } : {}),
  }));
  vi.stubGlobal("fetch", async (url: string) => {
    const query = new URL(url, window.location.href).searchParams;
    if (query.get("offset") === "0") return Response.json(first);
    if (query.get("cursor") === "legacy_1" && !query.has("offset")) {
      return Response.json([{ id: "tail", name: "最后一条云端档案", kind: "astrology" }]);
    }
    return Response.json([]);
  });
  render(<ArchivePanel session={a} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "加载更多云端档案" }));
  expect(await screen.findByText("最后一条云端档案")).toBeVisible();
  expect(screen.queryByRole("button", { name: "加载更多云端档案" })).toBeNull();
});

it("includes older cloud archives beyond 100 in scheduled source choices", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async (url: string) => {
    const query = new URL(url, window.location.href).searchParams;
    const offset = query.get("cursor") === "older" ? 100 : 0;
    return Response.json(Array.from({ length: offset ? 1 : 100 }, (_, i) => ({
      id: `source-${offset + i}`, name: `档案 ${offset + i}`, kind: "astrology", ...(i === 99 ? { nextCursor: "older" } : {}),
    })));
  });
  const { options } = await listScheduledSources(true);
  expect(options.some(option => option.key === "cloud:source-100")).toBe(true);
});

it("discards all cloud source pages when the account changes during continuation", async () => {
  setSession(a);
  const originalGeneration = getSessionGeneration();
  vi.stubGlobal("fetch", async (url: string) => {
    if (new URL(url, window.location.href).searchParams.get("cursor") === "older") {
      setSession(b);
      return Response.json([{ id: "tail", name: "旧账号的档案", kind: "astrology" }]);
    }
    return Response.json(Array.from({ length: 100 }, (_, i) => ({
      id: `source-${i}`, name: `档案 ${i}`, kind: "astrology", ...(i === 99 ? { nextCursor: "older" } : {}),
    })));
  });
  await expect(loadAllCloudSummaries()).rejects.toThrow();
  expect(getSessionGeneration()).toBeGreaterThan(originalGeneration);
});

it("returns from login to the cloud archive tab without uploading local records", async () => {
  server();
  const fallback = window.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => isCloudSummaries(url)
    ? Response.json([{ id: "session-cloud", name: "登录后恢复的云端档案", kind: "astrology" }])
    : fallback(url, init));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  fireEvent.click(within(screen.getByRole("tabpanel", { name: "云端" })).getByRole("button", { name: "登录 / 注册" }));
  const form = within(await screen.findByRole("dialog", { name: "欢迎回来" }));
  fireEvent.change(form.getByLabelText("邮箱"), { target: { value: a.user.email } });
  fireEvent.change(form.getByLabelText("密码"), { target: { value: "password123" } });
  fireEvent.click(form.getByRole("button", { name: "登录" }));
  await screen.findByText("登录后恢复的云端档案");
  expect(screen.getByRole("tab", { name: "云端" })).toHaveAttribute("aria-selected", "true");
  expect(uploads).toHaveLength(0);
});

it("distinguishes loading and failure from an empty cloud archive and retries on reconnect", async () => {
  setSession(a);
  let reply!: (response: Response) => void;
  let reads = 0;
  vi.stubGlobal("fetch", async () => {
    reads++;
    if (reads === 1) return new Promise<Response>((resolve) => { reply = resolve; });
    if (reads === 2) return Response.json({ code: "CLOUD_CHART_STORAGE_UNAVAILABLE" }, { status: 503 });
    return Response.json([{ id: "ready", name: "恢复后的云档案", kind: "astrology" }]);
  });
  render(<ArchivePanel session={a} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  await screen.findByText("正在读取云端档案…");
  expect(screen.queryByText("暂无匹配的云端档案。")).toBeNull();
  await act(async () => reply(Response.json({ unexpected: true })));
  fireEvent.click(await screen.findByRole("button", { name: "重试读取云端档案" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("云端档案服务暂不可用"));
  expect(screen.queryByText("暂无匹配的云端档案。")).toBeNull();
  act(() => window.dispatchEvent(new Event("online")));
  await screen.findByText("恢复后的云档案");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(reads).toBe(3);
});

it("local editing sends only fields actually changed since the editor opened", async () => {
  const existing = await archiveRepository.saveLocal(chart, { name: "本地编辑隔离", notes: "原备注" });
  render(<ArchivePanel session={null} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "编辑" }));
  fireEvent.change(await screen.findByLabelText("档案名称"), { target: { value: "更新本地名称" } });
  await archiveRepository.updateLocal(existing.id, { notes: "另一个页面更新的备注" });
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await screen.findByText("档案修改已保存");
  expect(await archiveRepository.getLocal(existing.id)).toMatchObject({ name: "更新本地名称", notes: "另一个页面更新的备注" });
});

it("keeps earlier cloud entries while fetching the next page of old records", async () => {
  setSession(a);
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const parsed = new URL(url, window.location.href);
    calls.push(parsed.search);
    const offset = Number(parsed.searchParams.get("offset"));
    const limit = Number(parsed.searchParams.get("limit"));
    const count = Math.min(limit, 101 - offset);
    return Response.json(Array.from({ length: count }, (_, row) => ({
      id: `cloud-${offset + row}`, name: `排盘档案 ${offset + row}`, kind: "astrology",
    })));
  });
  render(<ArchivePanel session={a} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  for (let offset = 25; offset <= 100; offset += 25) {
    fireEvent.click(await screen.findByRole("button", { name: "加载更多云端档案" }));
    await screen.findByText(`排盘档案 ${offset}`);
  }
  expect(screen.getByText("排盘档案 0")).toBeVisible();
  expect(screen.queryByRole("button", { name: "加载更多云端档案" })).toBeNull();
  expect(calls).toEqual([0, 25, 50, 75, 100].map(offset => `?limit=25&offset=${offset}`));
});

it("does not announce a local cloud copy when the storage reports a conflict", async () => {
  setSession(a);
  const cloud = { ...chart, id: "cloud-conflict", revision: 0 };
  vi.stubGlobal("fetch", async (url: string) => Response.json(isCloudSummaries(url) ? [cloud] : cloud));
  vi.spyOn(archiveRepository, "importLocal").mockResolvedValue({ imported: 0, skipped: 0,
    conflicts: [{ id: "local-id", existingId: "local-id", reason: "id" }], total: 1 });
  render(<ArchivePanel session={a} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "复制到本地" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("冲突，已保留本地版本");
  expect(screen.queryByText(/本地已保存/)).toBeNull();
});

it("late cloud open and fetched cloud history are cleared on identity switch", async () => {
  setSession(a);
  const cloud = {
    ...chart,
    id: "old-cloud",
    name: "旧账号云端结果",
    revision: 0,
  };
  let resolve!: (r: Response) => void;
  let reads = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (isCloudSummaries(url))
      return Response.json(
        new Headers(init?.headers).get("Authorization") === "Bearer token-A"
          ? [cloud]
          : [],
      );
    if (url.endsWith("/charts/old-cloud")) {
      reads++;
      return reads === 1
        ? Response.json(cloud)
        : new Promise<Response>((r) => {
            resolve = r;
          });
    }
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await waitFor(() => expect(document.querySelector(".deck-provenance-tag")).toHaveTextContent(/云端同步/));
  act(() => setSession(b));
  expect(screen.queryByText("旧账号云端结果")).toBeNull();
  act(() => window.history.back());
  await screen.findByRole("heading", { name: "命盘档案" });
  act(() => setSession(a));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await waitFor(() => expect(reads).toBe(2));
  await act(async () => {
    setSession(b);
    resolve(Response.json(cloud));
  });
  expect(screen.queryByText("旧账号云端结果")).toBeNull();
  expect(screen.queryByText(/云端同步/)).toBeNull();
});
it("late cloud save never reports new-account cloud success and keeps local commit", async () => {
  setSession(a);
  let resolve!: (r: Response) => void;
  server(
    async () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await waitFor(() => expect(uploads).toHaveLength(1));
  await act(async () => {
    setSession(b);
    resolve(Response.json({ ...chart, id: "old-save" }));
  });
  expect(screen.queryByText(/云端已保存/)).toBeNull();
  expect(screen.getByText(/本地已保存/)).toBeVisible();
  expect(await archiveRepository.listLocal()).toHaveLength(1);
});
it.each(["normalized", "PC"])("%s cloud copy is explicit, keeps captured provenance, and tab changes fetch only summaries", async (format) => {
  setSession(a);
  const cloud = { ...(format === "PC" ? completePc : chart), settings: chart.settings, id: "copy-cloud", revision: 3 };
  let details = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (isCloudSummaries(url)) return Response.json([cloud]);
    if (url.endsWith("/charts/copy-cloud")) {
      details++;
      return Response.json(cloud);
    }
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  await screen.findByText(cloud.name);
  expect(details).toBe(0);
  expect(await archiveRepository.listLocal()).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "复制到本地" }));
  await screen.findByText(/本地已保存/);
  const saved = (await archiveRepository.getAllLocal())[0];
  expect(saved.cloudSource).toEqual({
    id: "copy-cloud",
    userId: "A",
    revision: 3,
  });
  expect(saved.settings).toEqual(chart.settings);
  expect(saved.chart?.result).toEqual(cloud.result);
  expect(saved.chart?.params).toEqual(cloud.params);
  act(() => setSession(null));
  fireEvent.click(screen.getByRole("tab", { name: "本地" }));
  fireEvent.click(await screen.findByRole("button", { name: "复制到云端" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  act(() => window.history.back());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("heading", { name: "命盘档案" })).toBeVisible();
});
it("JSON import reports PC preservation and duplicates, opens original fields offline", async () => {
  server();
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  await screen.findByRole("heading", { name: "命盘档案" });
  const backup = JSON.stringify({
    format: "horosa-local-cases",
    version: 1,
    exportedAt: "2026-10-02 12:00:00",
    total: 1,
    cases: [
      {
        cid: "PC1",
        event: "PC 案例",
        caseType: "tarot",
        memo: "原笔记",
        futureField: { seed: 21 },
        payload: '{"cards":[1,9]}',
      },
    ],
  });
  const file = new File([backup], "pc.json", { type: "application/json" });
  fireEvent.change(screen.getByLabelText("导入备份"), {
    target: { files: [file] },
  });
  await screen.findByText(/导入 1，跳过 0/);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  expect(screen.getAllByText(/旧版桌面档案/).length).toBeGreaterThan(0);
  fireEvent.change(screen.getByLabelText("导入备份"), {
    target: { files: [file] },
  });
  await screen.findByText(/导入 0，跳过 1/);
  fireEvent.click(screen.getByRole("button", { name: "查看原始档案" }));
  await screen.findByText(/"futureField":/);
  expect(screen.getByText(/"seed": 21/)).toBeVisible();
  expect(uploads).toHaveLength(0);
});
it("import transaction failure rolls back and export storage failure never announces success", async () => {
  server();
  const record = await archiveRepository.saveLocal(chart);
  const backup = await exportBackup();
  await archiveRepository.deleteLocal(record.id);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  await screen.findByText(/暂无匹配/);
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  fireEvent.change(screen.getByLabelText("导入备份"), {
    target: { files: [new File([JSON.stringify(backup)], "backup.json")] },
  });
  await screen.findByText(/空间不足/);
  expect(await archiveRepository.listLocal()).toHaveLength(0);
  expect(screen.queryByText("导入报告")).toBeNull();
  vi.restoreAllMocks();
  vi.spyOn(IDBObjectStore.prototype, "getAll").mockImplementation(() => {
    throw new Error("database unreadable");
  });
  fireEvent.click(screen.getByRole("button", { name: "导出备份" }));
  await screen.findByText(/本地保存空间暂不可用/);
  expect(screen.queryByText(/下载已发起/)).toBeNull();
});
it("export rejects a library exceeding the supported count without emitting a download", async () => {
  server();
  const first = await archiveRepository.saveLocal(chart);
  await archiveRepository.importLocal(
    Array.from({ length: 1000 }, (_, i) => ({
      ...first,
      id: `${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`,
      name: `资料${i}`,
    })),
  );
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "导出备份" }));
  await screen.findByText(/备份超过/);
  expect(screen.queryByText(/下载已发起/)).toBeNull();
  expect(await archiveRepository.listLocal()).toHaveLength(1001);
});
it("name budget counts Unicode codepoints and preserves arbitrary settings", async () => {
  server();
  render(<App />);
  await calculate();
  fireEvent.change(screen.getByLabelText("保存名称"), {
    target: { value: "🌟".repeat(80) },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  expect((await archiveRepository.getAllLocal())[0].name).toBe("🌟".repeat(80));
  fireEvent.change(screen.getByLabelText("保存名称"), {
    target: { value: "🌟".repeat(81) },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/名称最多 80/);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
});
it("both retry restores a deleted local half before reporting local success", async () => {
  setSession(a);
  server(async () => Response.json({ message: "稍后重试" }, { status: 503 }));
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/云端保存失败/);
  const previous = (await archiveRepository.listLocal())[0];
  await archiveRepository.deleteLocal(previous.id);
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await waitFor(() => expect(uploads).toHaveLength(2));
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  expect(uploads[1].clientSaveId).toBe(uploads[0].clientSaveId);
});
it("failed upload retry survives modal close without new UUID or duplicate in-flight POST", async () => {
  setSession(a);
  let finish!: (r: Response) => void;
  server(
    async () =>
      new Promise<Response>((r) => {
        finish = r;
      }),
  );
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await waitFor(() => expect(uploads).toHaveLength(1));
  await act(async () =>
    finish(Response.json({ message: "暂时失败" }, { status: 503 })),
  );
  await screen.findByText(/暂时失败/);
  fireEvent.click(screen.getByRole("button", { name: "关闭保存" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const reopen = screen.getByRole("button", { name: "保存" });
  await waitFor(() => expect(reopen).toBeEnabled());
  fireEvent.click(reopen);
  await screen.findByRole("dialog", { name: "保存档案" });
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await waitFor(() => expect(uploads).toHaveLength(2));
  expect(uploads[1].clientSaveId).toBe(uploads[0].clientSaveId);
  await act(async () => finish(Response.json({ ...chart, id: "retry-ok", revision: 0 })));
  await screen.findByText(/云端已保存/);
});
