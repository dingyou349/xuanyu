import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengPickWheel } from "../src/renderers/qizheng/QiZhengPickWheel";
import { QiZhengVerticalWheel } from "../src/renderers/qizheng/QiZhengVerticalWheel";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import type { ZiWeiChartData, ZiWeiHouseData } from "../src/renderers/ziwei/ziweiConstants";
import { XuanShiMicro } from "../src/xuanshi/XuanShiMicro";
import * as dataService from "../src/xuanshi/dataService";

afterEach(() => {
  vi.restoreAllMocks();
});

const qzChart = { objects: [{ id: "Sun", lon: 12, su28: "角", name: "日" }] };

const astroChart = {
  result: {
    chart: {
      objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 130 }],
      houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })),
    },
    aspects: {},
  },
};

function createZiWeiProps() {
  const house: ZiWeiHouseData = {
    name: "命宫",
    ganzi: "甲寅",
    phase: "长生",
    isLife: true,
    isBody: false,
    direction: [2, 11],
    smallDirection: [1],
    starsMain: [{ name: "紫微", starlight: "庙" }],
    starsAssist: [],
    starsEvil: [],
    starsOthersGood: [],
    starsOthersBad: [],
    starsSmall: [],
  };
  const houseByZi = new Map<number, ZiWeiHouseData>();
  for (let i = 0; i < 12; i++) houseByZi.set(i, { ...house, isLife: i === 2 });
  const chartData = { chartType: 0 } as unknown as ZiWeiChartData;
  return {
    chartData,
    houseByZi,
    selectedZi: 2,
    onSelectZi: vi.fn(),
    selectedLimitIdx: null,
    sangheDuiGong: { dui: 8, san1: 6, san2: 10 },
    centerPos: { x: 100, y: 100 },
    duiPos: { x: 200, y: 200 },
    san1Pos: { x: 150, y: 50 },
    san2Pos: { x: 50, y: 150 },
    birthYearGan: "甲",
    getStarHuaBadges: () => [],
    showTips: true,
  };
}

describe("Touch tap tooltips & outside dismiss (#30)", () => {
  it.each([
    ["七政原盘", () => <QiZhengClassicWheel rootValue={{ chart: qzChart }} />, ".classic-su28-grid > g"],
    ["果老星宗", () => <QiZhengMoiraWheel rootValue={{ chart: qzChart }} chart={qzChart} />, ".moira-hover-zone"],
    ["拣星", () => <QiZhengPickWheel rootValue={{ chart: qzChart }} />, ".moira-hover-zone"],
    ["竖盘", () => <QiZhengVerticalWheel pan={{}} rootValue={{ chart: qzChart }} />, ".qizheng-wheel-mansion-ring > g"],
  ])("%s 支持点击弹出提示并点空白或 Esc 关闭", (_label, renderWheel, selector) => {
    const { container } = render(renderWheel());
    const trigger = container.querySelector(selector);
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger!, { clientX: 120, clientY: 140 });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.click(trigger!, { clientX: 120, clientY: 140 });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("紫微斗数星曜支持点击弹出释义，点空白与 Esc 关闭", () => {
    const { container } = render(<ZiWeiGridMatrix {...createZiWeiProps()} />);
    const star = container.querySelector(".star-col.main-star")!;
    fireEvent.click(star, { clientX: 180, clientY: 220 });
    expect(screen.getByRole("tooltip", { name: "紫微星曜详细信息" })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.click(star, { clientX: 180, clientY: 220 });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("占星轮盘在无详情面板拦截时支持点行星出浮层并点空白关闭", () => {
    const { container } = render(<AstroWheel chartData={astroChart} />);
    const planet = container.querySelector('[data-natal-point="Sun"]')!;
    fireEvent.click(planet, { clientX: 160, clientY: 160 });
    expect(screen.getByRole("tooltip")).toHaveTextContent("太阳");

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("玄史微年表支持点事件行显示微浮层并点空白或 Esc 关闭", async () => {
    vi.spyOn(dataService, "fetchMicrochronology").mockResolvedValue({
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
          interpretation: "宋建隆二年十一月癸未，月亮近距离掩犯岁星。",
          modern_date_disp: "962年1月2日",
        },
      ],
      summary: {
        by_history: [["宋史", 1]],
        by_omen: [["月犯", 1]],
        by_decade: [[960, 1]],
        decade_omens: { "960": { "月犯": 1 } },
        total: 1,
        with_year: 1,
      },
    } as any);

    const { container } = render(<XuanShiMicro />);
    const row = await waitFor(() => {
      const el = container.querySelector(".xuanshi-evrow");
      if (!el) throw new Error("row not mounted");
      return el;
    });

    fireEvent.click(row);
    expect(screen.getByRole("tooltip")).toHaveTextContent("建隆二年十一月癸未");

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.click(row);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
