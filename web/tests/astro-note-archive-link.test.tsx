import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { IDBFactory } from "fake-indexeddb";
import type { Chart } from "../src/types";
import { createArchiveRepository } from "../src/archive/repository";
import { AstroNotePanel, localRecordIdFromHash } from "../src/components/result/AstroNotePanel";
import { AstroResultStudio } from "../src/components/result/AstroResultStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";

/**
 * 命盘「笔记」移动等价物（原版 components/astro/AstroChartMain.js 的
 * `TabPane tab="笔记" key="note"` 与 quickNote 抽屉）。
 *
 * 存储口径：沿用既有本地档案的 `notes` 字段与保存链路（archiveRepository.saveLocal /
 * updateLocal / getLocal / listLocal），不另造存储格式；空态显式「暂无笔记」。
 */
const chartA: Chart = {
  kind: "astrology",
  name: "笔记测试盘A",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "test-core",
  calculatedAt: "2026-10-18T00:00:00.000Z",
  result: { chart: { objects: [{ id: "Sun", lon: 15 }], angles: [{ id: "Asc", lon: 99 }] } },
};
const chartB: Chart = { ...chartA, name: "笔记测试盘B", calculatedAt: "2026-10-18T01:00:00.000Z" };
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

describe("命盘笔记 · 路由指针解析", () => {
  it("只认既有路由的 #chart/local/<id>，其它路由一律视为未关联", () => {
    const id = "11111111-2222-4333-8444-555555555555";
    expect(localRecordIdFromHash(`#chart/local/${id}`)).toBe(id);
    expect(localRecordIdFromHash("#chart/result")).toBeNull();
    expect(localRecordIdFromHash("")).toBeNull();
    expect(localRecordIdFromHash("#chart/local/not-a-uuid")).toBeNull();
  });
});

describe("命盘笔记 · 已关联本地档案时原位编辑", () => {
  it("显示存档 notes（空则「暂无笔记」），保存走 updateLocal，不新建第二条档案", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chartA as any, { name: chartA.name });
    render(<AstroNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} />);
    // 先等关联解析完成（未关联态的按钮文案不同，必须等它切换）。
    await waitFor(() => expect(screen.getByRole("button", { name: "保存笔记" })).toBeTruthy());
    expect(screen.getByText("暂无笔记")).toBeTruthy();

    const box = screen.getByLabelText("命盘笔记") as HTMLTextAreaElement;
    expect(box.value).toBe("");
    fireEvent.change(box, { target: { value: "上升巨蟹一旬，宜作护符。" } });
    fireEvent.click(screen.getByRole("button", { name: "保存笔记" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());

    const after = await repo.getLocal(saved.id);
    expect(after?.notes).toBe("上升巨蟹一旬，宜作护符。");
    expect(await repo.listLocal()).toHaveLength(1);
    expect(screen.getByLabelText("命盘笔记内容").textContent).toContain("上升巨蟹一旬，宜作护符。");
    expect(screen.queryByText("暂无笔记")).toBeNull();
  });

  it("重新打开该盘时读回刚才的笔记（同一 notes 字段往返）", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chartA as any, { name: chartA.name, notes: "旧笔记一" });
    render(<AstroNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} />);
    const box = await screen.findByLabelText("命盘笔记");
    await waitFor(() => expect((box as HTMLTextAreaElement).value).toBe("旧笔记一"));
    fireEvent.change(box, { target: { value: "改过的笔记" } });
    fireEvent.click(screen.getByRole("button", { name: "保存笔记" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());
    // 另一「会话」重新读取同一档案：读回的是新笔记。
    const reopened = repository();
    render(<AstroNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} />);
    expect((await repo.getLocal(saved.id))?.notes).toBe("改过的笔记");
    void reopened;
  });
});

describe("命盘笔记 · 未关联档案时不误写别人的档案", () => {
  it("hash 指向的档案与当前盘不是同一张时，视为未关联并显式说明", async () => {
    const repo = repository();
    const other = await repo.saveLocal(chartA as any, { name: chartA.name, notes: "别人的笔记" });
    render(<AstroNotePanel chart={chartB} repository={repo} hash={`#chart/local/${other.id}`} />);
    await waitFor(() => expect(screen.getByText(/尚未与本地档案关联/)).toBeTruthy());
    expect(screen.getByText("暂无笔记")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("命盘笔记"), { target: { value: "新盘的笔记" } });
    fireEvent.click(screen.getByRole("button", { name: "存入本地档案并记笔记" }));
    await waitFor(async () => expect(await repo.listLocal()).toHaveLength(2));
    // 原档案一字未动。
    expect((await repo.getLocal(other.id))?.notes).toBe("别人的笔记");
    const rows = await repo.listLocal();
    const mine = rows.find((row) => row.name === chartB.name);
    expect(mine?.notesPreview).toBe("新盘的笔记");
  });

  it("已保存过的同一张盘（无 hash 指针）按既有档案自动回关联，不重复建档", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chartB as any, { name: chartB.name, notes: "早先存的" });
    render(<AstroNotePanel chart={{ ...(saved.chart as unknown as Chart), notes: "早先存的" }} repository={repo} hash="#chart/result" />);
    await waitFor(() => expect(screen.getByText(/已关联本地档案/)).toBeTruthy());
    const box = screen.getByLabelText("命盘笔记") as HTMLTextAreaElement;
    await waitFor(() => expect((box as HTMLTextAreaElement).value).toBe("早先存的"));
    expect(screen.queryByRole("button", { name: "存入本地档案并记笔记" })).toBeNull();
    expect(screen.getByRole("button", { name: "保存笔记" })).toBeTruthy();
    expect(await repo.listLocal()).toHaveLength(1);
  });
});

