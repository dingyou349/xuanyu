import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuRenNativeBoard } from "../src/renderers/liureng/LiuRenNativeBoard";
import { QiMenSettingsSidebar } from "../src/renderers/qimen/QiMenSettingsSidebar";
import { QiMenLensSidebar } from "../src/renderers/qimen/QiMenLensSidebar";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { computeLiurenCase } from "../src/platform/liureng/compute";
import { PALACES_LUOSHU } from "../src/renderers/qimen/qimenConstants";
import type { PalaceEvaluation } from "../src/renderers/qimen/qimenEvaluator";

/**
 * 六爻 / 六壬 / 奇门三技法工作台的专项响应式契约。
 *
 * 只断言：
 * - 关键布局容器与折叠开关真实存在（details/summary、作用域 class）；
 * - 折叠后真实字段仍在 DOM（可展开，不删数据入口）；
 * - 展示值与同一输入下的引擎真值一致，不出现示例盘/伪造空态；
 * - 三套样式文件包含 375/768/1440 断点策略并使用 --xy-* 令牌。
 */

const LIUYAO_CSS = fs.readFileSync(path.resolve(__dirname, "../src/renderers/liuyao/liuyao-workspace.css"), "utf8");
const LIUREN_CSS = fs.readFileSync(path.resolve(__dirname, "../src/renderers/liureng/liuren-workspace.css"), "utf8");
const PAGES_CSS = fs.readFileSync(path.resolve(__dirname, "../src/styles/v2/pages.css"), "utf8");

