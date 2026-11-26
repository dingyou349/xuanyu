import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { fetchFacets } from "../src/xuanshi/xuanshiBackendEngine";
import XuanShiFacetSearch from "../src/xuanshi/XuanShiFacetSearch";

describe("玄学史多维动态检索与级联缩小范围 (XuanShi Facet Search Dynamic Drill-down)", () => {
  it("1. 后端 fetchFacets 支持单维与多维级联计算，选择东汉后精准缩小范围至 60 条", async () => {
    // 初始正史全量
    const initial = await fetchFacets({ tradition: "正史" });
    expect(initial.totals.xuanxue_events).toBe(1666);
    const donghanInit = initial.options.dynasty.find((d: any) => d.name === "东汉");
    expect(donghanInit?.count).toBe(60);

    // 选择东汉后级联缩小
    const scoped = await fetchFacets({
      tradition: "正史",
      dynasty: ["东汉"],
    });

    // 匹配事件总数精确缩小至 60
    expect(scoped.totals.xuanxue_events).toBe(60);

    // 史书全部联动：后汉书 60，其余全部为 0
    const houhan = scoped.options.history.find((h: any) => h.name === "後漢書");
    expect(houhan?.count).toBe(60);
    const shiji = scoped.options.history.find((h: any) => h.name === "史記");
    expect(shiji?.count).toBe(0);
    const hanshu = scoped.options.history.find((h: any) => h.name === "漢書");
    expect(hanshu?.count).toBe(0);

    // 证据等级全部联动：高 58，中 2，低 0
    const evHigh = scoped.options.evidence.find((e: any) => e.name === "高");
    const evMed = scoped.options.evidence.find((e: any) => e.name === "中");
    const evLow = scoped.options.evidence.find((e: any) => e.name === "低");
    expect(evHigh?.count).toBe(58);
    expect(evMed?.count).toBe(2);
    expect(evLow?.count).toBe(0);

    // 进一步多维缩小：东汉 + 符瑞 -> 1条
    const furuiScoped = await fetchFacets({
      tradition: "正史",
      dynasty: ["东汉"],
      technique: ["符瑞"],
    });
    expect(furuiScoped.totals.xuanxue_events).toBe(1);
  });

  it("2. XuanShiFacetSearch 组件在点击分类后动态更新匹配数与选项 0 计数 class (is-zero)", async () => {
    const onSearch = vi.fn();
    render(<XuanShiFacetSearch tradition="正史" onSearch={onSearch} />);

    // 等待初始正史数据载入 (1,666 条)
    await waitFor(() => {
      const summaryCounts = document.querySelector(".xuanshi-summary-counts");
      expect(summaryCounts?.textContent).toContain("1,666");
    });

    // 点击东汉标签
    const donghanBtn = screen.getByRole("button", { name: /东汉\s*60/ });
    expect(donghanBtn).toBeInTheDocument();
    expect(donghanBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(donghanBtn);
    expect(donghanBtn).toHaveAttribute("aria-pressed", "true");

    // 实时更新为匹配 60 条玄学事件 (去抖后生效)
    await waitFor(
      () => {
        const summaryCounts = document.querySelector(".xuanshi-summary-counts");
        expect(summaryCounts?.textContent).toContain("60");
      },
      { timeout: 2000 }
    );

    // 验证后汉书为 60
    expect(screen.getByRole("button", { name: /《後漢書》\s*60/ })).toBeInTheDocument();

    // 验证非东汉史书变为 0 且具有 is-zero class
    const shijiBtn = screen.getByRole("button", { name: /《史記》\s*0/ });
    expect(shijiBtn).toBeInTheDocument();
    expect(shijiBtn).toHaveClass("is-zero");

    // 点击去检索提交
    const submitBtn = screen.getByText("去检索 →");
    fireEvent.click(submitBtn);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].dynasty).toContain("东汉");
  });
});
