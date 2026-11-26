import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import XuanShiEvents from "../src/xuanshi/XuanShiEvents";
import * as dataService from "../src/xuanshi/dataService";

/**
 * 事件详情「排盘联动」按原版契约「宁缺不猜」：无日期依据（无 modern_date / year）时整块不渲染。
 *
 * 原版依据：astrostudyui/src/components/xuanshi/XuanShiEvents.js:203-220（[Q-488/T-450]）——
 *   条目库没有 year / modern_date 字段（库内 0 条带日期，端上实测），resolveChartDate 恒 null，
 *   该段当前恒为 null（帮助文案已按此改写）；端上不得按「朝代纪年」猜测起盘。
 * 此前移动端无条件渲染三个「排此时」按钮并把兜底文案写成「按 朝代纪年 起盘」，属估算顶替。
 */
describe("事件详情排盘联动：无日期依据即隐藏（原版契约）", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchEventsMeta").mockResolvedValue({
      stats: { total: 0, translated: 0, dynasties: 0, histories: 0 },
      all_dynasties: [],
      tradition_tabs: [{ key: "正史", label: "正史玄学", count: 0 }],
    } as any);
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0, pages: 0 } as any);
  });

  it("无日期事件：不渲染「排此时 · 占星盘」（原版恒 null 段）", async () => {
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue({
      event_id: "EV-NODATE",
      tradition: "正史",
      title: "无日期事件",
      period: "唐开元",
      dynasty: "唐",
      techniques: "占筮",
      original_text: "原文",
    } as any);
    render(<XuanShiEvents openEventId="EV-NODATE" />);
    await waitFor(() => {
      expect(screen.getByText("无日期事件")).toBeInTheDocument();
    });
    expect(screen.queryByText("排此时 · 占星盘")).not.toBeInTheDocument();
    expect(screen.queryByText(/按 朝代纪年 起盘/)).not.toBeInTheDocument();
  });

  it("带精确日期的事件（若未来补入 modern_date）照旧显示排盘块", async () => {
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue({
      event_id: "EV-DATE",
      tradition: "正史",
      title: "带日期事件",
      period: "至和元年",
      dynasty: "北宋",
      modern_date: "1054-07-04",
      original_text: "原文",
    } as any);
    render(<XuanShiEvents openEventId="EV-DATE" />);
    await waitFor(() => {
      expect(screen.getByText("带日期事件")).toBeInTheDocument();
    });
    expect(screen.getByText("排此时 · 占星盘")).toBeInTheDocument();
    expect(screen.getByText(/儒略历 1054-07-04 起盘/)).toBeInTheDocument();
  });
});
