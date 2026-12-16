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
import { applicationApiBase, getSessionGeneration, logout, setSession } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { exportBackup } from "../src/archive/backup";
import { SavePanel, type SaveOperation } from "../src/archive/SavePanel";
import type { Chart, Session } from "../src/types";
import type { PcChart } from "../src/pc/contract";
import type { ArchiveRecord } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";
import { a, b, calculate, chart, delayRouteRead, server, uploads } from "./helpers/archiveUiHarness";
import { cloudSaveReceipt, isCloudSummaries } from "./helpers/cloudArchiveResponses";
import { saveCaseTurn } from "../src/ai/caseConversation";

it("案例问策按本机档案身份打开同名记录各自的对话和原技法", async () => {
  server();
  const first = await archiveRepository.saveLocal(chart, { name: "同名合成案例", notes: "第一份" });
  const second = await archiveRepository.saveLocal(chart, { name: "同名合成案例", notes: "第二份" });
  const rows = [{ record: first, id: "one", text: "第一份研判" }, { record: second, id: "two", text: "第二份研判" }];
  localStorage.setItem("xuanyu.ai.sessions.v2", JSON.stringify(rows.map(({ id, text }) => ({
    id, title: text, createdAt: 1, updatedAt: 2,
    messages: [{ id: `q-${id}`, role: "user", content: "这个案例怎么分析？", createdAt: 1 },
      { id: `a-${id}`, role: "assistant", content: "合成回答 " + text, createdAt: 2 }],
  }))));
  for (const { record, id } of rows) saveCaseTurn(`${applicationApiBase}|anonymous`, `a-${id}`, {
    sources: [{ origin: "local", id: record.id, kind: record.recordType, name: record.name }],
    techniques: ["bazi"], materialIds: ["missing-fixture"],
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  const row = (await screen.findByText("第一份")).closest("article")!;
  fireEvent.click(within(row).getByRole("button", { name: "案例问策" }));
  await waitFor(() => expect(window.location.hash).toBe("#ai"));
  expect(await screen.findByLabelText("灵枢智能体中枢")).toBeVisible();
  expect(await screen.findByRole("button", { name: "历史卷宗" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "历史卷宗" }));
  const drawer = within(await screen.findByRole("dialog"));
  expect(drawer.getByText("第一份研判")).toBeVisible();
  fireEvent.click(drawer.getByText("第一份研判"));
  expect(await screen.findByText("这个案例怎么分析？")).toBeVisible();
});

async function expectPreservedPcArchive() {
  expect(await screen.findByRole("status", { name: "占星本命" })).toHaveTextContent("旧格式本命档案暂不可查看");
  expect(screen.getByRole("status", { name: "占星本命" }).querySelector("iframe, svg")).toBeNull();
  expect(screen.queryByRole("region", { name: "结构化结果" })).toBeNull();
}

it("local archive edits, searches, confirms deletion and preserves original settings", async () => {
  server();
  await archiveRepository.saveLocal(chart, {
    name: "设备记录",
    notes: "原备注",
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  await screen.findByText("设备记录");
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  fireEvent.change(await screen.findByLabelText("档案名称"), {
    target: { value: "新名称" },
  });
  fireEvent.change(screen.getByLabelText("档案备注"), {
    target: { value: "新备注" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await screen.findByText("新名称");
  expect((await archiveRepository.getAllLocal())[0].settings).toEqual(
    chart.settings,
  );
  fireEvent.change(screen.getByLabelText("搜索档案"), {
    target: { value: "不存在" },
  });
  await waitFor(() => expect(screen.queryByText("新名称")).toBeNull());
  fireEvent.change(screen.getByLabelText("搜索档案"), {
    target: { value: "新备注" },
  });
  await screen.findByText("新名称");
  fireEvent.click(within(screen.getByRole("navigation", { name: "主导航" })).getByRole("button", { name: "问策" }));
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  expect(await screen.findByLabelText("搜索档案")).toHaveValue("新备注");
  await screen.findByText("新名称");
  fireEvent.click(screen.getByRole("button", { name: "删除" }));
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
  await waitFor(async () =>
    expect(await archiveRepository.listLocal()).toHaveLength(0),
  );
});
it.each(["normalized", "PC"])("%s cloud revision conflict shows latest and draft then explicitly saves a new copy", async (format) => {
  setSession(a);
  const cloud = {
    ...(format === "PC" ? completePc : chart),
    id: "c1",
    revision: 1,
    name: "远端原名",
    notes: "旧备注",
  };
  let patch: any;
  let patched = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (isCloudSummaries(url)) return Response.json([cloud]);
    if (url.endsWith("/charts/c1") && init?.method === "PATCH") {
      patch = JSON.parse(init.body as string);
      patched = true;
      return Response.json(
        { code: "CHART_CONFLICT", message: "记录已更新" },
        { status: 409 },
      );
    }
    if (url.endsWith("/charts/c1"))
      return Response.json(
        patched
          ? { ...cloud, revision: 2, name: "最新远端", notes: "最新备注" }
          : cloud,
      );
    if (url.endsWith("/charts") && init?.method === "POST") {
      uploads.push(JSON.parse(init.body as string));
      return cloudSaveReceipt(uploads.at(-1), "new");
    }
    return Response.json({ coreConfigured: true });
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  await screen.findByText("远端原名");
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  fireEvent.change(await screen.findByLabelText("档案名称"), {
    target: { value: "我的草稿" },
  });
  fireEvent.change(screen.getByLabelText("档案备注"), {
    target: { value: "我的备注" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await screen.findByText("最新备注");
  expect(screen.getByText("我的草稿")).toBeVisible();
  expect(patch).toEqual({
    name: "我的草稿",
    notes: "我的备注",
    expectedRevision: 1,
  });
  fireEvent.click(screen.getByRole("button", { name: "草稿另存新副本" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  expect(screen.getByLabelText("保存名称")).toHaveValue("我的草稿");
  expect(uploads).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(uploads[0]).not.toHaveProperty("id");
  expect(uploads[0].notes).toBe("我的备注");
  expect(uploads[0].result).toEqual(cloud.result);
  expect(uploads[0].params).toEqual(cloud.params);
  if (format === "PC") expect(uploads[0].calculationFormat).toBe("pc-v1");
});

it("cloud search filters fetched summaries without a second GET and local search still queries the repository", async () => {
  setSession(a);
  await archiveRepository.saveLocal(chart, { notes: "本地检索词" });
  let summaryGets = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (isCloudSummaries(url)) { summaryGets++; return Response.json([{ ...chart, id: "c1" }]); }
    return Response.json({ coreConfigured: true });
  });
  const searches = vi.spyOn(archiveRepository, "listLocal");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(screen.getByRole("tab", { name: "云端" }));
  await screen.findByText(chart.name);
  expect(summaryGets).toBe(1);
  fireEvent.change(screen.getByLabelText("搜索档案"), { target: { value: "没有匹配" } });
  await screen.findByText("暂无匹配的云端档案。");
  expect(summaryGets).toBe(1);
  fireEvent.click(screen.getByRole("tab", { name: "本地" }));
  fireEvent.change(screen.getByLabelText("搜索档案"), { target: { value: "本地检索词" } });
  await screen.findByText(chart.name);
  expect(searches).toHaveBeenCalledWith("本地检索词");
  expect(summaryGets).toBe(1);
});

it("tagged PC local archive stays copyable while opening explains its unavailable viewer", async () => {
  server();
  const saved = await archiveRepository.saveLocal(completePc as unknown as PcChart);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await expectPreservedPcArchive();
  expect((await archiveRepository.getLocal(saved.id))?.chart).toEqual(completePc);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "复制到云端" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  expect((await archiveRepository.getAllLocal()).map((row) => row.chart?.result)).toEqual([completePc.result, completePc.result]);
});

it("offline PC local route preserves the archive and explains its unavailable viewer", async () => {
  const saved = await archiveRepository.saveLocal(completePc as unknown as PcChart);
  window.history.replaceState(null, "", `#chart/local/${saved.id}`);
  vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
  render(<App />);
  // 旧查看器退役后仍保留完整档案，网络不可用时也明确显示当前状态。
  await expectPreservedPcArchive();
  expect((await archiveRepository.getLocal(saved.id))?.chart?.result).toEqual(completePc.result);
});

it("empty edited PC parent label remains exact in explicit copy and preserves its complete source", async () => {
  server();
  const saved = await archiveRepository.saveLocal(completePc as unknown as PcChart);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "编辑" }));
  fireEvent.change(await screen.findByLabelText("档案名称"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await screen.findByText("档案修改已保存");
  fireEvent.click(screen.getByRole("button", { name: "查看命盘" }));
  await expectPreservedPcArchive();
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "复制到云端" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  expect(screen.getByLabelText("保存名称")).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  const [copy] = (await archiveRepository.getAllLocal()).filter((row) => row.id !== saved.id);
  expect(copy.name).toBe("");
  expect(copy.chart?.name).toBe("");
  expect(copy.chart?.params).toEqual(completePc.params);
  expect(copy.chart?.result).toEqual(completePc.result);
});

it("parent PC pending save detaches the source before login and requires another explicit upload click", async () => {
  const saved = await archiveRepository.saveLocal(completePc as unknown as PcChart);
  const getLocal = archiveRepository.getLocal;
  let source: ArchiveRecord | undefined;
  vi.spyOn(archiveRepository, "getLocal").mockImplementation(async (id) => {
    const record = await getLocal(id);
    if (id === saved.id) source = record;
    return record;
  });
  server();
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("button", { name: "复制到云端" }));
  await screen.findByRole("dialog", { name: "保存档案" });
  const sourceChart = source!.chart as PcChart;
  sourceChart.params.pos = "outside source edit";
  sourceChart.result.restore.baselineDate.jdn = 999;
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const login = await screen.findByRole("dialog", { name: "欢迎回来" });
  fireEvent.change(within(login).getByLabelText("邮箱"), { target: { value: "A@test.cn" } });
  fireEvent.change(within(login).getByLabelText("密码"), { target: { value: "password123" } });
  fireEvent.click(within(login).getByRole("button", { name: "登录" }));
  await screen.findByText("登录成功");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "欢迎回来" })).toBeNull());
  expect(uploads).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toMatchObject({ calculationFormat: "pc-v1", params: completePc.params, result: completePc.result });
  expect((await archiveRepository.getLocal(saved.id))?.chart).toEqual(completePc);
});
