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
import { exportBackup } from "../src/archive/backup";
import { SavePanel, type SaveOperation } from "../src/archive/SavePanel";
import type { Chart, Session } from "../src/types";
import type { PcChart } from "../src/pc/contract";
import type { ArchiveRecord } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";
import { a, b, calculate, chart, delayRouteRead, resultAnchor, resultAnchorEl, server, uploads, waitForResultAnchor } from "./helpers/archiveUiHarness";
import { isCloudSummaries } from "./helpers/cloudArchiveResponses";

it("explicit backup download contains all committed metadata and calculation fields", async () => {
  server();
  const saved = await archiveRepository.saveLocal(chart, {
    recordType: "case",
    notes: "导出备注",
  });
  let downloaded!: Blob;
  const OriginalURL = URL;
  vi.stubGlobal(
    "URL",
    class extends OriginalURL {
      static createObjectURL(blob: Blob) {
        downloaded = blob;
        return "blob:download-test";
      }
      static revokeObjectURL() {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "导出备份" }));
  await screen.findByText(/下载已发起/);
  const text = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(downloaded);
  });
  expect(JSON.parse(text)).toMatchObject({
    format: "xuanyu-archive",
    version: 2,
    records: [saved],
  });
  expect(uploads).toHaveLength(0);
});
it("late anonymous result survives account changes but input rerun invalidates it", async () => {
  let finish!: (r: Response) => void;
  let calculations = 0;
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/calculate")
      ? (calculations++,
        new Promise<Response>((r) => {
          finish = r;
        }))
      : Response.json({ coreConfigured: true }),
  );
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  act(() => setSession(a));
  await act(async () => finish(Response.json(chart)));
  await waitForResultAnchor();
  expect(await archiveRepository.listLocal()).toHaveLength(0);
  act(() => {
    window.history.pushState({ xuanyu: { page: "chart", step: "input" } }, "", "#chart/input");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  fireEvent.change(screen.getByLabelText("出生日期"), {
    target: { value: "2000-02-02" },
  });
  await act(async () =>
    finish(Response.json({ ...chart, name: "无效迟到结果" })),
  );
  expect(screen.queryByText("无效迟到结果")).toBeNull();
  expect(calculations).toBe(2);
});
it("anonymous simultaneous save commits locally before auth and never uploads on login", async () => {
  server();
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  const auth = await screen.findByRole("dialog", { name: "欢迎回来" });
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  expect(screen.getByText(/本地已保存/)).toBeVisible();
  fireEvent.change(within(auth).getByLabelText("邮箱"), {
    target: { value: a.user.email },
  });
  fireEvent.change(within(auth).getByLabelText("密码"), {
    target: { value: "password123" },
  });
  fireEvent.click(within(auth).getByRole("button", { name: "登录" }));
  await screen.findByText("登录成功");
  expect(uploads).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/云端已保存/);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
});
it("cloud-owned retry snapshots are discarded after their identity ends", async () => {
  setSession(a);
  const cloud = { ...chart, id: "source", revision: 0 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (isCloudSummaries(url)) return Response.json([cloud]);
    if (url.endsWith("/charts/source")) return Response.json(cloud);
    if (url.endsWith("/charts") && init?.method === "POST") {
      uploads.push(JSON.parse(init.body as string));
      return Response.json({ message: "可重试失败" }, { status: 503 });
    }
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await waitFor(() => expect(document.querySelector(".deck-provenance-tag")).toHaveTextContent(/云端同步/));
  await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/可重试失败/);
  const prior = uploads[0].clientSaveId;
  fireEvent.click(screen.getByRole("button", { name: "关闭保存" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  act(() => {
    setSession(b);
    setSession(a);
  });
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await waitFor(() => expect(document.querySelector(".deck-provenance-tag")).toHaveTextContent(/云端同步/));
  await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await waitFor(() => expect(uploads).toHaveLength(2));
  expect(uploads[1].clientSaveId).not.toBe(prior);
});
it("closing and reopening a still-pending save cannot dispatch another upload", async () => {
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
  await waitFor(() => expect(uploads).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "关闭保存" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(uploads).toHaveLength(1);
  await act(async () => finish(Response.json({ ...chart, id: "saved" })));
});
it("complete local results remain savable even when their JSON is not cloud-uploadable", async () => {
  server();
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json(
      url.endsWith("/calculate")
        ? { ...chart, result: [{ preserve: 17 }] }
        : { coreConfigured: true },
    ),
  );
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  expect((await archiveRepository.getAllLocal())[0].chart?.result).toEqual([
    { preserve: 17 },
  ]);
  expect(uploads).toHaveLength(0);
});
it("keeping latest conflict version dismisses the draft without sending an overwrite or copy", async () => {
  setSession(a);
  let patches = 0;
  const cloud = { ...chart, id: "c1", name: "之前内容", revision: 0 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (isCloudSummaries(url))
      return Response.json([
        patches ? { ...cloud, name: "最新内容", revision: 1 } : cloud,
      ]);
    if (url.endsWith("/charts/c1") && init?.method === "PATCH") {
      patches++;
      return Response.json(
        { code: "CHART_CONFLICT", message: "冲突" },
        { status: 409 },
      );
    }
    if (url.endsWith("/charts/c1"))
      return Response.json(
        patches
          ? { ...cloud, name: "最新内容", notes: "远端备注", revision: 1 }
          : cloud,
      );
    if (url.endsWith("/charts") && init?.method === "POST") {
      uploads.push(JSON.parse(init.body as string));
    }
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "编辑" }));
  fireEvent.change(await screen.findByLabelText("档案名称"), {
    target: { value: "未提交草稿" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await screen.findByText("远端备注");
  fireEvent.click(screen.getByRole("button", { name: "保留最新版本" }));
  await screen.findByText("最新内容");
  expect(screen.queryByLabelText("档案名称")).toBeNull();
  expect(patches).toBe(1);
  expect(uploads).toHaveLength(0);
});
it("cloud PATCH completed after identity switch cannot display old conflict or success", async () => {
  setSession(a);
  let finish!: (r: Response) => void;
  const cloud = { ...chart, id: "c1", revision: 0 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (isCloudSummaries(url))
      return Response.json(
        new Headers(init?.headers).get("Authorization") === "Bearer token-A"
          ? [cloud]
          : [],
      );
    if (url.endsWith("/charts/c1") && init?.method === "PATCH")
      return new Promise<Response>((r) => {
        finish = r;
      });
    if (url.endsWith("/charts/c1")) return Response.json(cloud);
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "编辑" }));
  await screen.findByLabelText("档案名称");
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await act(async () => {
    setSession(b);
    finish(
      Response.json(
        { code: "CHART_CONFLICT", message: "旧冲突" },
        { status: 409 },
      ),
    );
  });
  expect(screen.queryByLabelText("档案名称")).toBeNull();
  expect(screen.queryByText(/档案修改已保存|旧冲突|当前草稿/)).toBeNull();
});
it("browser history stores small routes and restores input and unknown-kind local results offline", async () => {
  const saved = await archiveRepository.saveLocal({
    ...chart,
    params: { ...chart.params, date: "1986-07-08", time: "09:10:11" },
    kind: "tarot",
    name: "离线模块档案",
  });
  vi.stubGlobal("fetch", async () => {
    throw Error("offline");
  });
  window.history.replaceState(null, "", `/#chart/local/${saved.id}`);
  const initialRestore = delayRouteRead();
  render(<App />);
  await initialRestore.completed;
  // 默认表单也有 1990-01-01，不能把它当成异步档案回填完成的信号。
  expect(screen.getByLabelText("出生日期")).not.toHaveValue("1986-07-08");
  await act(async () => initialRestore.release());
  await waitFor(
    () => {
      expect(screen.getByLabelText("起课日期")).toHaveValue("1986-07-08");
      expect(screen.getByLabelText("起课时间")).toHaveValue("09:10:11");
    },
    { timeout: 15000 },
  );
  expect(JSON.stringify(history.state)).not.toMatch(
    /planets|latitude|result.*preserve/,
  );
  // 在输入路由编辑草稿，而不是修改结果页后方仍挂载的隐藏表单。
  act(() => {
    window.history.pushState({ xuanyu: { page: "chart", step: "input" } }, "", "#chart/input");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  fireEvent.change(screen.getByLabelText("起课日期"), {
    target: { value: "2002-03-04" },
  });
  const prior = history.length;
  fireEvent.change(screen.getByLabelText("起课时间"), {
    target: { value: "15:40" },
  });
  expect(history.length).toBe(prior);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  act(() => history.back());
  await waitFor(
    () => {
      expect(location.hash).toBe("#chart/input");
      expect(screen.getByLabelText("起课日期")).toHaveValue("2002-03-04");
      expect(screen.getByLabelText("起课时间")).toHaveValue("15:40");
    },
    { timeout: 15000 },
  );
});
it.each([
  {
    authenticated: false,
    result: [{ preserve: 17, choices: [4, 1] }],
    format: "array",
  },
  {
    authenticated: true,
    result: [{ preserve: 17, choices: [4, 1] }],
    format: "array",
  },
  { authenticated: false, result: {}, format: "empty-object" },
  { authenticated: true, result: {}, format: "empty-object" },
])(
  "Both commits $format local JSON independently when authenticated=$authenticated",
  async ({ authenticated, result }) => {
    if (authenticated) setSession(a);
    server();
    const uploadFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.endsWith("/calculate")
        ? Promise.resolve(Response.json({ ...chart, result }))
        : uploadFetch(url, init),
    );
    render(<App />);
    await calculate();
    fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
    await screen.findByText(/本地已保存/);
    const local = await archiveRepository.getAllLocal();
    expect(local).toHaveLength(1);
    expect(local[0].chart?.result).toEqual(result);
    expect(local[0].settings).toEqual(chart.settings);
    expect(await screen.findByText(/云端保存失败/)).toHaveTextContent(
      /数据格式暂不支持同步/,
    );
    expect(uploads).toHaveLength(0);
    expect(screen.queryByRole("dialog", { name: "欢迎回来" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "同时保存" })).toBeEnabled(),
    );
    expect(await archiveRepository.listLocal()).toHaveLength(1);
    expect(uploads).toHaveLength(0);
  },
);
it("delayed local route restoration cannot replace a newly calculated anonymous result", async () => {
  const saved = await archiveRepository.saveLocal({
    ...chart,
    name: "旧路由本地记录",
    coreVersion: "old-local",
  });
  const delayed = delayRouteRead();
  window.history.replaceState(null, "", `/#chart/local/${saved.id}`);
  server();
  render(<App />);
  await delayed.completed;
  act(() => {
    window.history.pushState({ xuanyu: { page: "chart", step: "input" } }, "", "#chart/input");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitForResultAnchor();
  const newerRoute = history.state.xuanyu;
  expect(newerRoute.localId).toBeUndefined();
  expect(newerRoute.viewId).toEqual(expect.any(String));
  await act(async () => {
    delayed.release();
  });
  expect(resultAnchorEl()).toBeVisible();
  expect(screen.queryByText("旧路由本地记录")).toBeNull();
  expect(screen.getByText(/匿名排盘/)).toBeVisible();
  expect(history.state.xuanyu).toEqual(newerRoute);
});
it("delayed local route restoration cannot change the result behind a newer page navigation", async () => {
  const saved = await archiveRepository.saveLocal({
    ...chart,
    name: "旧路由本地记录",
  });
  const delayed = delayRouteRead();
  window.history.replaceState(null, "", `/#chart/local/${saved.id}`);
  server();
  render(<App />);
  await delayed.completed;
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  await screen.findByRole("heading", { name: "命盘档案" });
  const archiveRoute = history.state.xuanyu;
  await act(async () => {
    delayed.release();
  });
  expect(history.state.xuanyu).toEqual(archiveRoute);
  expect(document.querySelector(".deck-provenance-tag")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "排盘" }));
  expect(document.querySelector(".deck-provenance-tag")).toBeNull();
  for (const el of screen.queryAllByText("旧路由本地记录")) {
    expect(el.closest('[data-retained-active="false"]')).not.toBeNull();
  }
  expect(window.location.hash).toBe("#techniques");
});
it.each(["cloud", "both"] as const)(
  "nested source settings changes create a new %s UUID while preserving the old attempted snapshot",
  async (target) => {
    setSession(a);
    server(async () => Response.json({ message: "可重试失败" }, { status: 503 }));
    const settings = { custom: { colors: ["green", "gray"] } };
    const source = { ...chart, settings };
    const operations: SaveOperation[] = [];
    render(
      <SavePanel
        chart={source}
        generation={getSessionGeneration()}
        operations={operations}
        provenance={{ origin: "anonymous" }}
        onLogin={() => {}}
        onClose={() => {}}
      />,
    );
    const save = screen.getByRole("button", {
      name: target === "cloud" ? "保存到云端" : "同时保存",
    });
    fireEvent.click(save);
    await screen.findByText(/可重试失败/);
    const firstAttempt = operations[0];
    settings.custom.colors[0] = "red";
    fireEvent.click(save);
    await waitFor(() => expect(uploads).toHaveLength(2));
    await waitFor(() => expect(save).toBeEnabled());
    expect(uploads[1].clientSaveId).not.toBe(uploads[0].clientSaveId);
    expect(firstAttempt.dto.settings).toEqual({
      custom: { colors: ["green", "gray"] },
    });
    expect(uploads[0].settings).toEqual({
      custom: { colors: ["green", "gray"] },
    });
    expect(uploads[1].settings).toEqual({
      custom: { colors: ["red", "gray"] },
    });
    expect(operations).toHaveLength(2);
    const local = await archiveRepository.getAllLocal();
    expect(local).toHaveLength(target === "both" ? 2 : 0);
    if (target === "both") {
      expect(local.map((record) => record.settings)).toEqual(
        expect.arrayContaining([
          { custom: { colors: ["green", "gray"] } },
          { custom: { colors: ["red", "gray"] } },
        ]),
      );
    }
  },
);
it.each(["logout", "account switch"] as const)(
  "a current delayed local route restores after old cloud-view cleanup on %s",
  async (transition) => {
    const saved = await archiveRepository.saveLocal({
      ...chart,
      name: "当前路由本地记录",
      coreVersion: "current-local",
    });
    setSession(a);
    const cloud = {
      ...chart,
      id: "old-cloud",
      name: "旧账号云端结果",
      coreVersion: "old-cloud-version",
      revision: 0,
    };
    vi.stubGlobal("fetch", async (url: string) => {
      if (isCloudSummaries(url)) return Response.json([cloud]);
      if (url.endsWith("/charts/old-cloud")) return Response.json(cloud);
      return Response.json({ coreConfigured: true });
    });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "命盘" }));
    fireEvent.click(screen.getByRole("tab", { name: "云端" }));
    fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
    // 锚点用命盘名而不是 coreVersion：结果页不再显示核心版本号（顶舱 badge 已随布局统一化移除）。
    await screen.findByText(cloud.name);
    const delayed = delayRouteRead();
    act(() => {
      history.pushState(
        { xuanyu: { page: "chart", step: "result", localId: saved.id } },
        "",
        `#chart/local/${saved.id}`,
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await delayed.completed;
    const localRoute = history.state.xuanyu;
    await act(async () => {
      if (transition === "logout") await logout();
      else setSession(b);
    });
    expect(screen.queryByText(cloud.name)).toBeNull();
    expect(screen.queryByText(/云端同步/)).toBeNull();
    await act(async () => {
      delayed.release();
    });
    expect((await screen.findAllByText("当前路由本地记录"))[0]).toBeVisible();
    await waitFor(() => expect(document.querySelector(".deck-provenance-tag")).toHaveTextContent(/本地档案/));
    expect(location.hash).toBe(`#chart/local/${saved.id}`);
    expect(history.state.xuanyu).toEqual(localRoute);
  },
);
