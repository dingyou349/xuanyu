import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import type { Chart } from "../src/types";
import { createArchiveRepository } from "../src/archive/repository";
import { ChartNotePanel } from "../src/components/workbench/ChartNotePanel";

/**
 * C2. 占星「笔记 / 批注」拆列（note / memo 两字段）。
 *
 * `AstroChartMain.js`：`TabPane key="note"` 读 memo、`key="memo"` 亦读 memo（同字段）；
 * 移动端档案模型另有八路技法备注 `memos`（ChartMemo memoAstro 等）→ 本实现把两者分开：
 *   · 笔记 = 档案 `notes` 字段（既有行为，逐字不变）；
 *   · 批注 = 档案 `memos[chart.kind]` 字段。
 * 两字段写入必须互不覆写（本测试即验收该契约）。
 */
const chart: Chart = {
  kind: "astrology",
  name: "批注测试盘",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "test-core",
  calculatedAt: "2026-10-18T00:00:00.000Z",
  result: { chart: { objects: [{ id: "Sun", lon: 15 }] } },
};

const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

describe("占星笔记 / 批注 · 两字段互不覆写", () => {
  it("批注写入 memos[astrology]，笔记写入 notes，两者并存", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart as any, { name: chart.name });
    const hash = `#chart/local/${saved.id}`;

    // ① 笔记（缺省 mode，既有行为）
    const noteView = render(<ChartNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={hash} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "保存笔记" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("命盘笔记"), { target: { value: "笔记：上升巨蟹一旬" } });
    fireEvent.click(screen.getByRole("button", { name: "保存笔记" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());
    noteView.unmount();

    // ② 批注（mode="memo"）
    const memoView = render(
      <ChartNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={hash} mode="memo" />,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "保存批注" })).toBeTruthy());
    expect(screen.getByLabelText("命盘批注")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("命盘批注"), { target: { value: "批注：合盘时留意月相" } });
    fireEvent.click(screen.getByRole("button", { name: "保存批注" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());
    memoView.unmount();

    const after = await repo.getLocal(saved.id);
    expect(after?.notes).toBe("笔记：上升巨蟹一旬");
    expect(after?.memos?.astrology).toBe("批注：合盘时留意月相");
    expect(await repo.listLocal()).toHaveLength(1);
  });

  it("批注块展示独立标题与占位文案，与笔记区块区分", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart as any, { name: chart.name });
    render(<ChartNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} mode="memo" />);
    const block = screen.getByLabelText("命盘批注区块");
    expect(block.id).toBe("chart-memo");
    expect(block.textContent).toContain("技法批注");
    expect(screen.getByPlaceholderText("记录本技法的推演要点与批注…")).toBeInTheDocument();
  });

  it("批注与笔记使用不同 aria 标签，缺省 mode 行为不变（命盘笔记*）", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart as any, { name: chart.name });
    const notes = render(<ChartNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} />);
    expect(screen.getByLabelText("命盘笔记区块")).toBeTruthy();
    expect(screen.queryByLabelText("命盘批注区块")).toBeNull();
    notes.unmount();
    render(<ChartNotePanel chart={saved.chart as unknown as Chart} repository={repo} hash={`#chart/local/${saved.id}`} mode="memo" />);
    expect(screen.getByLabelText("命盘批注区块")).toBeTruthy();
    expect(screen.queryByLabelText("命盘笔记区块")).toBeNull();
  });

  it("未关联档案时批注保存走「新建档案 + 写 memos」，不误写其它命盘", async () => {
    const repo = repository();
    await repo.saveLocal({ ...chart, name: "别的盘", calculatedAt: "2026-10-18T02:00:00.000Z" } as any, { name: "别的盘" });
    render(<ChartNotePanel chart={chart} repository={repo} hash="" mode="memo" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "存入本地档案并记批注" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("命盘批注"), { target: { value: "新盘批注" } });
    fireEvent.click(screen.getByRole("button", { name: "存入本地档案并记批注" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());
    const rows = await repo.listLocal();
    expect(rows).toHaveLength(2);
    const created = await repo.getLocal(rows[0].id);
    expect(created?.memos?.astrology).toBe("新盘批注");
    expect(created?.notes).toBe("");
  });

  it("新建档案成功但批注写入失败时，重试复用该档案", async () => {
    const repo = repository();
    vi.spyOn(repo, "updateLocal").mockRejectedValueOnce(new Error("暂时不可用"));
    render(<ChartNotePanel chart={chart} repository={repo} hash="" mode="memo" />);
    const create = await screen.findByRole("button", { name: "存入本地档案并记批注" });
    await waitFor(() => expect(create).toBeEnabled());
    fireEvent.change(screen.getByLabelText("命盘批注"), { target: { value: "稍后重试" } });
    fireEvent.click(create);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(await repo.listLocal()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "保存批注" }));
    await screen.findByText("已保存");
    const rows = await repo.listLocal();
    expect(rows).toHaveLength(1);
    expect((await repo.getLocal(rows[0].id))?.memos?.astrology).toBe("稍后重试");
  });
});
