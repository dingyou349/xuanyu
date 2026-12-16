import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { QUICK_ASK_EVENT } from "../src/ai/quickAskBridge";
import { chooseSelectOption } from "./helpers/select";

const CHART = {
  kind: "guazhan",
  name: "六爻",
  params: {
    date: "2026-10-17",
    time: "12:00:00",
    zone: "+08:00",
    castMode: "manual",
    lines: "1,1,1,0,0,0",
    moving: "2",
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("liuyao-workspace-layout", () => {
  const SAME_INPUT = {
    date: "2026-10-17",
    time: "12:00:00",
    castMode: "manual" as const,
    lines: "0,0,1,0,1,0",
    moving: "3",
  };

  function stubViewport(desktop: boolean) {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: desktop && query.includes("min-width: 1024px"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }

  const follows = (first: Element, second: Element) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  beforeEach(() => {
    localStorage.clear();
    writeStudioViewMode("liuyao", "pro");
    writeStudioPinnedSidebar("liuyao", true);
  });

  describe("六爻工作台 · 桌面三栏", () => {
    it("桌面专业模式钉住左栏后按 起卦参数 / 卦盘 / 信息甲板 三栏组织", async () => {
      stubViewport(true);
      render(<LiuYaoNativeBoard chart={CHART} />);
      const workspace = await screen.findByTestId("liuyao-workspace");
      expect(workspace.getAttribute("data-studio-mode")).toBe("pro");
      const rail = screen.getByTestId("liuyao-rail");
      const stage = screen.getByTestId("liuyao-stage");
      const deck = screen.getByTestId("liuyao-deck");
      const railControls = within(rail);
      for (const name of ["六爻起卦方式", "六爻流派预设", "六爻上卦", "六爻数字卦动爻"]) {
        const select = railControls.getByLabelText(name);
        expect(select).toHaveAttribute("data-slot", "select-trigger");
        expect(select).not.toHaveClass("pd-select");
      }
      for (const name of ["六十四卦", "六爻占测事项"]) {
        const select = railControls.getByLabelText(name);
        expect(select).toHaveAttribute("data-slot", "combobox-trigger");
        expect(select).not.toHaveClass("pd-select");
      }
      for (const name of ["六爻报数", "六爻线值", "六爻动爻列表"]) {
        expect(railControls.getByLabelText(name)).toHaveAttribute("data-solid-glass", "field");
      }
      for (const name of ["清空卦象", "时间起卦", "整卦随机", "蓍草起卦", "随机初爻", "数字起卦", "自定义起卦", "神煞选项…", "恢复默认设置", "导出六爻结果（TXT）"]) {
        expect(railControls.getByRole("button", { name })).toHaveAttribute("data-solid-glass", "button");
      }
      expect(within(stage).getByTestId("liuyao-hexagram-board")).toBeTruthy();
      expect(within(deck).getByRole("tablist", { name: "六爻页签" })).toBeTruthy();
      expect(follows(rail, stage)).toBe(true);
      expect(follows(stage, deck)).toBe(true);
    });

    it("水山蹇三爻动按参考端显示四张六爻盘，逐爻与引擎一致", async () => {
      stubViewport(true);
      const computed = computeLiuyaoCase(SAME_INPUT);
      expect(computed.ok).toBe(true);
      render(<LiuYaoNativeBoard chart={{ ...CHART, params: { ...CHART.params, ...SAME_INPUT } }} />);
      const board = await screen.findByTestId("liuyao-hexagram-board");
      const cards = within(board).getAllByRole("article");
      expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([
        "本卦 水山蹇", "之卦 水地比", "伏神 兑为泽", "互卦 火水未济",
      ]);
      const { bian, fu, hu } = computed.analysis!.related!;
      [computed.analysis!, bian!, fu!, hu!].forEach((analysis, index) => {
        const rows = within(cards[index]).getAllByRole("listitem");
        expect(rows).toHaveLength(6);
        for (const row of rows) {
          const pos = Number(row.getAttribute("data-pos"));
          const yao = analysis.yaos!.find((item: any) => item.pos === pos)!;
          expect(row).toHaveAttribute("data-yin", yao.yin ? "1" : "0");
          expect(row).toHaveAccessibleName(expect.stringContaining(`${yao.zhi}${yao.wuxing}，${yao.liuqin}`));
          if (yao.shiYing) expect(within(row).getByText(yao.shiYing)).toBeVisible();
        }
      });
      expect(cards[0].querySelector('[data-pos="3"]')).toHaveAttribute("data-moving", "true");
      expect(cards[1].querySelector('[data-pos="3"]')).toHaveAttribute("data-changed", "true");
      expect(cards[0].querySelectorAll('[data-moving="true"]')).toHaveLength(1);
      expect(cards[1].querySelectorAll('[data-changed="true"]')).toHaveLength(1);
      expect(cards[2].querySelector(".xy-ly-line-god")).toBeNull();
      expect(cards[3].querySelectorAll(".xy-ly-line-god")).toHaveLength(6);
    });

    it("静卦保留本卦、伏神和互卦，显式说明无变卦", async () => {
      stubViewport(true);
      render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0" } }} />);
      await screen.findByTestId("liuyao-hex-ben");
      expect(screen.queryByTestId("liuyao-hex-bian")).toBeNull();
      expect(screen.getByTestId("liuyao-hex-fu")).toBeVisible();
      expect(screen.getByTestId("liuyao-hex-hu")).toBeVisible();
      const fixed = screen.getByTestId("liuyao-hex-static");
      expect(fixed.textContent).toContain("无变卦");
      expect(fixed.textContent).toContain("六爻皆静");
    });

    it("桌面甲板一次只挂载当前页，六页签逐一点击均可达", async () => {
      stubViewport(true);
      render(<LiuYaoNativeBoard chart={CHART} />);
      await screen.findByTestId("liuyao-workspace");
      expect(screen.getByTestId("liuyao-panel-overview")).toBeTruthy();
      expect(screen.queryByTestId("liuyao-panel-ref")).toBeNull();
      fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
      expect(screen.getByRole("table", { name: "六爻装卦表" })).toBeTruthy();
      expect(screen.queryByTestId("liuyao-panel-overview")).toBeNull();
      fireEvent.click(screen.getByRole("tab", { name: "占类" }));
      expect(screen.getByLabelText("六爻占类三栏")).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "参考" }));
      expect(screen.getByTestId("liuyao-reference")).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "卦辞" }));
      expect(screen.getByTestId("liuyao-guaci")).toBeTruthy();
    });
  });

  describe("六爻工作台 · 平板响应式", () => {
    it("平板卦盘优先，随后承接六页签解读甲板，参数栏收纳至抽屉按需打开", async () => {
      stubViewport(false);
      render(<LiuYaoNativeBoard chart={CHART} />);
      const workspace = await screen.findByTestId("liuyao-workspace");
      expect(workspace.getAttribute("data-studio-mode")).toBe("pro");
      const stage = screen.getByTestId("liuyao-stage");
      const deck = screen.getByTestId("liuyao-deck");
      expect(follows(stage, deck)).toBe(true);
      expect(screen.queryByTestId("liuyao-rail")).toBeNull();
      const tablist = within(deck).getByRole("tablist", { name: "六爻页签" });
      expect(Array.from(tablist.querySelectorAll('[role="tab"]')).map((el) => el.textContent)).toEqual([
        "概览", "装卦", "断诀", "占类", "参考", "卦辞",
      ]);
      fireEvent.click(screen.getByRole("button", { name: "打开六爻起卦与流派设置" }));
      expect(screen.getByTestId("liuyao-rail")).toBeVisible();
    });

    it("平板点页签可切换至参考面板并呈现完整参考数据", async () => {
      stubViewport(false);
      render(<LiuYaoNativeBoard chart={CHART} />);
      await screen.findByTestId("liuyao-workspace");
      const refTab = screen.getByRole("tab", { name: "参考" });
      fireEvent.click(refTab);
      expect(refTab).toHaveAttribute("aria-selected", "true");
      expect(screen.getByTestId("liuyao-panel-ref")).toBeTruthy();
      expect(screen.getByTestId("liuyao-reference")).toBeTruthy();
    });
  });

  describe("六爻工作台 · 未取数 fail-closed", () => {
    it("缺起课时间时盘面只显示明确原因，不渲染六爻行或替代卦", async () => {
      stubViewport(true);
      render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toMatch(/需要真实出生\/起课时间/);
      const board = screen.getByTestId("liuyao-hexagram-board");
      expect(board.textContent).toMatch(/卦盘暂无数据/);
      expect(within(board).queryAllByRole("listitem")).toHaveLength(0);
      expect(screen.queryByTestId("liuyao-hex-ben")).toBeNull();
      expect(screen.queryByText(/地天泰/)).toBeNull();
    });
  });

  describe("六爻工作台 · 专用样式契约", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../src/renderers/liuyao/liuyao-workspace.css"), "utf8");

    it("桌面 ≥1024px 为 rail/stage/deck 三栏，移动 <1024px 单列并留出底栏安全位", () => {
      expect(css).toMatch(/@media \(min-width: 1024px\)/);
      expect(css).toContain('grid-template-areas: "rail stage deck"');
      expect(css).toMatch(/@media \(max-width: 1023px\)/);
      expect(css).toMatch(/padding-bottom:\s*calc\(var\(--xy-tabbar-h/);
    });

    it("横向滚动只发生在页签条与表格容器内部，根节点裁切页面级横向溢出", () => {
      expect(css).toMatch(/\.xy-liuyao\.technique-sub-panel,\s*\.xy-liuyao-mobile-overlay\s*\{[^}]*overflow-x:\s*clip/s);
      expect(css).toMatch(/\.xy-liuyao \.xy-liuyao-tabs\s*\{[^}]*overflow-x:\s*auto/s);
      expect(css).toMatch(/\.xy-liuyao \.xy-liuyao-table-wrap\s*\{[^}]*@apply[^;]*\soverflow-x-auto(?=\s|;)/);
      expect(css).toContain("min-width: 680px");
    });

    it("工作台和手机抽屉共用主题表面与五行色，不再覆盖宣纸配色", () => {
      expect(css).toContain("var(--xy-text");
      expect(css).not.toContain("var(--horosa-astro-text");
      expect(css).not.toContain('[data-theme="paper"]');
      for (const element of ["wood", "fire", "earth", "metal", "water"]) {
        expect(css).toContain(`var(--horosa-bazi-${element})`);
      }
    });
  });
});

