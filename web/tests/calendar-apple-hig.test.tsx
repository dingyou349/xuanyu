import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { buildCalendarPlainModel } from "../src/renderers/calendar/calendarPlainInsights";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { chooseSelectValue } from "./helpers/select";

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
});

describe("黄历板块 Apple HIG 重构回归验证", () => {
  it("十二时辰交互条与完整详表双向联动，点击任意时辰同步高亮与输入时辰", () => {
    render(<CalendarAlmanacBoard chart={{ params: { date: "2026-12-12", time: "12:00:00" } }} />);

    const hoursRegion = screen.getByRole("region", { name: "时辰吉凶" });
    const ribbon = within(hoursRegion).getByRole("group", { name: "选择时辰查看宜忌" });
    const tiles = within(ribbon).getAllByRole("button");
    expect(tiles).toHaveLength(12);

    // 点击第 4 个时辰（卯时 05:00-06:59）
    fireEvent.click(tiles[3]);
    expect(tiles[3]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("黄历时辰")).toHaveValue(5);

    // 时辰吉凶表中对应行同步高亮
    const table = within(hoursRegion).getByRole("table", { name: "时辰吉凶" });
    const selectedRows = table.querySelectorAll("tbody tr.is-selected-hour");
    expect(selectedRows).toHaveLength(1);
    expect(selectedRows[0]).toHaveTextContent("05:00-06:59");
  });

  it("简明模式统计采用标准十二时辰口径且日子馆导引无过时左侧录入措辞", () => {
    const day = buildHuangliDay(2026, 12, 12, 12);
    const huangliPlain = buildCalendarPlainModel({
      view: "huangli",
      ymd: "2026-12-12",
      day,
      highlightEvent: "",
      highlightCount: 0,
    });
    const hoursMetric = huangliPlain.model.metrics.find((m) => m.label === "吉时数量");
    expect(hoursMetric?.value).toMatch(/^\d+ \/ 12 时辰$/);

    const riziPlain = buildCalendarPlainModel({
      view: "rizi",
      ymd: "2026-12-12",
      day,
      highlightEvent: "",
      highlightCount: 0,
    });
    expect(riziPlain.model.guideLine).not.toContain("左侧录入");
    expect(riziPlain.model.guideLine).toContain("八字");
  });

  it("农历详情卡片支持一键跳转查看该日老黄历", () => {
    render(
      <CalendarAlmanacBoard
        chart={{ params: { date: "2026-12-12", time: "12:00:00" } }}
        initialView="nongli"
      />,
    );

    const detail = screen.getByRole("region", { name: "选中日农历详情" });
    expect(detail).toHaveTextContent("丙午");
    const jumpBtn = within(detail).getByRole("button", { name: /查看该日老黄历/ });
    fireEvent.click(jumpBtn);
    expect(screen.getByRole("grid", { name: "老黄历月历" })).toBeVisible();
  });

  it("通书董公月历按 7 列星期对齐且三元玄空无内部字段措辞泄露", () => {
    render(
      <CalendarAlmanacBoard
        chart={{ params: { date: "2026-12-12", time: "12:00:00" } }}
        initialView="tongshu"
      />,
    );

    const month = screen.getByRole("region", { name: "董公本月逐日" });
    expect(month.querySelectorAll(".calendar-p4-tongshu-week")).toHaveLength(7);
    expect(within(month).getAllByRole("button")).toHaveLength(31);

    // 切到三元玄空确认内部词「同字段」已彻底清理
    chooseSelectValue("通书择日法", "sanyuan");
    const sanyuanPanel = screen.getByRole("region", { name: "三元玄空日课" });
    expect(sanyuanPanel.textContent).not.toContain("同字段");
    expect(sanyuanPanel.textContent).toContain("六十甲子");
  });
});
