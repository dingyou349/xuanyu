import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { openAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";
import { IDBFactory } from "fake-indexeddb";
import complete from "../../pc-contract/fixtures/complete-natal.json";
import * as transport from "../src/api";
import { SavePanel, type SaveOperation } from "../src/archive/SavePanel";
import { archiveRepository } from "../src/archive/repository";
import { cloneJson } from "../src/archive/types";
import type { PcChart, PcOperationRequest } from "../src/pc/contract";
import type { Chart, Session } from "../src/types";
import { ResultPanel } from "../src/ResultPanel";
import { AIPanel } from "../src/AIPanel";
import { cloudSaveReceipt, isCloudSummaries } from "./helpers/cloudArchiveResponses";

const pcFixture = complete as unknown as PcChart;
const request: PcOperationRequest = { version: 1, operation: "astro.chart", params: pcFixture.params };
const account = (id: string): Session => ({ accessToken: `token-${id}`, refreshToken: `refresh-${id}`, expiresIn: 900,
  user: { id, email: `${id}@test.cn`, displayName: id, role: "USER", status: "ACTIVE" } });
let uploads: any[];
function server(upload?: (body: any) => Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/charts") && init?.method === "POST") {
      const body = JSON.parse(init.body as string);
      if (uploads.length >= 10) throw new Error("unexpected repeated upload");
      uploads.push(body);
      return upload ? upload(body) : cloudSaveReceipt(body, "cloud-pc");
    }
    if (isCloudSummaries(url)) return Response.json([]);
    return Response.json({ coreConfigured: true });
  });
}
function panel(chart = pcFixture, operations: SaveOperation[] = [], onLogin = vi.fn()) {
  return <SavePanel chart={chart} generation={transport.getSessionGeneration()} operations={operations}
    provenance={{ origin: "anonymous" }} onLogin={onLogin} onClose={() => {}} />;
}
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  transport.setSession(null);
  uploads = [];
});
afterEach(() => {
  transport.setSession(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("PC login preserves pending snapshot without auto-upload", async () => {
  server();
  const onLogin = vi.fn();
  const operations: SaveOperation[] = [];
  const view = render(panel(pcFixture, operations, onLogin));
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  expect(onLogin).toHaveBeenCalledOnce();
  expect(uploads).toHaveLength(0);
  await act(async () => { transport.setSession(account("A")); });
  view.rerender(panel(pcFixture, operations, onLogin));
  expect(uploads).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toMatchObject({ calculationFormat: "pc-v1", params: pcFixture.params, result: pcFixture.result });
  expect(uploads[0]).not.toHaveProperty("id");
});

it("PC local metadata preserves all detached nested source values", async () => {
  server();
  const source = cloneJson(pcFixture);
  const detached = cloneJson(source);
  render(panel(detached));
  source.result.restore.baselineDate.jdn = 999;
  source.params.pos = "changed outside pending snapshot";
  fireEvent.change(screen.getByLabelText("保存名称"), { target: { value: "父标签" } });
  fireEvent.change(screen.getByLabelText("保存备注"), { target: { value: "父备注🙂" } });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  const [saved] = await archiveRepository.getAllLocal();
  expect(saved).toMatchObject({ name: "父标签", notes: "父备注🙂" });
  expect(saved.chart).toMatchObject({ calculationFormat: "pc-v1", params: pcFixture.params, result: pcFixture.result });
  expect(uploads).toHaveLength(0);
});

it("PC semantic retry preserves the UUID and immutable attempted DTO while an explicit metadata edit gets a new UUID", async () => {
  transport.setSession(account("A"));
  server(async () => Response.json({ message: "可重试失败" }, { status: 503 }));
  const operations: SaveOperation[] = [];
  render(panel(pcFixture, operations));
  const save = screen.getByRole("button", { name: "保存到云端" });
  fireEvent.click(save);
  await screen.findByText(/可重试失败/);
  fireEvent.click(save);
  await waitFor(() => expect(uploads).toHaveLength(2));
  await waitFor(() => expect(save).toBeEnabled());
  expect(uploads[1].clientSaveId).toBe(uploads[0].clientSaveId);
  fireEvent.change(screen.getByLabelText("保存备注"), { target: { value: "explicit edit" } });
  fireEvent.click(save);
  await waitFor(() => expect(uploads).toHaveLength(3));
  await waitFor(() => expect(save).toBeEnabled());
  expect(uploads[2].clientSaveId).not.toBe(uploads[0].clientSaveId);
  expect(operations).toHaveLength(2);
  expect(operations[0].dto).toMatchObject({ notes: "", result: pcFixture.result });
});

it("delayed PC upload after account switch has no late success or new-account row and keeps local commit", async () => {
  transport.setSession(account("A"));
  let release!: (response: Response) => void;
  server(() => new Promise<Response>((resolve) => { release = resolve; }));
  const operations: SaveOperation[] = [];
  const view = render(panel(pcFixture, operations));
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await waitFor(() => expect(uploads).toHaveLength(1));
  await act(async () => {
    transport.setSession(account("B"));
    release(Response.json({ ...pcFixture, id: "old-save", revision: 0 }));
  });
  view.rerender(panel(pcFixture, operations));
  await waitFor(() => expect(screen.getByRole("button", { name: "保存到云端" })).toBeEnabled());
  expect(screen.queryByText(/云端已保存/)).toBeNull();
  expect(screen.getByText(/本地已保存/)).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect((await archiveRepository.getAllLocal())[0].chart?.result).toEqual(pcFixture.result);
});

it("keeps the entire PC result on the device if the cloud request exceeds 3 MiB", async () => {
  transport.setSession(account("A"));
  const large = cloneJson(pcFixture);
  (large.result.primary.response.Result as Record<string, unknown>).padding =
    "x".repeat(3 * 1024 * 1024 - new TextEncoder().encode(JSON.stringify(large.result)).length - 50000);
  const savedInput = { ...large, settings: { padding: "x".repeat(100000) } };
  server();
  render(panel(savedInput));
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/云端保存失败.*档案超过云端单条大小限制/);
  expect(screen.getByText(/本地已保存/)).toBeVisible();
  expect(uploads).toHaveLength(0);
  const [saved] = await archiveRepository.getAllLocal();
  expect(saved.chart?.result).toEqual(large.result);
  expect(saved.settings).toEqual(savedInput.settings);
}, 20000);

it("current normalized renderer never consumes a tagged PC bundle or displays it as raw chart JSON", () => {
  render(<ResultPanel chart={pcFixture as unknown as Chart} onSave={() => {}} />);
  expect(screen.getByRole("alert")).toHaveTextContent("该旧版桌面档案暂不支持在此还原盘面，原始记录已完整保留。");
  expect(screen.queryByRole("region", { name: "结构化结果" })).toBeNull();
  expect(screen.queryByText("horosa-pc-result")).toBeNull();
});

it("current normalized AI selector excludes tagged PC summaries", async () => {
  vi.stubEnv("VITE_CLOUD_ARCHIVES_ENABLED", "true");
  vi.stubEnv("VITE_CLOUD_LEGACY_JOBS_ENABLED", "true");
  transport.setSession(account("A"));
  const { result: _result, ...summary } = pcFixture;
  const normalized = { id: "normal", name: "可解读命盘", kind: "bazi", params: { date: "2000-01-01" }, coreVersion: "core" };
  const fetchSources = vi.fn(async (url: string) => {
    if (url.endsWith("/charts/summaries")) return Response.json([{ ...summary, id: "pc" }, normalized]);
    if (url.endsWith("/ai/analyses")) return Response.json([]);
    return Response.json({ configured: false });
  });
  vi.stubGlobal("fetch", fetchSources);
  render(<AIPanel session={account("A")} />);
  const sheet = await openAiTechniqueDetails(false, "source");
  await waitFor(() => expect(fetchSources.mock.calls.some(([url]) => String(url).endsWith("/charts/summaries"))).toBe(true));
  const selfSelect = within(sheet).getByLabelText("本人命盘");
  expect(await within(selfSelect).findByRole("option", { name: /可解读命盘/ })).toBeInTheDocument();
  expect(within(selfSelect).queryByRole("option", { name: new RegExp(pcFixture.name) })).toBeNull();
});

it("pcOperation anonymously posts only the versioned fixed path and keeps the complete result", async () => {
  transport.setSession(account("A"));
  let captured!: { url: string; init: RequestInit };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    captured = { url, init };
    return Response.json(pcFixture.result.primary);
  });
  expect(await transport.pcOperation(request)).toEqual(pcFixture.result.primary);
  expect(captured.url).toBe("/api/v1/pc/operations");
  expect(captured.init.method).toBe("POST");
  expect(new Headers(captured.init.headers).has("Authorization")).toBe(false);
  expect(JSON.parse(captured.init.body as string)).toEqual(request);
  for (const [path, method] of [["/pc/operations", "GET"], ["/pc/operations/", "POST"], ["/pc/operations?x=1", "POST"], ["/pc/raw", "POST"]]) {
    await expect(transport.publicApi(path, method)).rejects.toThrow(/暂不支持/);
  }
});

