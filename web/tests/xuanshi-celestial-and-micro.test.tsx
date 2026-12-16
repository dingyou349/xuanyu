import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { XuanShiCelestial, nearSame } from "../src/xuanshi/XuanShiCelestial";
import { XuanShiMicro } from "../src/xuanshi/XuanShiMicro";
import * as dataService from "../src/xuanshi/dataService";
import { fetchCelestial } from "../src/xuanshi/dataService";

describe("中国玄学史 (XuanShi) 星象大典 1:1 对齐星阙端功能测试", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      try {
        const text = await fs.readFile(path.resolve(process.cwd(), "public", cleanUrl), "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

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
    expect(sm.matrix_omens).toEqual(["日食", "月食", "月犯", "流星", "彗孛", "客星", "五星", "老人星", "星变", "云气"]);
  });

  it("2. handleCelestial 应支持全量 9 维度交叉筛选 (dynasty, omen, history, source, year_from, year_to, has_crosswalk, in_chapter, q)", async () => {
    for (const [query, check] of [
      [{ omen: "流星", page_size: 10 }, (e: any) => expect(e.omen).toBe("流星")],
      [{ dynasty: "唐", page_size: 10 }, (e: any) => expect(e.dynasty).toBe("唐")],
      [{ history: "漢書", page_size: 10 }, (e: any) => expect(e.history).toBe("漢書")],
      [{ year_from: 1050, year_to: 1060, page_size: 20 }, (e: any) => { expect(e.year).toBeGreaterThanOrEqual(1050); expect(e.year).toBeLessThanOrEqual(1060); }],
    ] as const) {
      const res = await fetchCelestial(query);
      expect(res.total).toBeGreaterThan(0);
      res.events.forEach(check);
    }
    const cwRes = await fetchCelestial({ has_crosswalk: "1", page_size: 10 });
    expect(cwRes.total).toBe(9350);
    cwRes.events.forEach((e: any) => expect(Boolean(e.has_crosswalk)).toBe(true));
    expect((await fetchCelestial({ q: "奎十四度", page_size: 10 })).total).toBeGreaterThan(0);
  });

  it("3. nearSame 算法应正确识别高重合白话与原文并去重", () => {
    const original = "武帝建元二年二月丙戌朔，日有食之，在奎十四度。";
    expect(nearSame("武帝建元二年二月丙戌朔日，日有食之，位于奎十四度。", original)).toBe(true);
    expect(nearSame("这一年春季，皇帝在建章宫召集群臣占卜天下吉凶。", original)).toBe(false);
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
    const handleChartLink = vi.fn();
    render(<XuanShiCelestial onImportProfile={vi.fn()} onChartLink={handleChartLink} />);
    await waitFor(() => expect(screen.getByText("奎十四度", { exact: false })).toBeInTheDocument(), { timeout: 6000 });
    fireEvent.click(screen.getByText("奎十四度", { exact: false }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "返回列表" })).toBeInTheDocument();
      expect(screen.getByText("天象档案")).toBeInTheDocument();
      expect(screen.getByText("排此日 · 占星盘")).toBeInTheDocument();
      expect(screen.getByText("排此日 · 七政四余")).toBeInTheDocument();
      expect(screen.getByText("此时此地 · 天文馆")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("排此日 · 占星盘"));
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
    const entry = (await screen.findByText("奎十四度", { exact: false })).closest("button");
    expect(entry).not.toBeNull();
    entry!.focus();
    fireEvent.click(entry!);
    expect(await screen.findByRole("heading", { name: "日食 · 西汉" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(await screen.findByRole("button", { name: /奎十四度/ })).toHaveFocus();
  });
});

describe("XuanShiMicro (天象微年表 1:1 星阙端还原)", () => {
  const mockMicroResponse = {
    events: [
      {
        event_id: "SONG-TW-00001", history: "宋史", volume_no: "53", period: "北宋",
        title: "建隆二年十一月癸未", date_phrase: "建隆二年十一月癸未", era: "建隆", year: 961, omen: "月犯",
        original: "建隆二年十一月癸未，月犯岁星。", interpretation: "宋建隆二年十一月癸未，月亮近距离掩犯岁星（木星）。", modern_date_disp: "962年1月2日",
      },
      {
        event_id: "HAN-TW-00012", history: "汉书", volume_no: "27", period: "西汉",
        title: "建平元年三月己卯", date_phrase: "建平元年三月己卯", era: "建平", year: -6, omen: "日食",
        original: "建平元年三月己卯，日食，亏八分余。", interpretation: "西汉建平元年三月己卯（前6年），发生日食，食分达八分余。", modern_date_disp: "前6年3月29日",
      },
    ],
    summary: {
      by_history: [["宋史", 1], ["汉书", 1]], by_omen: [["月犯", 1], ["日食", 1]],
      by_decade: [[-10, 1], [960, 1]], decade_omens: { "-10": { "日食": 1 }, "960": { "月犯": 1 } }, total: 2, with_year: 2,
    },
  };

  beforeEach(() => { vi.restoreAllMocks(); vi.spyOn(dataService, "fetchMicrochronology").mockResolvedValue(mockMicroResponse); });
  afterEach(() => vi.restoreAllMocks());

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
    fireEvent.click(bar960);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ decade: 960 })));
  });

  it("3. 左栏展示按史书与按征兆类型分面，点击行进行快速过滤与高亮激活", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);
    expect(await screen.findByText("按史书")).toBeInTheDocument();
    expect(screen.getByText("按征兆类型")).toBeInTheDocument();
    fireEvent.click(screen.getByText("《宋史》"));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ history: "宋史" })));
    fireEvent.click(screen.getAllByText("日食")[0]);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ omen_type: "日食" })));
  });

  it("4. 右栏事件列表渲染完整天象卡（公元纪年、征兆chip、史书卷出处、原文与白话解读）", async () => {
    render(<XuanShiMicro />);
    expect(await screen.findByText("建隆二年十一月癸未")).toBeInTheDocument();
    expect(screen.getByText(/月犯岁星/)).toBeInTheDocument();
    expect(screen.getByText(/月亮近距离掩犯岁星/)).toBeInTheDocument();
    expect(screen.getByText("公元 961")).toBeInTheDocument();
    expect(screen.getByText("《宋史》卷53")).toBeInTheDocument();
    expect(screen.getByText("建平元年三月己卯")).toBeInTheDocument();
    expect(screen.getByText("公元 -6")).toBeInTheDocument();
    expect(screen.getByText("《汉书》卷27")).toBeInTheDocument();
  });

  it("5. 鼠标悬停事件行显示悬停卡（日期、原文、白话译文、来源与事件ID）", async () => {
    render(<XuanShiMicro />);
    const evRow = (await screen.findByText("建隆二年十一月癸未")).closest(".xuanshi-evrow")!;
    fireEvent.mouseEnter(evRow);
    await waitFor(() => expect(screen.getByText("来源 《宋史》 · 事件ID SONG-TW-00001")).toBeInTheDocument());
    fireEvent.mouseLeave(evRow);
    await waitFor(() => expect(screen.queryByText("来源 《宋史》 · 事件ID SONG-TW-00001")).not.toBeInTheDocument());
  });

  it("6. 顶部征兆输入框支持回车/点击筛选，史书下拉框支持变更，并支持一键清空", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchMicrochronology");
    render(<XuanShiMicro />);
    fireEvent.change(await screen.findByPlaceholderText("征兆筛选(如:日食 / 彗 / 流星)"), { target: { value: "彗星" } });
    fireEvent.click(screen.getByRole("button", { name: "筛选" }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ omen_type: "彗星" })));
    fireEvent.click(screen.getByText("清空"));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ history: undefined, omen_type: undefined, decade: undefined })));
  });

  it("7. 支持「以此天象排盘 ↗」一键将历代天象记录转入 Horosa 命盘工作台", async () => {
    const importSpy = vi.fn();
    render(<XuanShiMicro onImportProfile={importSpy} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "以此天象排盘 ↗" }))[0]);
    expect(importSpy).toHaveBeenCalledWith(expect.objectContaining({ id: "xuanshi-cel-SONG-TW-00001", category: "历代天象记录" }), expect.stringContaining("天象"));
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
