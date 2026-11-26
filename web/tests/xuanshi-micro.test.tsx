import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import XuanShiMicro from "../src/xuanshi/XuanShiMicro";
import * as dataService from "../src/xuanshi/dataService";

const mockMicroResponse = {
  events: [
    {
      event_id: "SONG-TW-00001",
      history: "宋史",
      volume_no: "53",
      period: "北宋",
      title: "建隆二年十一月癸未",
      date_phrase: "建隆二年十一月癸未",
      era: "建隆",
      year: 961,
      omen: "月犯",
      original: "建隆二年十一月癸未，月犯岁星。",
      interpretation: "宋建隆二年十一月癸未，月亮近距离掩犯岁星（木星）。",
      modern_date_disp: "962年1月2日",
    },
    {
      event_id: "HAN-TW-00012",
      history: "汉书",
      volume_no: "27",
      period: "西汉",
      title: "建平元年三月己卯",
      date_phrase: "建平元年三月己卯",
      era: "建平",
      year: -6,
      omen: "日食",
      original: "建平元年三月己卯，日食，亏八分余。",
      interpretation: "西汉建平元年三月己卯（前6年），发生日食，食分达八分余。",
      modern_date_disp: "前6年3月29日",
    },
  ],
  summary: {
    by_history: [["宋史", 1], ["汉书", 1]],
    by_omen: [["月犯", 1], ["日食", 1]],
    by_decade: [[-10, 1], [960, 1]],
    decade_omens: { "-10": { "日食": 1 }, "960": { "月犯": 1 } },
    total: 2,
    with_year: 2,
  },
};

describe("XuanShiMicro (天象微年表 1:1 星阙端还原)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchMicrochronology").mockResolvedValue(mockMicroResponse);
  });

  it("1. 渲染微年表头部、面包屑与当前筛选总计与公历年统计", async () => {
    render(<XuanShiMicro />);

    expect(await screen.findByRole("heading", { name: "天象微年表" })).toBeInTheDocument();
    expect(screen.getByText("首页")).toBeInTheDocument();
    expect(screen.getByText("图谱")).toBeInTheDocument();
    expect(screen.getByText(/来自星象大典公开事件库/)).toBeInTheDocument();
    expect(screen.getByText(/当前筛选/)).toBeInTheDocument();
  });

  it("2. 渲染十年期事件密度柱状图并支持点击柱下钻筛选", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);

    expect(await screen.findByText(/十年期事件密度/)).toBeInTheDocument();
    const bar960 = screen.getByTitle(/960s/);
    expect(bar960).toBeInTheDocument();

    // 点击 960s 柱下钻
    fireEvent.click(bar960);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          decade: 960,
        })
      );
    });
  });

  it("3. 左栏展示按史书与按征兆类型分面，点击行进行快速过滤与高亮激活", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);

    expect(await screen.findByText("按史书")).toBeInTheDocument();
    expect(screen.getByText("按征兆类型")).toBeInTheDocument();

    // 点击《宋史》
    const songRow = screen.getByText("《宋史》");
    fireEvent.click(songRow);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          history: "宋史",
        })
      );
    });

    // 点击征兆类型「日食」
    const eclipseRow = screen.getAllByText("日食")[0];
    fireEvent.click(eclipseRow);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          omen_type: "日食",
        })
      );
    });
  });

  it("4. 右栏事件列表渲染完整天象卡（公元纪年、征兆chip、史书卷出处、原文与白话解读）", async () => {
    render(<XuanShiMicro />);

    expect(await screen.findByText("建隆二年十一月癸未")).toBeInTheDocument();
    expect(screen.getByText(/月犯岁星/)).toBeInTheDocument();
    expect(screen.getByText(/月亮近距离掩犯岁星/)).toBeInTheDocument();
    expect(screen.getByText("公元 961")).toBeInTheDocument();
    expect(screen.getByText("《宋史》卷53")).toBeInTheDocument();

    // 检查公元前事件
    expect(screen.getByText("建平元年三月己卯")).toBeInTheDocument();
    expect(screen.getByText("公元 -6")).toBeInTheDocument();
    expect(screen.getByText("《汉书》卷27")).toBeInTheDocument();
  });

  it("5. 鼠标悬停事件行显示悬停卡（日期、原文、白话译文、来源与事件ID）", async () => {
    render(<XuanShiMicro />);

    const evRow = await screen.findByText("建隆二年十一月癸未");
    fireEvent.mouseEnter(evRow.closest(".xuanshi-evrow")!);

    await waitFor(() => {
      expect(screen.getByText("来源 《宋史》 · 事件ID SONG-TW-00001")).toBeInTheDocument();
    });

    fireEvent.mouseLeave(evRow.closest(".xuanshi-evrow")!);
    await waitFor(() => {
      expect(screen.queryByText("来源 《宋史》 · 事件ID SONG-TW-00001")).not.toBeInTheDocument();
    });
  });

  it("6. 顶部征兆输入框支持回车/点击筛选，史书下拉框支持变更，并支持一键清空", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);

    // 搜索征兆
    const input = await screen.findByPlaceholderText("征兆筛选(如:日食 / 彗 / 流星)");
    fireEvent.change(input, { target: { value: "彗星" } });
    fireEvent.click(screen.getByRole("button", { name: "筛选" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          omen_type: "彗星",
        })
      );
    });

    // 出现清空链接并点击
    const clearBtn = screen.getByText("清空");
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          history: undefined,
          omen_type: undefined,
          decade: undefined,
        })
      );
    });
  });

  it("7. 支持「以此天象排盘 ↗」一键将历代天象记录转入 Horosa 命盘工作台", async () => {
    const importSpy = vi.fn();
    render(<XuanShiMicro onImportProfile={importSpy} />);

    const chartBtns = await screen.findAllByRole("button", { name: "以此天象排盘 ↗" });
    fireEvent.click(chartBtns[0]);

    expect(importSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "xuanshi-cel-SONG-TW-00001",
        category: "历代天象记录",
      }),
      expect.stringContaining("天象")
    );
  });

  it("十年柱和史书筛选可聚焦并公布选择状态", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);
    const bar = await screen.findByTitle("960s · 1 条");
    expect(bar.tagName).toBe("BUTTON");
    expect(bar).toHaveAttribute("aria-pressed", "false");
    bar.focus();
    expect(bar).toHaveFocus();
    fireEvent.click(bar);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ decade: 960 })));
    expect(bar).toHaveAttribute("aria-pressed", "true");
    const history = screen.getByRole("button", { name: /《宋史》\s*1/ });
    fireEvent.click(history);
    expect(history).toHaveAttribute("aria-pressed", "true");
  });
});