describe("六爻旗舰双模式工作台与诚心摇卦台", () => {
  const OVERHAUL_CHART = { ...CHART, name: "六爻测试盘" };

  function stubViewport(mode: "desktop" | "mobile", reducedMotion = false) {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches:
        (query.includes("prefers-reduced-motion") && reducedMotion) ||
        (mode === "desktop" && query.includes("min-width: 1024px")) ||
        (mode === "mobile" && query.includes("max-width: 767px")),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }

  beforeEach(() => { localStorage.clear(); });

  it("默认进入简明问卦模式：隐藏左侧参数墙、展示四盘与单爻精判卡、呈现 4 页签白话甲板与快捷 AI 追问", async () => {
    stubViewport("desktop");
    const askPrompts: string[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.prompt) askPrompts.push(detail.prompt);
    };
    window.addEventListener(QUICK_ASK_EVENT, listener);
    try {
      render(<LiuYaoNativeBoard chart={OVERHAUL_CHART} />);
      expect(screen.queryByTestId("liuyao-rail")).toBeNull();
      expect(screen.getByRole("radio", { name: "简明问卦" })).toHaveAttribute("aria-checked", "true");
      const board = await screen.findByTestId("liuyao-hexagram-board");
      expect(within(board).getAllByRole("article")).toHaveLength(4);
      expect(screen.getByTestId("liuyao-yao-inspector")).toBeVisible();
      const plainTabs = screen.getByRole("tablist", { name: "六爻简明页签" });
      expect(Array.from(within(plainTabs).getAllByRole("tab")).map((t) => t.textContent)).toEqual([
        "直断总览", "逐爻详析", "卦辞占例", "占类指引",
      ]);
      fireEvent.click(screen.getByRole("button", { name: "综论本卦" }));
      expect(askPrompts.length).toBe(1);
      expect(askPrompts[0]).toContain("地天泰");
      fireEvent.click(within(plainTabs).getByRole("tab", { name: "逐爻详析" }));
      fireEvent.click(screen.getByRole("button", { name: /五爻/ }));
      expect(screen.getByTestId("liuyao-yao-inspector")).toHaveTextContent("第 5/6 爻");
      expect(within(screen.getByTestId("liuyao-hex-ben")).getAllByRole("listitem").find((li) => li.getAttribute("data-pos") === "5")).toHaveAttribute("data-selected", "true");
    } finally {
      window.removeEventListener(QUICK_ASK_EVENT, listener);
    }
  });

  it("单击四盘任意一爻同步高亮四盘同爻位并刷新单爻精判卡，支持一键问 AI 此爻", async () => {
    stubViewport("desktop");
    const askPrompts: string[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.prompt) askPrompts.push(detail.prompt);
    };
    window.addEventListener(QUICK_ASK_EVENT, listener);
    try {
      render(<LiuYaoNativeBoard chart={OVERHAUL_CHART} />);
      const ben = await screen.findByTestId("liuyao-hex-ben");
      const yao2 = within(ben).getAllByRole("listitem").find((li) => li.getAttribute("data-pos") === "2")!;
      fireEvent.click(yao2);
      for (const id of ["liuyao-hex-ben", "liuyao-hex-bian", "liuyao-hex-fu", "liuyao-hex-hu"]) {
        const card = screen.getByTestId(id);
        const row2 = within(card).getAllByRole("listitem").find((li) => li.getAttribute("data-pos") === "2");
        expect(row2).toHaveAttribute("data-selected", "true");
      }
      const inspector = screen.getByTestId("liuyao-yao-inspector");
      expect(inspector).toHaveTextContent("第 2/6 爻");
      expect(inspector).toHaveTextContent("老阳发动");
      fireEvent.click(within(inspector).getByRole("button", { name: /问 AI 此爻/ }));
      expect(askPrompts.length).toBe(1);
      expect(askPrompts[0]).toContain("第2爻");
    } finally {
      window.removeEventListener(QUICK_ASK_EVENT, listener);
    }
  });

  it("诚心三钱摇卦台闭环：设问选占类 → 逐爻掷钱 6 次 → 自动回盘生成真实四盘", async () => {
    stubViewport("desktop", true);
    render(<LiuYaoNativeBoard chart={OVERHAUL_CHART} />);
    fireEvent.click(screen.getByRole("button", { name: /诚心摇卦/ }));
    const ritual = await screen.findByTestId("liuyao-ritual-stage");
    expect(ritual).toBeVisible();
    fireEvent.change(within(ritual).getByLabelText("摇卦所问之事"), { target: { value: "年底项目奖金能否按期到账？" } });
    fireEvent.click(within(ritual).getByRole("button", { name: "常用事项快选" }));
    fireEvent.click(within(ritual).getByRole("button", { name: "求财买卖" }));
    expect(within(ritual).getByText(/妻财/)).toBeVisible();
    for (let i = 1; i <= 6; i++) {
      fireEvent.click(within(ritual).getByRole("button", { name: new RegExp(`诚心掷第 ${i} 爻`) }));
    }
    expect(screen.queryByTestId("liuyao-ritual-stage")).toBeNull();
    expect(await screen.findByTestId("liuyao-hexagram-board")).toBeVisible();
    expect(screen.getByLabelText("六爻所问之事")).toHaveValue("年底项目奖金能否按期到账？");
    expect(screen.getByTestId("liuyao-plain-deck")).toHaveTextContent("妻财");
  });

  it("切至专业研卦模式显示完整 6 页签，支持固定左侧参数栏", async () => {
    stubViewport("desktop");
    render(<LiuYaoNativeBoard chart={OVERHAUL_CHART} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研卦" }));
    expect(screen.getByRole("tablist", { name: "六爻页签" })).toBeVisible();
    expect(screen.queryByTestId("liuyao-rail")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(screen.getByTestId("liuyao-rail")).toBeVisible();
  });

  it("移动端 390px 单击任意爻即时更新盘下内联选中爻速览条（无突兀弹窗）", async () => {
    stubViewport("mobile");
    render(<LiuYaoNativeBoard chart={OVERHAUL_CHART} />);
    const strip = await screen.findByTestId("liuyao-mobile-yao-strip");
    expect(strip).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    const ben = screen.getByTestId("liuyao-hex-ben");
    const yao4 = within(ben).getAllByRole("listitem").find((li) => li.getAttribute("data-pos") === "4")!;
    fireEvent.click(yao4);
    expect(screen.getByTestId("liuyao-mobile-yao-strip")).toHaveTextContent("四爻");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("liuyao-mobile-workbench", () => {
  it("手机以卦盘为主，起卦草稿和判读页签在抽屉中保留", async () => {
    localStorage.clear();
    writeStudioViewMode("liuyao", "pro");
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const view = render(<LiuYaoNativeBoard chart={CHART} />);
    try {
      const original = await screen.findByRole("list", { name: "本卦六爻 地天泰" });
      expect(original).toBeVisible();
      expect(screen.queryByRole("tablist", { name: "六爻页签" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "六爻参数" }));
      let settings = screen.getByRole("dialog", { name: "六爻参数" });
      chooseSelectOption("六爻起卦方式", "数字卦");
      fireEvent.change(within(settings).getByLabelText("六爻报数"), { target: { value: "123456" } });
      fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
      fireEvent.click(screen.getByRole("button", { name: "六爻参数" }));
      settings = screen.getByRole("dialog", { name: "六爻参数" });
      expect(within(settings).getByLabelText("六爻报数")).toHaveValue("123456");
      fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

      fireEvent.click(screen.getByRole("button", { name: "六爻判读" }));
      let details = screen.getByRole("dialog", { name: "六爻判读" });
      fireEvent.click(within(details).getByRole("tab", { name: "装卦" }));
      expect(within(details).getByRole("table", { name: "六爻装卦表" })).toBeVisible();
      expect(within(details).queryByRole("tabpanel", { name: "概览" })).toBeNull();
      const selectedTab = within(details).getByRole("tab", { name: "装卦" });
      selectedTab.focus();
      fireEvent.keyDown(selectedTab, { key: "ArrowRight" });
      expect(within(details).getByRole("tab", { name: "断诀" })).toHaveAttribute("aria-selected", "true");
      fireEvent.click(within(details).getByRole("tab", { name: "装卦" }));
      fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
      fireEvent.click(screen.getByRole("button", { name: "六爻判读" }));
      details = screen.getByRole("dialog", { name: "六爻判读" });
      expect(within(details).getByRole("tab", { name: "装卦" })).toHaveAttribute("aria-selected", "true");
      expect(within(details).getByRole("table", { name: "六爻装卦表" })).toBeVisible();
      fireEvent.keyDown(details, { key: "Escape" });
      expect(screen.queryByRole("dialog", { name: "六爻判读" })).toBeNull();
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
});
