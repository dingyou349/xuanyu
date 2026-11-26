import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 原生可达性：老黄历面板的「日子馆 · 个性化择日」必须是真实入口
 * （此前本端只有老黄历/通书/年度榜三视图，日子馆整页缺失）。
 */
beforeEach(() => {
  __resetAiSnapshots();
});

describe("黄历面板 · 日子馆入口", () => {
  it("日子馆页签切换后渲染个性化择日面板并注册真实快照", async () => {
    render(<CalendarAlmanacBoard chart={{ params: { date: "1990-06-21" } }} />);

    fireEvent.click(screen.getByRole("tab", { name: "日子馆" }));

    // 面板真身（榜单表 + 事项选择）出现
    expect(await screen.findByTestId("rizi-ranking")).toBeTruthy();
    expect(screen.getByLabelText("日子馆事项")).toBeTruthy();
    expect(screen.getByLabelText("日子馆年份")).toHaveValue(new Date().getFullYear());
    expect(screen.queryByLabelText("黄历年")).not.toBeInTheDocument();

    const people = screen.getByRole("button", { name: "当事人 · 1 位" });
    expect(people).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group", { name: "本人" })).not.toBeInTheDocument();
    fireEvent.click(people);
    expect(within(screen.getByRole("group", { name: "本人" })).getByLabelText("年份")).not.toHaveValue(null);

    // 命主初始化后仍生成吉日榜
    await waitFor(() =>
      expect(screen.getByTestId("rizi-ranking").querySelectorAll("tbody tr").length).toBeGreaterThan(1));

    // AI 快照：日子馆文本真实挂载
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s) => s.id === "calendar.rizi");
      expect(snap).toBeTruthy();
    });

    const family = screen.getByRole("button", { name: "+ 家人" });
    fireEvent.click(family);
    fireEvent.click(family);
    fireEvent.change(screen.getAllByRole("textbox", { name: "家人姓名" })[1], { target: { value: "第二位" } });
    fireEvent.click(within(screen.getAllByRole("group", { name: "家人" })[0]).getByRole("button", { name: "删除" }));
    fireEvent.click(family);
    fireEvent.change(screen.getAllByRole("textbox", { name: "家人姓名" })[1], { target: { value: "新加" } });

    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    expect(collectMountedAiSnapshots().some((snapshot) => snapshot.id === "calendar.rizi")).toBe(false);
    fireEvent.click(screen.getByRole("tab", { name: "日子馆" }));
    expect(screen.getAllByRole("textbox", { name: "家人姓名" }).map((input) => (input as HTMLInputElement).value)).toEqual(["第二位", "新加"]);

    fireEvent.click(await screen.findByRole("button", { name: "查看吉日详情" }));
    expect(screen.getByRole("region", { name: "吉日详情" })).toHaveFocus();
  });
});