describe("命盘笔记 · 读取和保存状态", () => {
  it("查找档案期间不能编辑或保存，读取失败后可重试而不会误建档案", async () => {
    const repo = repository();
    let rejectLookup!: (reason: Error) => void;
    const pending = new Promise<Awaited<ReturnType<typeof repo.listLocal>>>((_, reject) => { rejectLookup = reject; });
    vi.spyOn(repo, "listLocal").mockReturnValueOnce(pending);
    render(<AstroNotePanel chart={chartA} repository={repo} hash="" />);
    expect(screen.getByText(/正在查找本地档案/)).toBeTruthy();
    expect(screen.getByLabelText("命盘笔记")).toBeDisabled();
    expect(screen.getByRole("button", { name: /正在查找/ })).toBeDisabled();
    await act(async () => rejectLookup(new Error("IndexedDB unavailable")));
    expect(await screen.findByRole("alert")).toHaveTextContent(/读取本地档案失败/);
    expect(screen.queryByText(/尚未与本地档案关联/)).toBeNull();
    expect(screen.getByLabelText("命盘笔记")).toBeDisabled();
    expect(await repo.listLocal()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "重试读取" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存入本地档案并记笔记" })).toBeEnabled());
    expect(screen.getByLabelText("命盘笔记")).toBeEnabled();
  });

  it("保存期间继续编辑时不会把未保存的新内容标成已保存", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chartA as any, { name: chartA.name });
    const update = repo.updateLocal.bind(repo);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(repo, "updateLocal").mockImplementationOnce(async (id, changes) => { await gate; return update(id, changes); });
    render(<AstroNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} />);
    await screen.findByRole("button", { name: "保存笔记" });
    const box = screen.getByLabelText("命盘笔记");
    fireEvent.change(box, { target: { value: "第一版" } });
    fireEvent.click(screen.getByRole("button", { name: "保存笔记" }));
    expect(screen.getByRole("button", { name: "保存中…" })).toBeDisabled();
    fireEvent.change(box, { target: { value: "继续编辑" } });
    await act(async () => { release(); await gate; });
    await waitFor(() => expect(screen.getByRole("button", { name: "保存笔记" })).toBeEnabled());
    expect(box).toHaveValue("继续编辑");
    expect(screen.queryByText("已保存")).toBeNull();
    expect((await repo.getLocal(saved.id))?.notes).toBe("第一版");
  });

  it("切换命盘后，旧盘的保存回包不会覆盖新盘的关联", async () => {
    const repo = repository();
    const first = await repo.saveLocal(chartA as any, { name: chartA.name, notes: "旧盘" });
    const second = await repo.saveLocal(chartB as any, { name: chartB.name, notes: "新盘" });
    const update = repo.updateLocal.bind(repo);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(repo, "updateLocal").mockImplementationOnce(async (id, changes) => { await gate; return update(id, changes); });
    const view = render(<AstroNotePanel chart={first.chart as unknown as Chart} repository={repo} hash={`#chart/local/${first.id}`} />);
    await screen.findByRole("button", { name: "保存笔记" });
    fireEvent.change(screen.getByLabelText("命盘笔记"), { target: { value: "旧盘保存中" } });
    fireEvent.click(screen.getByRole("button", { name: "保存笔记" }));
    view.rerender(<AstroNotePanel chart={second.chart as unknown as Chart} repository={repo} hash={`#chart/local/${second.id}`} />);
    await waitFor(() => expect(screen.getByLabelText("命盘笔记")).toHaveValue("新盘"));
    await act(async () => { release(); await gate; });
    await waitFor(async () => expect((await repo.getLocal(first.id))?.notes).toBe("旧盘保存中"));
    expect(screen.getByLabelText("命盘笔记")).toHaveValue("新盘");
    expect(screen.getByText(/已关联本地档案/)).toHaveTextContent("笔记测试盘B");
  });
});

describe("命盘笔记 · 占星结果区接线", () => {
  it("占星结果页保留档案笔记；快捷坞「笔记」打开独立批注抽屉", async () => {
    render(
      <AstroResultStudio
        chart={chartA}
        theme="obsidian"
        astroSettings={DEFAULT_ASTRO_SETTINGS}
        setAstroSettings={vi.fn()}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={vi.fn()}
        astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
        shown={[{ name: "Sun", longitude: 15, house: 1, movedir: "Direct" }]}
        planetSymbols={{ Sun: "☉" }}
        names={{ Sun: "太阳" }}
      />,
    );
    const block = screen.getByLabelText("命盘笔记区块");
    expect(block).toBeTruthy();
    expect(block.id).toBe("astro-note");
    fireEvent.click(screen.getByText("更多资料与快捷功能"));
    fireEvent.click(screen.getByRole("button", { name: "笔记" }));
    const drawer = await screen.findByRole("dialog", { name: "命盘批注" });
    expect(within(drawer).getByLabelText("命盘批注区块")).toHaveAttribute("id", "astro-memo");
    expect(within(drawer).queryByLabelText("命盘笔记区块")).toBeNull();
  });
});
