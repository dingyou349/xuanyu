import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { ShuSuanOptionsPanel } from "../src/renderers/shusuan/ShuSuanOptionsPanel";
import { HeluoReferenceMain } from "../src/renderers/shusuan/HeluoReferenceView";

afterEach(() => {
  cleanup();
  localStorage.removeItem("xuanyu.shusuan.settings.v1");
  localStorage.removeItem("xuanyu.shusuan.bookmarks.v1");
});

const SAMPLE_SHAOZI_CHART = {
  kind: "shaozi",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
  result: {
    dateStr: "1990-01-01",
    timeStr: "12:00:00",
    ke: "初刻",
    pillars: [
      { key: "year", label: "年柱", ganzhi: "己巳" },
      { key: "month", label: "月柱", ganzhi: "丙子" },
      { key: "day", label: "日柱", ganzhi: "丙寅" },
      { key: "hour", label: "时柱", ganzhi: "甲午" },
    ],
    shaozi: {
      tiaowenId: "2771",
      collection: "丑集",
      guaName: "大畜",
      yearDigit: 2,
      monthDigit: 7,
      dayDigit: 7,
      hourDigit: 1,
      tiaowenText: "清风明月照庭前，自得安闲乐晚年",
    },
    full: { base_number: 34, key: { 名稱: "震 泰爻", 說明: "钥匙解析内容" } },
    sections: [{ title: "条文", rows: [{ label: "基础条文", value: "清风明月照庭前，自得安闲乐晚年" }] }],
  },
};

describe("数算全维度升级重构专项验证", () => {
  it("支持九派图谱导览弹窗搜索并一键切换门派与正传子派", async () => {
    const onSelectSchool = vi.fn();
    render(<ShuSuanBoard chart={SAMPLE_SHAOZI_CHART} onSelectSchool={onSelectSchool} />);

    fireEvent.click(screen.getByRole("button", { name: "数算九派导览" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("数算九派图谱导览");

    const searchInput = within(dialog).getByRole("searchbox", { name: "搜索数算门派" });
    fireEvent.change(searchInput, { target: { value: "铁算心易" } });
    const xinyiCard = within(dialog).getByRole("button", { name: /铁算心易/ });
    fireEvent.click(xinyiCard);

    expect(onSelectSchool).toHaveBeenCalledWith("zhengchuan");
    expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("铁算心易");
  });

  it("宋刻诗笺支持摘录持久化并在筛选栏与右栏摘录页签实时同步", () => {
    render(<ShuSuanBoard chart={SAMPLE_SHAOZI_CHART} />);
    const board = screen.getByLabelText("邵子神数盘面");
    const bookmarkBtn = within(board).getByRole("button", { name: "摘录 本命条文" });
    expect(bookmarkBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(bookmarkBtn);
    expect(within(board).getByRole("button", { name: "取消摘录 本命条文" })).toHaveAttribute("aria-pressed", "true");

    const info = screen.getByLabelText("数算信息");
    const bookmarkTab = within(info).getByRole("tab", { name: "摘录 1" });
    fireEvent.click(bookmarkTab);
    expect(info).toHaveTextContent("清风明月照庭前");

    const persisted = JSON.parse(localStorage.getItem("xuanyu.shusuan.bookmarks.v1") || "{}");
    expect(Object.values(persisted).flat().length).toBe(1);
  });

  it("邵子与北极舞台顶部考刻刻度条点击即触发重算，心易支持刻宫直点切换", () => {
    const onRecalculate = vi.fn();
    render(<ShuSuanBoard chart={SAMPLE_SHAOZI_CHART} onRecalculate={onRecalculate} />);

    const keBar = screen.getByRole("region", { name: "邵子考刻 · 逐刻试算" });
    fireEvent.click(within(keBar).getByRole("button", { name: "正二刻" }));
    expect(onRecalculate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        technique: "shaozi",
        ke: "正二刻",
        options: expect.objectContaining({ ke: "正二刻" }),
      }),
    );
  });

  it("铁板十二宫与南极宫部不再硬截断前 6 条，支持全量展开、关键词检索与仅看摘录", () => {
    const twelvePalaces = Array.from({ length: 12 }, (_, idx) => ({
      label: `第${idx + 1}宫`,
      value: `子｜${1000 + idx}｜宫位测试诗句第${idx + 1}条`,
    }));
    const tiebanChart = {
      kind: "tieban",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      result: {
        dateStr: "1990-01-01",
        timeStr: "12:00:00",
        tieban: { method: "kunji", methodLabel: "扣入法" },
        sections: [
          { title: "神数号码", rows: [{ label: "铁板号码", value: 1888 }] },
          { title: "十二宫条文", rows: twelvePalaces },
          { title: "大运", rows: [{ label: "30岁", value: "条文 1865｜庚辰" }] },
        ],
      },
    };
    render(<ShuSuanBoard chart={tiebanChart} />);
    const region = screen.getByRole("region", { name: "宫位条文" });
    expect(region).toHaveTextContent("宫位测试诗句第12条");
    expect(region).toHaveTextContent("显示 12 / 12 条");

    const filterInput = within(region).getByRole("searchbox", { name: "筛选条文" });
    fireEvent.change(filterInput, { target: { value: "1011" } });
    expect(region).toHaveTextContent("宫位测试诗句第12条");
    expect(region).toHaveTextContent("显示 1 / 12 条");
  });

  it("河洛理数将先天卦与后天卦置于大限与起卦详情之前", () => {
    const fakeNative: any = {
      analysisStatus: "verified",
      reading: {
        gender: "男",
        tian: 28,
        tianGua: "坎",
        di: 32,
        diGua: "艮",
        xian: { name: "水山蹇", yuan: 2, lines: [0, 0, 1, 0, 1, 0] },
        hou: { name: "泽山咸", yuan: 5, lines: [0, 0, 1, 1, 1, 0] },
      },
      daYun: { all: [{ ageStart: 1, ageEnd: 6, gua: "水山蹇", pos: 2, yang: false, lines: [0, 0, 1, 0, 1, 0] }] },
      selected: { selection: { segmentIndex: 0 }, years: [], months: [], days: [] },
      texts: { segment: null, year: null, month: null, day: null },
      judgement: { extras: {}, jiNian: {}, mingGe: {}, shiJi: {}, judge: {} },
    };
    render(
      <HeluoReferenceMain
        native={fakeNative}
        busy={false}
        error=""
        showDays={false}
        onRetry={vi.fn()}
        onSegment={vi.fn()}
        onYear={vi.fn()}
        onMonth={vi.fn()}
        onDay={vi.fn()}
      />,
    );
    const xian = screen.getByLabelText("先天卦（本命）");
    const period = screen.getByText("大限（岁运）");
    const detailSummary = screen.getByText(/起卦详情（/);
    expect(Boolean(xian.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(period.compareDocumentPosition(detailSummary) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it("两段式参数面板展示进阶折叠分组与非默认调整计数徽标", () => {
    render(
      <ShuSuanOptionsPanel
        activeSchool="tieban"
        gender="male"
        setGender={vi.fn()}
        tiebanSchool="北派(中州)"
        tiebanTwinFen="上分"
        tiebanGuofang={true}
      />,
    );
    expect(screen.getByText("进阶校刻与古法细调")).toBeInTheDocument();
    expect(screen.getByLabelText("已调整 3 项")).toHaveTextContent("已调 3 项");
  });
});
