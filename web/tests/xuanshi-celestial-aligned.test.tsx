import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { XuanShiCelestial, nearSame } from "../src/xuanshi/XuanShiCelestial";
import { postXuanShi, fetchCelestial } from "../src/xuanshi/dataService";
import fs from "fs/promises";
import path from "path";

describe("中国玄学史 (XuanShi) 星象大典 1:1 对齐星阙端功能测试", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return {
          ok: true,
          status: 200,
          json: async () => JSON.parse(text),
        } as unknown as Response;
      } catch {
        return {
          ok: false,
          status: 404,
          json: async () => ({}),
        } as unknown as Response;
      }
    });
  });

  it("1. 后端引擎 handleCelestial 契约应 1:1 具备全量 27K 统计与 global_summary", async () => {
    const res = await fetchCelestial({ page: 1, page_size: 20 });
    expect(res).toBeDefined();
    expect(res.events).toBeDefined();
    expect(res.events.length).toBeGreaterThan(0);
    expect(res.total).toBe(27196);

    const sm = res.global_summary;
    expect(sm).toBeDefined();
    expect(sm.total).toBe(27196);
    expect(sm.with_year).toBe(24414);
    expect(sm.has_crosswalk).toBe(9350);
    expect(sm.matrix_rows.length).toBe(21);
    expect(sm.matrix_omens).toEqual([
      "日食", "月食", "月犯", "流星", "彗孛", "客星", "五星", "老人星", "星变", "云气"
    ]);
  });

  it("2. handleCelestial 应支持全量 9 维度交叉筛选 (dynasty, omen, history, source, year_from, year_to, has_crosswalk, in_chapter, q)", async () => {
    // 2.1 征兆筛选 (流星)
    const meteorRes = await fetchCelestial({ omen: "流星", page_size: 10 });
    expect(meteorRes.total).toBeGreaterThan(0);
    meteorRes.events.forEach((e: any) => {
      expect(e.omen).toBe("流星");
    });

    // 2.2 朝代筛选 (唐)
    const tangRes = await fetchCelestial({ dynasty: "唐", page_size: 10 });
    expect(tangRes.total).toBeGreaterThan(0);
    tangRes.events.forEach((e: any) => {
      expect(e.dynasty).toBe("唐");
    });

    // 2.3 史书筛选 (汉书)
    const hanRes = await fetchCelestial({ history: "漢書", page_size: 10 });
    expect(hanRes.total).toBeGreaterThan(0);
    hanRes.events.forEach((e: any) => {
      expect(e.history).toBe("漢書");
    });

    // 2.4 年份跨度筛选 (公元 1050 到 1060 年)
    const yearRes = await fetchCelestial({ year_from: 1050, year_to: 1060, page_size: 20 });
    expect(yearRes.total).toBeGreaterThan(0);
    yearRes.events.forEach((e: any) => {
      expect(e.year).toBeGreaterThanOrEqual(1050);
      expect(e.year).toBeLessThanOrEqual(1060);
    });

    // 2.5 交叉社会事件筛选 (has_crosswalk = 1)
    const cwRes = await fetchCelestial({ has_crosswalk: "1", page_size: 10 });
    expect(cwRes.total).toBe(9350);
    cwRes.events.forEach((e: any) => {
      expect(Boolean(e.has_crosswalk)).toBe(true);
    });

    // 2.6 关键词检索 (五星)
    const qRes = await fetchCelestial({ q: "奎十四度", page_size: 10 });
    expect(qRes.total).toBeGreaterThan(0);
  });

  it("3. nearSame 算法应正确识别高重合白话与原文并去重", () => {
    const original = "武帝建元二年二月丙戌朔，日有食之，在奎十四度。";
    const almostSame = "武帝建元二年二月丙戌朔日，日有食之，位于奎十四度。";
    const different = "这一年春季，皇帝在建章宫召集群臣占卜天下吉凶。";

    expect(nearSame(almostSame, original)).toBe(true);
    expect(nearSame(different, original)).toBe(false);
  });

  it("4. 首屏显示天象记录，筛选与分布页签保留完整入口", async () => {
    const saveUi = vi.fn();
    const { rerender } = render(<XuanShiCelestial onPersist={saveUi} />);

    expect(screen.getByRole("tab", { name: "天象记录" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("heading", { name: "朝代 × 天象类 热图矩阵" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /奎十四度/ })).toBeInTheDocument();
    expect(screen.getByText("可推公历年")).toBeInTheDocument();
    expect(screen.getByText("已交叉社会事件")).toBeInTheDocument();
    expect(screen.getByText("精选章稿样本")).toBeInTheDocument();

    expect(screen.getByRole("textbox", { name: "星象关键词" })).toBeInTheDocument();
    const more = screen.getByRole("button", { name: /更多筛选/ });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(screen.getByPlaceholderText("起年")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("终年")).toBeInTheDocument();
    expect(screen.getByText("同日近日: 不限")).toBeInTheDocument();
    expect(screen.getByText("章稿: 不限")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "分布图表" }));
    expect(saveUi).toHaveBeenCalledWith("celestial", { view: "charts" });
    await waitFor(() => {
      expect(screen.getByText("朝代 × 天象类 热图矩阵")).toBeInTheDocument();
      expect(screen.getByText("公历十年期 × 天象类 时序")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "原始条目" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "史书" })).toBeInTheDocument();
    }, { timeout: 6000 });

    rerender(<XuanShiCelestial key="restored" ui={{ celestial: { view: "charts" } }} />);
    expect(screen.getByRole("tab", { name: "分布图表" })).toHaveAttribute("aria-selected", "true");
    await screen.findByRole("heading", { name: "朝代 × 天象类 热图矩阵" });
  });

  it("5. 点击天象事件应进入详情模式，渲染原文、排盘按钮与天象档案", async () => {
    const handleImportProfile = vi.fn();
    const handleChartLink = vi.fn();

    render(
      <XuanShiCelestial
        onImportProfile={handleImportProfile}
        onChartLink={handleChartLink}
      />
    );

    // 等待事件卡片加载
    await waitFor(() => {
      expect(screen.getByText("奎十四度", { exact: false })).toBeInTheDocument();
    }, { timeout: 6000 });

    // 点击该事件卡片进入详情
    const card = screen.getByText("奎十四度", { exact: false });
    fireEvent.click(card);

    // 验证详情页要素
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "返回列表" })).toBeInTheDocument();
      expect(screen.getByText("天象档案")).toBeInTheDocument();
      expect(screen.getByText("排此日 · 占星盘")).toBeInTheDocument();
      expect(screen.getByText("排此日 · 七政四余")).toBeInTheDocument();
      expect(screen.getByText("此时此地 · 天文馆")).toBeInTheDocument();
    });

    // 验证排盘联动点击
    const astroBtn = screen.getByText("排此日 · 占星盘");
    fireEvent.click(astroBtn);
    expect(handleChartLink).toHaveBeenCalledWith(expect.anything(), "astrochart");
  });
  it("热图单元及天象卡片可用键盘聚焦并下钻", async () => {
    render(<XuanShiCelestial />);
    expect(screen.getByRole("textbox", { name: "星象关键词" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /更多筛选/ }));
    expect(screen.getByRole("spinbutton", { name: "星象起年" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "星象终年" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "分布图表" }));
    await screen.findByText("朝代 × 天象类 热图矩阵", {}, { timeout: 6000 });
    const matrix = screen.getByRole("table", { name: "朝代 × 天象类 热图矩阵" });
    expect(matrix).toHaveAccessibleDescription(/合计包含全部天象类/);
    const matrixButton = within(matrix).getByRole("button", { name: /西汉 · 日食 · \d+ 条/ });
    matrixButton.focus();
    expect(matrixButton).toHaveFocus();
    fireEvent.click(matrixButton);
    expect(screen.getByRole("tab", { name: "天象记录" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("combobox", { name: "星象朝代" })).toHaveTextContent("西汉");
    expect(screen.getByRole("combobox", { name: "星象天象类" })).toHaveTextContent("日食");
    const entryText = await screen.findByText("奎十四度", { exact: false });
    const entry = entryText.closest("button");
    expect(entry).not.toBeNull();
    entry!.focus();
    fireEvent.click(entry!);
    expect(await screen.findByRole("heading", { name: "日食 · 西汉" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(await screen.findByRole("button", { name: /奎十四度/ })).toHaveFocus();
  });
});