it("pcOperation rejects invalid inputs before dispatch and invalid or mismatched responses", async () => {
  let dispatches = 0;
  let response: unknown = pcFixture.result.primary;
  vi.stubGlobal("fetch", async () => { dispatches++; return Response.json(response); });
  await expect(transport.pcOperation({ ...request, operation: "other" } as unknown as PcOperationRequest)).rejects.toThrow();
  expect(dispatches).toBe(0);
  response = { ...pcFixture.result.primary, receivedAt: "invalid" };
  await expect(transport.pcOperation(request)).rejects.toThrow();
  response = { ...pcFixture.result.primary, input: { ...pcFixture.params, lon: "118e19" } };
  await expect(transport.pcOperation(request)).rejects.toThrow();
});

it("disposed PC request aborts fetch and rejects even when a transport supplies a late response", async () => {
  const owner = new AbortController();
  let release!: (response: Response) => void;
  let signal!: AbortSignal;
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    signal = init.signal!;
    return new Promise<Response>((resolve) => { release = resolve; });
  });
  const pending = transport.pcOperation(request, owner.signal).then(() => "late success", (error: Error) => error.message);
  owner.abort();
  expect(signal.aborted).toBe(true);
  expect(await pending).toMatch(/取消/);
  release(Response.json(pcFixture.result.primary));
  await Promise.resolve();
  expect(await pending).not.toBe("late success");
});

it("pre-aborted PC frame cannot dispatch a request", async () => {
  const owner = new AbortController();
  owner.abort();
  let dispatches = 0;
  vi.stubGlobal("fetch", async () => { dispatches++; return Response.json(pcFixture.result.primary); });
  await expect(transport.pcOperation(request, owner.signal)).rejects.toThrow(/取消/);
  expect(dispatches).toBe(0);
});

it("PC anonymous public transport retains its 45 second deadline during a stalled body", async () => {
  vi.useFakeTimers();
  let signal!: AbortSignal;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    signal = init.signal!;
    return { status: 200, ok: true, json: () => new Promise(() => {}) };
  });
  const pending = transport.pcOperation(request).then(
    () => "resolved-unexpectedly",
    (error: unknown) => error,
  );
  await vi.advanceTimersByTimeAsync(45000);
  const outcome: any = await pending;
  expect(outcome).not.toBe("resolved-unexpectedly");
  expect(String(outcome?.message ?? outcome)).toMatch(/超时/);
  expect(signal.aborted).toBe(true);
});
