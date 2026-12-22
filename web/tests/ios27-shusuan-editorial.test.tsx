import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ShuSuanEditorialMasthead } from "../src/renderers/shusuan/ShuSuanEditorialMasthead";
import { ShuSuanVerseCard } from "../src/renderers/shusuan/ShuSuanVerseCard";
import { ShuSuanBookmarksProvider } from "../src/renderers/shusuan/shusuanBookmarks";
import { ShuSuanKeCalibrationBar } from "../src/renderers/shusuan/ShuSuanKeCalibrationBar";
import { ShuSuanSchoolBar } from "../src/renderers/shusuan/ShuSuanSchoolBar";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { Tabs } from "../src/components/ui/tabs";

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];

function readRepoFile(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error(`找不到仓库内文件: ${rel}`);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem("xuanyu.shusuan.bookmarks.v1");
  localStorage.removeItem("xuanyu.shusuan.settings.v1");
});

describe("iOS 27 数算典藏读本与九派重塑契约", () => {
  it("shusuan-editorial.css 与 shusuan-ios27.css 满足设计令牌、预算、悬停隔离与降透明规范", () => {
    const editorialCss = readRepoFile("src/styles/modules/metaphysics/shusuan-editorial.css");
    expect(editorialCss.split(/\r?\n/).length).toBeLessThanOrEqual(450);
    expect(editorialCss).toContain("@layer components");
    expect(editorialCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(editorialCss).not.toContain("!important");
    expect(editorialCss).toContain("@media (hover: hover) and (pointer: fine)");
    expect(editorialCss).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(editorialCss).toContain(".shusuan-editorial-masthead");
    expect(editorialCss).toContain(".shusuan-pillar-ribbon");
    expect(editorialCss).toContain(".shusuan-verse-card.is-featured");

    const ios27Css = readRepoFile("src/styles/modules/metaphysics/shusuan-ios27.css");
    expect(ios27Css.split(/\r?\n/).length).toBeLessThanOrEqual(250);
    expect(ios27Css).toContain(".shusuan-ke-tick");
    expect(ios27Css).toContain(".shusuan-ke-vernier-row");
  });

  it("ShuSuanEditorialMasthead 渲染典藏标题、内联四柱带与非换行指标条", () => {
    render(
      <ShuSuanEditorialMasthead
        title="南极神数"
        badge="公历精算 · 年干阴"
        timestamp="1990-01-01 12:00:00"
        pillars={[
          { label: "年柱", value: "己巳" },
          { label: "月柱", value: "丙子" },
          { label: "日柱", value: "丙寅" },
          { label: "时柱", value: "甲午" },
        ]}
        metrics={[
          { label: "宫部", value: "巳部", accent: true },
          { label: "宿度", value: "1" },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "南极神数" })).toBeVisible();
    expect(screen.getByText("公历精算 · 年干阴")).toBeVisible();
    expect(screen.getByLabelText("四柱")).toHaveTextContent("己巳");
    expect(screen.getByLabelText("四柱")).toHaveTextContent("甲午");
    expect(screen.getByText("巳部")).toBeVisible();
  });

  it("ShuSuanVerseCard 支持主诗笺 featured 变体与静谧读本聚焦操作", () => {
    render(
      <ShuSuanBookmarksProvider scopeKey="test-editorial">
        <ShuSuanVerseCard
          variant="featured"
          schoolLabel="邵子神数"
          title="本命条文"
          code="2771"
          verse="清风明月照庭前，自得安闲乐晚年"
        />
        <ShuSuanVerseCard
          schoolLabel="南极神数"
          title="巳部"
          code="执斗"
          verse="花开逢春自生辉"
        />
      </ShuSuanBookmarksProvider>,
    );

    const featured = screen.getByText("清风明月照庭前，自得安闲乐晚年").closest("article")!;
    expect(featured).toHaveAttribute("data-variant", "featured");
    expect(within(featured).getByRole("button", { name: "摘录 本命条文" })).toHaveTextContent("摘录");

    const quiet = screen.getByText("花开逢春自生辉").closest("article")!;
    expect(quiet).toHaveAttribute("data-variant", "default");
    const quietBookmark = within(quiet).getByRole("button", { name: "摘录 巳部" });
    expect(quietBookmark).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(quietBookmark);
    expect(within(quiet).getByRole("button", { name: "取消摘录 巳部" })).toHaveAttribute("aria-pressed", "true");
    expect(within(quiet).getByRole("button", { name: "复制 巳部" })).toBeInTheDocument();
  });

  it("ShuSuanKeCalibrationBar 渲染精密游标刻度并支持上一刻/下一刻切换", () => {
    const onChange = vi.fn();
    render(
      <ShuSuanKeCalibrationBar
        title="邵子考刻 · 逐刻试算"
        value="正一刻"
        onChange={onChange}
      />,
    );

    const bar = screen.getByRole("region", { name: "邵子考刻 · 逐刻试算" });
    expect(within(bar).getByRole("button", { name: "正一刻" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(bar).getByRole("button", { name: "下一刻" }));
    expect(onChange).toHaveBeenLastCalledWith("正二刻");
    fireEvent.click(within(bar).getByRole("button", { name: "上一刻" }));
    expect(onChange).toHaveBeenLastCalledWith("正刻");
  });

  it("ShuSuanSchoolBar 在正传模式下渲染共享滑动分段切换，hideMobileSchoolBar 在移动端去除重复下拉框", () => {
    const onSub = vi.fn();
    render(
      <Tabs unstyled value="zhengchuan" orientation="horizontal">
        <ShuSuanSchoolBar
          activeSchool="zhengchuan"
          onSelectSchool={vi.fn()}
          zhengchuanSchool="tieban"
          onSelectZhengchuanSchool={onSub}
          compact={false}
        />
      </Tabs>,
    );

    const subGroup = screen.getByRole("group", { name: "神数正传流派切换" });
    fireEvent.click(within(subGroup).getByRole("button", { name: "大定正传" }));
    expect(onSub).toHaveBeenCalledWith("dading");

    cleanup();
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(
      <ShuSuanBoard
        hideMobileSchoolBar
        chart={{
          kind: "nanji",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
          result: {
            dateStr: "1990-01-01",
            timeStr: "12:00:00",
            nanji: { palaceSection: "巳部", modeLabel: "公历精算", fourPillars: { year: "己巳" } },
          },
        }}
      />,
    );
    expect(screen.queryByRole("combobox", { name: "数算技法" })).toBeNull();
  });

  it("跨门派异步切换期间保留旧盘面零闪空塌缩，并按顶轨顺序设置左右转场方向", () => {
    const nanjiChart = {
      kind: "nanji",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      result: {
        dateStr: "1990-01-01",
        timeStr: "12:00:00",
        nanji: {
          palaceSection: "巳部",
          modeLabel: "公历精算",
          fourPillars: { year: "己巳", month: "丙子", day: "丙寅", hour: "甲午", yearYinyang: "阴" },
          palaceEntries: [{ section: "巳部", code: "执斗", verse: "保留旧盘面不闪空" }],
        },
      },
    };
    const chunziChart = {
      kind: "chunzi",
      params: nanjiChart.params,
      result: {
        dateStr: "1990-01-01",
        timeStr: "12:00:00",
        chunzi: {
          genderLabel: "乾造",
          keModeLabel: "自动换算",
          keValueLabel: "3刻",
          lunarText: "腊月初五",
          pillars: [{ key: "year", label: "年柱", ganzhi: "己巳" }],
          verses: [{ code: "毕龙6巳", category: "毕", verse: "新盘就绪后丝滑切入" }],
        },
      },
    };

    const onSelectSchool = vi.fn();
    const onRecalculate = vi.fn();
    const { rerender } = render(
      <ShuSuanBoard
        chart={nanjiChart}
        onSelectSchool={onSelectSchool}
        onRecalculate={onRecalculate}
        calculating={false}
      />,
    );

    // Click rightwards: 南极神数 -> 蠢子数
    fireEvent.click(screen.getByRole("tab", { name: "蠢子数" }));
    expect(onSelectSchool).toHaveBeenCalledWith("chunzi");
    // Tab immediately selected, while previous populated board stays intact (zero empty-state flash!)
    expect(screen.getByRole("tab", { name: "蠢子数" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("南极神数盘面")).toBeVisible();
    expect(screen.getByText("保留旧盘面不闪空")).toBeVisible();
    expect(screen.queryByText(/当前盘未取得蠢子数结果/)).toBeNull();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(document.querySelector(".shusuan-stage-motion-shell")).toHaveAttribute("data-shusuan-switching", "true");
    expect(document.querySelector(".shusuan-stage-motion-shell")).toHaveAttribute("data-shusuan-dir", "forward");

    // Host delivers new chart -> smooth switch completes
    rerender(
      <ShuSuanBoard
        chart={chunziChart}
        onSelectSchool={onSelectSchool}
        onRecalculate={onRecalculate}
        calculating={false}
      />,
    );
    expect(screen.getByLabelText("蠢子数盘面")).toBeVisible();
    expect(screen.getByText("新盘就绪后丝滑切入")).toBeVisible();
    expect(document.querySelector(".shusuan-stage-motion-shell")).not.toHaveAttribute("data-shusuan-switching");

    // Click leftwards: 蠢子数 -> 邵子神数 -> backward direction
    fireEvent.click(screen.getByRole("tab", { name: "邵子神数" }));
    expect(document.querySelector(".shusuan-stage-motion-shell")).toHaveAttribute("data-shusuan-dir", "backward");
  });

  it("东方结果路由对数算切盘启用缓存复用，避免重复切换白算抖动", () => {
    const eastern = readRepoFile("src/results/EasternModuleResults.tsx");
    expect(eastern).toContain("allowCache: true");
    const calcHook = readRepoFile("src/hooks/useTechniqueCalculation.ts");
    expect(calcHook).toContain("sameShuSuanFamily");
  });
});
