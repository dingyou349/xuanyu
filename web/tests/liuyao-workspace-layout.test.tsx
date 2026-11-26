import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";

/**
 * 六爻「原版三栏 / 平板长卷」布局契约；手机抽屉另有交互测试。
 *
 * 断言只落在真实引擎数据与结构化 DOM 上：
 * - 盘面六爻的阴阳、动爻、六亲、地支必须与同一输入下 computeLiuyaoCase 的结果一致；
 * - 未起卦时盘面显式「未取数」，不出现任何替代卦；
 * - 桌面只挂当前甲板页，平板按原版 6 个 TabPane 顺序展开长卷，且盘面在长卷之前。
 */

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("六爻工作台 · 桌面三栏", () => {
  it("桌面按 起卦参数 / 卦盘 / 信息甲板 三栏组织，且页面 DOM 以盘面优先", async () => {
    stubViewport(true);
    render(<LiuYaoNativeBoard chart={CHART} />);

    const workspace = await screen.findByTestId("liuyao-workspace");
    expect(workspace.getAttribute("data-layout")).toBe("desktop");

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

    // 移动端也复用同一 DOM：卦盘 → 甲板 → 起卦参数；桌面靠 CSS grid-area 重排为左中右。
    expect(follows(stage, deck)).toBe(true);
    expect(follows(deck, rail)).toBe(true);
  });

  it("水山蹇三爻动按参考端显示四张六爻盘，逐爻与引擎一致", async () => {
    stubViewport(true);
    const computed = computeLiuyaoCase(SAME_INPUT);
    expect(computed.ok).toBe(true);
    render(<LiuYaoNativeBoard chart={{ ...CHART, params: { ...CHART.params, ...SAME_INPUT } }} />);

    const board = await screen.findByTestId("liuyao-hexagram-board");
    const cards = within(board).getAllByRole("article");
    expect(cards.map(card => card.getAttribute("aria-label"))).toEqual([
      "本卦 水山蹇", "之卦 水地比", "伏神 兑为泽", "互卦 火水未济",
    ]);

    const { bian, fu, hu } = computed.analysis.related;
    [computed.analysis, bian, fu, hu].forEach((analysis, index) => {
      const rows = within(cards[index]).getAllByRole("listitem");
      expect(rows).toHaveLength(6);
      for (const row of rows) {
        const pos = Number(row.getAttribute("data-pos"));
        const yao = analysis.yaos.find((item: any) => item.pos === pos);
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
    render(
      <LiuYaoNativeBoard
        chart={{ kind: "guazhan", params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0" } }}
      />,
    );
    await screen.findByTestId("liuyao-hex-ben");
    expect(screen.queryByTestId("liuyao-hex-bian")).toBeNull();
    expect(screen.getByTestId("liuyao-hex-fu")).toBeVisible();
    expect(screen.getByTestId("liuyao-hex-hu")).toBeVisible();
    const fixed = screen.getByTestId("liuyao-hex-static");
    expect(fixed.textContent).toContain("无变卦");
    expect(fixed.textContent).toContain("不另造变卦");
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

describe("六爻工作台 · 平板长卷", () => {
  it("平板卦盘优先，随后按原版页签顺序展开 6 个分区，页签横向滚动", async () => {
    stubViewport(false);
    render(<LiuYaoNativeBoard chart={CHART} />);

    const workspace = await screen.findByTestId("liuyao-workspace");
    expect(workspace.getAttribute("data-layout")).toBe("mobile");

    const stage = screen.getByTestId("liuyao-stage");
    const deck = screen.getByTestId("liuyao-deck");
    const rail = screen.getByTestId("liuyao-rail");
    expect(follows(stage, deck)).toBe(true);
    expect(follows(deck, rail)).toBe(true);

    // 长卷：六个原版 TabPane 全部挂载，顺序与原版一致。
    const order = ["overview", "zhuang", "duanjue", "zhanlei", "ref", "gua"];
    const panels = Array.from(document.querySelectorAll('[data-testid^="liuyao-panel-"]'));
    expect(panels.map((el) => el.getAttribute("data-testid"))).toEqual(order.map((key) => `liuyao-panel-${key}`));
    expect(panels.every((panel) => panel.tagName === "SECTION")).toBe(true);

    // 长卷分区导航保持原名同序，六个分区都可见，横向滚动仅发生在导航内。
    const tablist = screen.getByRole("navigation", { name: "六爻分区导航" });
    expect(Array.from(tablist.querySelectorAll('button')).map((el) => el.textContent)).toEqual([
      "概览",
      "装卦",
      "断诀",
      "占类",
      "参考",
      "卦辞",
    ]);
    expect(tablist.className).toContain("xy-liuyao-tabs");
  });

  it("平板点页签只切换高亮/滚动目标，不隐藏其他分区（长卷内容始终可达）", async () => {
    stubViewport(false);
    render(<LiuYaoNativeBoard chart={CHART} />);
    await screen.findByTestId("liuyao-workspace");

    const navigation = screen.getByRole("navigation", { name: "六爻分区导航" });
    const refTab = within(navigation).getByRole("button", { name: "参考" });
    fireEvent.click(refTab);
    expect(refTab.getAttribute("aria-current")).toBe("location");
    expect(within(navigation).getByRole("button", { name: "概览" }).hasAttribute("aria-current")).toBe(false);
    expect(document.getElementById(refTab.getAttribute("aria-controls")!)?.getAttribute("data-testid")).toBe("liuyao-panel-ref");
    ["overview", "zhuang", "duanjue", "zhanlei", "ref", "gua"].forEach((key) => {
      expect(screen.getByTestId(`liuyao-panel-${key}`)).toBeTruthy();
    });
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
    expect(board.textContent).toMatch(/卦盘未取数/);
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