/** 统一模拟视口：仅识别 hook 使用的 min-width 查询。 */
function stubViewport(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const match = /min-width:\s*(\d+)px/.exec(query);
    const min = match ? Number(match[1]) : 0;
    return {
      matches: width >= min,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const LIUYAO_CHART = {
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

const LIUREN_CHART = { kind: "liureng-gods", params: { date: "2026-10-17", time: "12:00:00" } };

describe("六爻工作台 · 折叠与断点", () => {
  it("手机默认收起「流派与设置」，桌面默认展开；真实字段始终在 DOM 中", async () => {
    stubViewport(375);
    const view = render(<LiuYaoNativeBoard chart={LIUYAO_CHART} />);
    const fold = await screen.findByTestId("liuyao-settings-fold");
    expect(fold.tagName).toBe("DETAILS");
    expect((fold as HTMLDetailsElement).open).toBe(false);
    expect(within(fold).getByText("流派与设置")).toBeTruthy();
    // 折叠内容仍挂载：展开后即可操作，不因移动端而删入口。
    expect(within(fold).getByLabelText("六爻流派预设")).toBeTruthy();
    expect(within(fold).getByLabelText("六爻占测事项")).toBeTruthy();
    expect(within(fold).getByLabelText("六爻启用神煞")).toBeTruthy();
    view.unmount();

    stubViewport(1440);
    render(<LiuYaoNativeBoard chart={LIUYAO_CHART} />);
    const desktopFold = await screen.findByTestId("liuyao-settings-fold");
    expect((desktopFold as HTMLDetailsElement).open).toBe(true);
  });

  it("移动端只展示引擎真值，不补造示例卦或替代盘", async () => {
    stubViewport(375);
    const computed = computeLiuyaoCase({
      date: "2026-10-17",
      time: "12:00:00",
      castMode: "manual",
      lines: "1,1,1,0,0,0",
      moving: "2",
    });
    expect(computed.ok).toBe(true);
    render(<LiuYaoNativeBoard chart={LIUYAO_CHART} />);
    const board = await screen.findByTestId("liuyao-hexagram-board");
    expect(board.textContent).toContain(computed.cast?.guaName || "");
    expect(board.textContent).not.toMatch(/示例|模拟盘|假数据/);
  });

  it("样式包含平板两栏、手机 44px 触控与 --xy-* 令牌", () => {
    expect(LIUYAO_CSS).toMatch(/@media \(min-width: 768px\) and \(max-width: 1023px\)/);
    expect(LIUYAO_CSS).toMatch(/"stage rail"\s+"deck deck"/);
    expect(LIUYAO_CSS).toMatch(/min-height:\s*44px/);
    expect(LIUYAO_CSS).toContain("var(--xy-");
    expect(LIUYAO_CSS).toContain(".xy-liuyao-settings-summary");
  });
});

describe("六壬工作台 · 折叠与断点", () => {
  it("手机收起起课设置与神煞辅助区，桌面默认展开；右侧八面板仍齐全", async () => {
    stubViewport(375);
    const view = render(<LiuRenNativeBoard chart={LIUREN_CHART} />);
    const workspace = await screen.findByTestId("liuren-workspace");
    expect(workspace.className).toContain("xy-liuren");
    expect(workspace.getAttribute("data-layout")).toBe("narrow");

    const options = screen.getByTestId("liuren-options-fold");
    expect(options.tagName).toBe("DETAILS");
    expect((options as HTMLDetailsElement).open).toBe(false);
    // 折叠后五个真实设置入口仍在 DOM，可展开操作。
    ["六壬贵人法", "六壬昼夜", "六壬月将法", "六壬阴阳归属"].forEach((label) => {
      expect(within(options).getByLabelText(label)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("tab", { name: "概览" }));
    const shensha = screen.getByTestId("liuren-shensha-fold");
    expect(shensha.tagName).toBe("DETAILS");
    expect((shensha as HTMLDetailsElement).open).toBe(false);
    expect(within(shensha).getByText("常用神煞")).toBeTruthy();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "格局",
      "信息",
      "毕法",
      "参考",
      "概览",
      "占断",
      "取象",
      "七政",
    ]);
    view.unmount();

    stubViewport(1440);
    render(<LiuRenNativeBoard chart={LIUREN_CHART} />);
    expect((screen.getByTestId("liuren-options-fold") as HTMLDetailsElement).open).toBe(true);
  });

  it("盘面字段来自同一输入下的六壬引擎结果", async () => {
    stubViewport(375);
    const expected = computeLiurenCase({ date: "2026-10-17", time: "12:00:00", guirengType: 2, diurnal: "auto" });
    expect(expected.ok).toBe(true);
    render(<LiuRenNativeBoard chart={LIUREN_CHART} />);
    const pan = await screen.findByRole("table", { name: "六壬天地盘" });
    expect(pan.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(document.body.textContent).toContain(expected.layout.guizi);
    expect(document.body.textContent).toContain(expected.sanChuan.cuang.join(" / "));
    expect(document.body.textContent).not.toMatch(/示例盘|模拟起课|假数据/);
  });

  it("样式包含平板两栏、桌面 sticky 侧栏、手机 44px 与 --xy-* 令牌", () => {
    expect(LIUREN_CSS).toMatch(/@media \(min-width: 768px\)/);
    expect(LIUREN_CSS).toMatch(/grid-template-areas:\s*"main deck";/);
    expect(LIUREN_CSS).not.toContain("xy-liuren-json");
    expect(LIUREN_CSS).toMatch(/position:\s*sticky/);
    expect(LIUREN_CSS).toMatch(/min-height:\s*44px/);
    expect(LIUREN_CSS).toContain("var(--xy-");
    expect(LIUREN_CSS).toContain(".xy-liuren-options-summary");
  });
});

const QIMEN_EVALUATIONS: PalaceEvaluation[] = PALACES_LUOSHU.map((pm) => ({
  pm,
  pKey: pm.key,
  tian: "戊",
  di: "己",
  men: "休门",
  xing: "天蓬",
  shen: "值符",
  isZF: false,
  isZS: false,
  isKong: false,
  isMa: false,
  jiXing: false,
  ruMu: false,
  menPo: false,
  interaction: null,
}));

function renderQimenSettings() {
  return render(
    <QiMenSettingsSidebar
      chartParams={{ date: "2026-10-17", time: "12:00:00", options: {} }}
      chartResult={{}}
      onRecalculate={() => {}}
      onSave={() => {}}
    />,
  );
}

describe("奇门工作台 · 折叠与断点", () => {
  // 「奇门全模式案例库（本机）」折叠块已按用户要求整块移除（连功能删除），
  // 原「手机默认收起 / 桌面默认展开」用例随之失效。改为守住「它确实没了 + 起盘/保存仍可达」。
  it("案例库折叠块已移除；起盘 / 保存入口在窄屏与宽屏都可达", () => {
    stubViewport(375);
    const view = renderQimenSettings();
    expect(screen.queryByTestId("qimen-archive-fold")).toBeNull();
    expect(screen.getByRole("button", { name: "起盘" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
    view.unmount();

    stubViewport(1440);
    renderQimenSettings();
    expect(screen.queryByTestId("qimen-archive-fold")).toBeNull();
    expect(screen.getByRole("button", { name: "起盘" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
  });

  it("信息透镜五个真实页签使用作用域 class，空盘显式未取数而不编造", () => {
    stubViewport(375);
    render(
      <QiMenLensSidebar
        globalPatterns={[]}
        activeEvaluation={QIMEN_EVALUATIONS[0]}
        palaceEvaluations={QIMEN_EVALUATIONS}
        setSelectedPalace={() => {}}
        chartParams={{}}
        chartResult={{}}
        selected={{}}
      />,
    );
    const lens = document.querySelector(".xy-qimen-lens");
    expect(lens).toBeTruthy();
    const tablist = document.querySelector(".qimen-lens-tabs");
    expect(tablist).toBeTruthy();
    expect(tablist?.querySelectorAll("button")).toHaveLength(5);
    // 无盘时如实显示缺省占位（—），不生成示例盘/模拟数据。
    expect(lens?.textContent).toContain("—");
    expect(lens?.textContent).not.toMatch(/示例盘|模拟盘|假数据/);
  });

  it("pages.css 只在奇门作用域内追加断点：桌面三栏、平板两栏、手机单列", () => {
    const start = PAGES_CSS.indexOf("奇门遁甲工作台 · 专项响应式");
    expect(start).toBeGreaterThan(-1);
    const qimenCss = PAGES_CSS.slice(start);
    expect(qimenCss).toContain(".qimen-nine-palace-suite");
    expect(qimenCss).toMatch(/@media \(min-width: 768px\) and \(max-width: 1280px\)/);
    expect(qimenCss).toMatch(/grid-template-areas:\s*"qimen-board qimen-lens"/);
    expect(qimenCss).toMatch(/grid-template-areas:\s*\n\s*"qimen-board"\s*\n\s*"qimen-lens"/);
    expect(qimenCss).toMatch(/min-height:\s*44px/);
    expect(qimenCss).toContain("var(--xy-");
    expect(qimenCss).toContain(".xy-qimen-archive");
    // 不新增第二套主题变量：奇门规则只消费已有 --xy-* / --horosa-* 令牌。
    expect(qimenCss).not.toMatch(/--qimen-(?:bg|surface|accent|text)\s*:/);
  });
});
