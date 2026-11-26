import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import { archiveRepository } from "../src/archive/repository";
import { getSessionGeneration } from "../src/api";
import type { Chart } from "../src/types";

const chart: Chart = {
  kind: "bazi",
  name: "面板测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-panel",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17 },
};

function renderPanel() {
  const onOpen = vi.fn();
  const onSave = vi.fn();
  const view = render(
    <ArchivePanel
      session={null}
      generation={getSessionGeneration()}
      onLogin={() => {}}
      onOpen={onOpen}
      onSave={onSave}
    />,
  );
  return { view, onOpen, onSave };
}
function card(name: string) {
  const heading = screen.getByRole("heading", { name, level: 2 });
  const article = heading.closest("article");
  if (!article) throw new Error(`card not found: ${name}`);
  return within(article);
}
function cardOrder() {
  return Array.from(document.querySelectorAll(".archive-item h2")).map((node) => node.textContent);
}

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("档案面板：回收站 / 标签 / 置顶 / 技法备注 / 恢复上次", () => {
  it("keeps filters and results accessible while mobile archive tools are collapsed", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      media, matches: media === "(max-width: 767px)", addEventListener() {}, removeEventListener() {},
    }));
    await archiveRepository.saveLocal(chart, { name: "手机档案" });
    renderPanel();
    expect(await screen.findByRole("heading", { name: "手机档案" })).toBeVisible();
    expect(screen.getByLabelText("搜索档案")).toBeVisible();
    expect(screen.getByLabelText("分组筛选")).toBeVisible();
    expect(screen.queryByRole("button", { name: "回收站" })).not.toBeInTheDocument();
    const tools = screen.getByRole("button", { name: "档案工具" });
    expect(tools).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(tools);
    fireEvent.click(screen.getByRole("button", { name: "回收站" }));
    fireEvent.click(screen.getByRole("button", { name: "返回档案" }));
    expect(await screen.findByRole("heading", { name: "手机档案" })).toBeVisible();
    const returnedTools = screen.getByRole("button", { name: "档案工具" });
    expect(returnedTools).toHaveAttribute("aria-expanded", "false");
    expect(returnedTools).toHaveFocus();
  });

  it("deletes into the recycle bin, restores from the trash view, and purges permanently", async () => {
    const kept = await archiveRepository.saveLocal(chart, { name: "保留盘" });
    const removed = await archiveRepository.saveLocal({ ...chart, name: "回收盘" });
    renderPanel();
    await screen.findByText("回收盘");
    fireEvent.click(card("回收盘").getByRole("button", { name: "删除" }));
    await card("回收盘").findByText(/回收站/);
    fireEvent.click(card("回收盘").getByRole("button", { name: "确认删除" }));
    await waitFor(async () => expect(await archiveRepository.listLocal()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText("回收盘")).toBeNull());
    expect((await archiveRepository.listLocal())[0].id).toBe(kept.id);
    fireEvent.click(screen.getByRole("button", { name: "回收站" }));
    await screen.findByText("回收盘");
    expect(await archiveRepository.listLocal({ trash: true })).toHaveLength(1);
    fireEvent.click(card("回收盘").getByRole("button", { name: "恢复" }));
    await waitFor(async () => expect(await archiveRepository.listLocal()).toHaveLength(2));
    await screen.findByText("返回档案");
    fireEvent.click(screen.getByRole("button", { name: "返回档案" }));
    await screen.findByText("回收盘");
    fireEvent.click(card("回收盘").getByRole("button", { name: "删除" }));
    await card("回收盘").findByText(/回收站/);
    fireEvent.click(card("回收盘").getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(screen.queryByText("回收盘")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "回收站" }));
    await screen.findByText("回收盘");
    fireEvent.click(card("回收盘").getByRole("button", { name: "彻底删除" }));
    await card("回收盘").findByText(/不可恢复/);
    fireEvent.click(card("回收盘").getByRole("button", { name: "确认彻底删除" }));
    await waitFor(async () => expect(await archiveRepository.listLocal({ trash: true })).toHaveLength(0));
    expect((await archiveRepository.getAllLocal()).map((row) => row.id)).toEqual([kept.id]);
  });

  it("empties the whole recycle bin after an explicit confirmation", async () => {
    const first = await archiveRepository.saveLocal(chart, { name: "一" });
    const second = await archiveRepository.saveLocal({ ...chart, name: "二" });
    const keep = await archiveRepository.saveLocal({ ...chart, name: "保留" });
    await archiveRepository.deleteLocal(first.id);
    await archiveRepository.deleteLocal(second.id);
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "回收站" }));
    await screen.findByText("一");
    expect(await archiveRepository.listLocal({ trash: true })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "清空回收站" }));
    await screen.findByText(/清空.*不可恢复|不可恢复/);
    fireEvent.click(screen.getByRole("button", { name: "确认清空" }));
    await waitFor(async () => expect(await archiveRepository.listLocal({ trash: true })).toHaveLength(0));
    expect((await archiveRepository.getAllLocal()).map((row) => row.id)).toEqual([keep.id]);
  });

  it("filters the local archive by tag and by group through the panel inputs", async () => {
    const tagged = await archiveRepository.saveLocal(chart, { name: "标签盘" });
    await archiveRepository.updateLocal(tagged.id, { tags: ["重要"] });
    const grouped = await archiveRepository.saveLocal({ ...chart, name: "分组盘" });
    await archiveRepository.updateLocal(grouped.id, { group: "乙组" });
    renderPanel();
    await screen.findByText("标签盘");
    await screen.findByText("分组盘");
    fireEvent.change(screen.getByLabelText("标签筛选"), { target: { value: "重要" } });
    await waitFor(() => expect(screen.queryByText("分组盘")).toBeNull());
    expect(screen.getByText("标签盘")).toBeVisible();
    fireEvent.change(screen.getByLabelText("标签筛选"), { target: { value: "" } });
    await screen.findByText("分组盘");
    fireEvent.change(screen.getByLabelText("分组筛选"), { target: { value: "乙组" } });
    await waitFor(() => expect(screen.queryByText("标签盘")).toBeNull());
    expect(screen.getByText("分组盘")).toBeVisible();
    fireEvent.change(screen.getByLabelText("分组筛选"), { target: { value: "不存在" } });
    await screen.findByText("暂无匹配的本地档案。");
    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
    await screen.findByText("标签盘");
    expect(screen.getByLabelText("分组筛选")).toHaveValue("");
    expect(screen.getByLabelText("当前档案位置")).toHaveTextContent("本地档案");
  });

  it("shows pinned archives first and can pin and tag from the edit form", async () => {
    const pinned = await archiveRepository.saveLocal(chart, { name: "置顶候选" });
    const plain = await archiveRepository.saveLocal({ ...chart, name: "普通盘" });
    await archiveRepository.updateLocal(pinned.id, { pinned: true });
    renderPanel();
    await screen.findByText("普通盘");
    await waitFor(() => expect(cardOrder()).toHaveLength(2));
    expect(cardOrder()[0]).toBe("置顶候选");
    expect(card("置顶候选").getByText("置顶")).toBeVisible();
    const editButton = card("普通盘").getByRole("button", { name: "编辑" });
    fireEvent.click(editButton);
    fireEvent.change(await screen.findByLabelText("档案标签"), { target: { value: "重要，事业" } });
    expect(screen.getByRole("region", { name: "编辑档案" })).toHaveFocus();
    fireEvent.change(screen.getByLabelText("档案分组"), { target: { value: "甲组" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "置顶档案" }));
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await screen.findByText("档案修改已保存");
    await waitFor(() => expect(editButton).toHaveFocus());
    await waitFor(async () => {
      const record = await archiveRepository.getLocal(plain.id);
      expect(record).toMatchObject({ tags: ["重要", "事业"], group: "甲组", pinned: true });
    });
    await screen.findByText("重要");
    expect(cardOrder()[0]).toBe("普通盘");
  });

  it("edits the eight technique memos per channel and persists them", async () => {
    const saved = await archiveRepository.saveLocal(chart, { name: "备注盘" });
    renderPanel();
    await screen.findByText("备注盘");
    fireEvent.click(card("备注盘").getByRole("button", { name: "编辑" }));
    let select = await screen.findByRole("combobox", { name: "备注技法" });
    const chooseMemo = async (name: string) => {
      if (select.getAttribute("aria-expanded") !== "true") fireEvent.click(select);
      const option = await screen.findByRole("option", { name });
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
      await waitFor(() => expect(select).toHaveTextContent(name));
    };
    fireEvent.click(select);
    expect(screen.getAllByRole("option")).toHaveLength(8);
    await waitFor(() => expect(screen.getByRole("option", { name: "奇门遁甲" })).toBeVisible());
    await chooseMemo("八字");
    fireEvent.change(screen.getByLabelText("技法备注"), { target: { value: "八字批注" } });
    await chooseMemo("六壬");
    expect(screen.getByLabelText("技法备注")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("技法备注"), { target: { value: "六壬批注" } });
    await chooseMemo("八字");
    expect(screen.getByLabelText("技法备注")).toHaveValue("八字批注");
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await screen.findByText("档案修改已保存");
    await waitFor(async () => {
      expect((await archiveRepository.getLocal(saved.id))?.memos)
        .toEqual({ bazi: "八字批注", "liureng-gods": "六壬批注" });
    });
    // 重新打开编辑入口时按通道回读已保存的备注。
    fireEvent.click(card("备注盘").getByRole("button", { name: "编辑" }));
    select = await screen.findByRole("combobox", { name: "备注技法" });
    await chooseMemo("六壬");
    expect(screen.getByLabelText("技法备注")).toHaveValue("六壬批注");
  });

  it("restores the last opened chart through a real repository read", async () => {
    const saved = await archiveRepository.saveLocal(chart, { name: "上次盘" });
    const first = renderPanel();
    await screen.findByText("上次盘");
    fireEvent.click(card("上次盘").getByRole("button", { name: "查看命盘" }));
    await waitFor(() => expect(first.onOpen).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(archiveRepository.getLastOpenedId()).toBe(saved.id));
    first.view.unmount();
    const second = renderPanel();
    await screen.findByText("上次盘");
    fireEvent.click(screen.getByRole("button", { name: "恢复上次命盘" }));
    await waitFor(() => expect(second.onOpen).toHaveBeenCalledTimes(1));
    expect(second.onOpen).toHaveBeenCalledWith(
      expect.objectContaining({ name: "上次盘", kind: "bazi" }),
      { origin: "local", id: saved.id },
    );
    await screen.findByText(/已恢复上次命盘/);
    second.view.unmount();
    localStorage.clear();
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "恢复上次命盘" }));
    await screen.findByText(/暂未记录上次打开的命盘/);
  });
});
