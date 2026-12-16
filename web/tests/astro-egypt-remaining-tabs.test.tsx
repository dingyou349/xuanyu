import { beforeEach, describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { AstroEgyptDecanPanel } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";
import oracle from "./fixtures/astro-egypt-original-source-oracle.json";

/**
 * 埃及页剩余页签（对照components/astro/AstroEgypt.js 的 13 个 TabPane）。
 *
 * 断言全部对照 web/tests/fixtures/astro-egypt-original-source-oracle.json —— 该 fixture 由
 * scripts/generate-egypt-astro-oracle.cjs 用 esbuild 直执行**未改动的模块**冻结，
 * 不是手抄期望值。数字（共升星命中数）直接取自 fixture 内对应经纬度/年代的冻结结果。
 */
const tabChart: any = {
  kind: "astrology",
  name: "埃及页签测试盘",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "test-core",
  calculatedAt: "2026-10-18T00:00:00.000Z",
  result: { chart: {
    objects: [
      { id: "Sun", lon: 15 },
      { id: "Moon", lon: 90 },
      { id: "Mars", lon: 359, degreeQuality: "B", monomoiria: "Mars", darijan: "Venus", pitted: true },
    ],
    angles: [{ id: "Asc", lon: 99 }, { id: "MC", lon: 269 }],
    date: { jd: 2447892.5, utcoffset: { value: 8 } },
    geo: { lat: 31.2, lon: 121.5 },
  } },
};

/** 冻结 fixture 里某一 (lon, orb) 的共升星命中条数（lat 31.2 / year 1990）。 */
function frozenParanCount(lon: number, orb: number): number {
  const hit = (oracle.cases as any[]).find(
    (c) => c.module === "parans" && c.fn === "paransForDegree"
      && c.args[0] === lon && c.args[1] === 31.2 && c.args[2] === 1990 && c.args[3] === orb,
  );
  if (!hit) throw new Error(`fixture 缺 (lon=${lon}, orb=${orb}) 冻结用例`);
  return hit.expected.length;
}
const PANEL_POINTS = [99, 15, 90, 269, 359];

beforeEach(() => { try { window.localStorage.clear(); } catch { /* 隔离：流派口径不跨用例残留 */ } });

function openTab(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

describe("埃及页签导航：与AstroEgypt 13 个 TabPane 对齐", () => {
  it("页内页签齐全（原版标签与顺序），默认停在旬名录", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    const panel = screen.getByLabelText("埃及占星三十六旬");
    expect(within(panel).getAllByRole("tab").map((t) => t.textContent?.trim())).toEqual([
      "旬名录", "旬塔罗", "护符", "度数细分", "星钟", "共升星", "数字占",
      "吉凶日", "星名", "民用历", "众神", "占星地理", "设置",
    ]);
    // 默认旬名录：三十六旬环 + 36 旬全名录 + 本命落旬。
    expect(screen.getByLabelText("三十六旬环")).toBeTruthy();
    expect(screen.getByLabelText("埃及36旬全名录")).toBeTruthy();
    expect(screen.getByLabelText("埃及本命星体落旬表")).toBeTruthy();
  });

  it("页首「当前上升旬」卡逐字段对齐原版（旬序/座/范围/旬主/旬名/塔罗/身体部位）", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    const card = screen.getByLabelText("当前上升旬");
    expect(card.textContent).toContain("第 10 旬");
    expect(card.textContent).toContain("巨蟹1(90–100°)");
    expect(card.textContent).toContain("旬名 Sepṭet");
    expect(card.textContent).toContain("塔罗 圣杯2「爱 Love」");
    expect(card.textContent).toContain("身体部位 胸/乳/胃(上段)");
  });

  it("三十六旬环：36 格，每格旬序/座 glyph/旬主 glyph；上升所在旬高亮", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    const ring = screen.getByLabelText("三十六旬环");
    // 36 旬各一格（最内层带 title 的格子）。
    expect(ring.querySelectorAll("[title]")).toHaveLength(36);
    const rising = ring.querySelector("[data-asc]");
    expect(rising?.querySelector('[data-zodiac-sign="Cancer"]')).toBeInTheDocument();
    expect(rising?.querySelector('[data-planet-id="Venus"]')).toBeInTheDocument(); // 上升旬（第10旬）旬主 Venus bespoke glyph
  });
});

describe("E4 星钟 / E7 数字占 / E2 民用历 各自独立页签", () => {
  it("星钟页：36×12 网格与上升旬蓝格", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("星钟");
    expect(within(screen.getByRole("table", { name: "36旬夜12时星钟表" })).getAllByRole("row")).toHaveLength(37);
  });
  it("数字占页：希腊字母表与 Petosiris 判读结果", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("数字占");
    expect(screen.getByLabelText("埃及数字占结果")).toBeTruthy();
    expect(screen.getByLabelText("希腊字母数值表")).toBeTruthy();
  });
  it("民用历页：本盘埃及历 + 三季十二月结构表", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("民用历");
    expect(screen.getByText(/本盘埃及历/)).toBeTruthy();
    expect(within(screen.getByLabelText("埃及民用历月份表")).getAllByRole("row")).toHaveLength(13);
  });
});

describe("E5 旬塔罗页签（36 旬 × 花色/点数/牌题/含义）", () => {
  it("整表来自36 旬双射，含花色元素、牌题与含义，并列出本盘命中", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("旬塔罗");
    const table = within(screen.getByLabelText("埃及旬星塔罗表"));
    expect(table.getAllByRole("row")).toHaveLength(37);
    expect(table.getByText("权杖2(火)")).toBeTruthy();
    expect(table.getByText("支配 Dominion")).toBeTruthy();
    expect(table.getByText("开创、意志、掌控")).toBeTruthy();
    // 本盘列：Asc=第10旬、Sun=第2旬、Moon=第10旬、Mars=第36旬、MC=第27旬（按黄道序锚定）。
    const rows = table.getAllByRole("row");
    expect(rows[10].textContent).toContain("上升");
    expect(rows[10].textContent).toContain("月亮");
    expect(rows[1].textContent).not.toContain("上升");
  });
});

describe("E6 护符页签（本盘择时 + 36 旬象与用 + 黄道外星座效验）", () => {
  it("择时取「上升正当旬」与「月行至旬」两条本盘可判者，秘名/部位/所御同源", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("护符");
    const timing = screen.getByLabelText("埃及护符择时").textContent || "";
    expect(timing).toContain("上升正当第 10 旬");
    expect(timing).toContain("Sotheir");
    expect(timing).toContain("胸/乳/胃(上段)");
    expect(timing).toContain("月行第 10 旬");
    expect(timing).toContain("上升与月同落一旬");
  });
  it("36 旬象与所主逐条陈列，原文未给所主者不代补（留空待核）", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("护符");
    const grid = screen.getByLabelText("埃及三十六旬象与用");
    expect(grid.textContent).toContain("一黑肤男子挺立");
    expect(grid.textContent).toContain("主胆气、刚毅、志高");
    // taurusI 原文只给象、未给所主 → 照实留空。
    expect(grid.textContent).toContain("（原文未给）");
  });
  it("黄道外星座之效验单列（非旬像），逐条照原文", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("护符");
    const extra = screen.getByLabelText("埃及黄道外星座之效验");
    expect(within(extra).getAllByRole("row")).toHaveLength(13);
    expect(extra.textContent).toContain("飞马");
    expect(extra.textContent).toContain("御马疾,护骑者于战阵。");
  });
});

describe("E10 度数细分页签（只读回显后端已算的古典度级字段）", () => {
  it("有度级数据时按点开出：所落旬/旬主/Darijan/单度主星/度质/特殊度", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("度数细分");
    const table = within(screen.getByLabelText("埃及度数细分表"));
    const marsRow = table.getAllByRole("row").find((r) => r.textContent?.startsWith("火星"))!;
    expect(marsRow.textContent).toContain("陷度");
    expect(marsRow.textContent).toContain("明度");
    expect(table.getAllByRole("row")).toHaveLength(6); // 表头 + 5 点
  });
  it("本盘无度级字段时显式说明，不编造任何度值", () => {
    render(<AstroEgyptDecanPanel chartData={{
      ...tabChart,
      result: { chart: { objects: [{ id: "Sun", lon: 15 }], angles: [{ id: "Asc", lon: 99 }] } },
    }} />);
    openTab("度数细分");
    expect(screen.getByText(/本盘[暂无度数]+级细分数据/)).toBeTruthy();
    expect(screen.queryByLabelText("埃及度数细分表")).toBeNull();
  });
});

describe("E12 共升星页签（古典斜升法实算，随纬度与年代变）", () => {
  it("命中条数与冻结金标逐点合计一致；改容许度后随之收窄", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("共升星");
    const expected15 = PANEL_POINTS.reduce((n, lon) => n + frozenParanCount(lon, 1.5), 0);
    expect(screen.getByText(`命中 ${expected15} 条`)).toBeTruthy();
    const table = within(screen.getByLabelText("埃及共升星结果"));
    expect(table.getAllByRole("row")).toHaveLength(expected15 + 1);
    // 纬度 31.2 / 年份 1990 下 Asc(99°) 的冻结首条 = Vega（同下中天）。
    const ascRows = table.getAllByRole("row").filter((r) => r.textContent?.startsWith("上升"));
    expect(ascRows.some((r) => r.textContent?.includes("Vega"))).toBe(true);
    expect(ascRows.some((r) => r.textContent?.includes("同下中天"))).toBe(true);

    fireEvent.change(screen.getByLabelText("埃及共升星容许度"), { target: { value: "0.5" } });
    const expected05 = PANEL_POINTS.reduce((n, lon) => n + frozenParanCount(lon, 0.5), 0);
    expect(screen.getByText(`命中 ${expected05} 条`)).toBeTruthy();
  });
  it("缺纬度/出生年时显式说明需已起本命盘，不算任何近似值", () => {
    render(<AstroEgyptDecanPanel chartData={{ ...tabChart, result: { chart: { objects: [{ id: "Sun", lon: 15 }] } } }} />);
    openTab("共升星");
    expect(screen.getByText(/需已起本命盘（取地理纬度与年份）方可实算共升星/)).toBeTruthy();
  });
});

describe("E8 吉凶日页签（三段日图例 + 五闰余日神诞）", () => {
  it("晨午暮三段与吉/平/凶图例齐备，五闰余神诞逐条来自原版", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("吉凶日");
    const section = screen.getByLabelText("埃及吉凶日历");
    expect(section.textContent).toContain("晨 / 午 / 暮");
    expect(section.textContent).toContain("吉(nfr)");
    const table = within(screen.getByLabelText("埃及五闰余日神诞"));
    expect(table.getAllByRole("row")).toHaveLength(6);
    ["Osiris", "Horus", "Seth", "Isis", "Nephthys"].forEach((deity) => {
      expect(table.getByText(deity)).toBeTruthy();
    });
    expect(section.textContent).toContain("逐日全表残损");
  });
});

describe("E9 星名页签（五星与恒星埃及名 + 字面义）", () => {
  it("行星与恒星两张表逐条来自原版，含字面义与备注", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("星名");
    const planets = screen.getByLabelText("埃及五星埃及名");
    expect(within(planets).getAllByRole("row")).toHaveLength(6);
    expect(planets.textContent).toContain("Hor-Desher(「红色荷鲁斯」)");
    expect(planets.textContent).toContain("红荷鲁斯");
    const stars = screen.getByLabelText("埃及恒星埃及名");
    expect(within(stars).getAllByRole("row")).toHaveLength(4);
    expect(stars.textContent).toContain("Sopdet(spdt)/ Sothis");
    expect(stars.textContent).toContain("Meskhetiu(msḫtjw)");
  });
});

describe("E11 众神页签（现代通俗体系，必随性质声明）", () => {
  it("性质声明随内容呈现；出生日判归与两版分歧说明取自算法", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("众神");
    expect(screen.getByText(/与古埃及信仰与占卜实践无史料关系/)).toBeTruthy();
    expect(screen.getByLabelText("埃及众神本盘判归").textContent).toContain("守护神");
    expect(screen.getByLabelText("埃及众神本盘判归").textContent).toContain("尼罗");
    // 1/1 在两版中都归 Nile → 须明说换版本此处不变（否则用户以为开关失灵）。
    expect(screen.getByText(/两版在本盘生日上判归相同/)).toBeTruthy();
    const table = within(screen.getByLabelText("埃及众神星座表"));
    expect(table.getAllByRole("row")).toHaveLength(13);
    expect(table.getByText("1/1–1/7、6/19–6/28、9/1–9/7、11/18–11/26")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("埃及众神版本"), { target: { value: "variant" } });
    expect(table.getByText("1/1–1/7、6/12–6/18、9/1–9/7、11/18–11/26")).toBeTruthy();
  });
});

describe("E3 占星地理页签（四象限 + 地域举要 + 本盘落座）", () => {
  it("十二座逐条列出三分性/象限/地域举要，并标出本盘有星之座", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("占星地理");
    const table = screen.getByLabelText("埃及占星地理表");
    expect(within(table).getAllByRole("row")).toHaveLength(13);
    expect(table.textContent).toContain("不列颠、高卢、日耳曼尼亚");
    const ariesRow = within(table).getAllByRole("row").find((r) => r.textContent?.includes("不列颠"))!;
    expect(ariesRow.textContent).toContain("太阳");
    expect(ariesRow.textContent).toContain("西北");
  });
});

describe("设置页签（七轴口径说明与差异标记）", () => {
  it("七轴逐条列出当前口径与原文说明；非默认档逐轴标差异", () => {
    render(<AstroEgyptDecanPanel chartData={tabChart} />);
    openTab("设置");
    const axes = within(screen.getByLabelText("埃及流派七轴口径"));
    expect(axes.getAllByRole("listitem")).toHaveLength(7);
    ["旬主星制", "旬序锚定", "旬名录传统", "星钟法", "历法锚点", "Petosiris 模数", "众神版本"].forEach((label) => {
      expect(axes.getByText(label)).toBeTruthy();
    });
    expect(axes.getByText(/当前为默认档/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("埃及旬序锚定"), { target: { value: "ancient" } });
    expect(axes.getByText(/已改口径：/).textContent).toContain("旬序锚定=古代恒星");
  });
});


it("参考度数细分保留已算的度质并以原版符号展示点和主星", () => {
  render(<AstroEgyptDecanPanel chartData={tabChart} referenceLayout />);
  openTab("度数细分");
  const table = screen.getByRole("table", { name: "埃及度数细分表" });
  const rows = within(table).getAllByRole("row");
  const mars = rows.find(row => within(row).queryAllByRole("cell").some(cell => cell.textContent?.includes("陷度")))!;
  const cells = within(mars).getAllByRole("cell");
  expect(cells[0]).toHaveTextContent("火");
  expect(cells[0].querySelector('[data-planet-id="Mars"]')).not.toBeNull();
  expect(cells[1]).toHaveTextContent("第36旬 双鱼3");
  expect(cells[2].querySelector('[data-planet-id]')).not.toBeNull();
  expect(cells[3]).toHaveTextContent("金");
  expect(cells[3].querySelector('[data-planet-id="Venus"]')).not.toBeNull();
  expect(cells[4]).toHaveTextContent("火");
  expect(cells[4].querySelector('[data-planet-id="Mars"]')).not.toBeNull();
  expect(cells[6]).toHaveTextContent("陷度");
  expect(table.closest(".egypt-reference-card")).not.toBeNull();
});


it("参考星钟按夜时 × 旬列显示原版矩阵并标记本盘旬列", () => {
  const fixture = { ...tabChart, result: { chart: { ...tabChart.result.chart, date: { jd: 2451544.5, utcoffset: { value: 8 } } } } };
  render(<AstroEgyptDecanPanel chartData={fixture} referenceLayout />);
  const check = (mode: string) => {
    const table = screen.getByRole("table", { name: "36旬夜12时星钟表" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(within(rows[0]).getAllByRole("columnheader")).toHaveLength(37);
    const golden = (oracle.cases as any[]).find(item => item.module === "data" && item.fn === "starClockStar" && item.args[0] === mode).expected;
    rows.slice(1).forEach((row, h) => {
      const cells = within(row).getAllByRole("cell");
      expect(cells).toHaveLength(36);
      cells.forEach((cell, c) => expect(Number(cell.textContent)).toBe(golden[c * 12 + h]));
    });
    expect(table.querySelectorAll(".is-birth-decade")).toHaveLength(13);
    expect(within(rows[0]).getAllByRole("columnheader")[26]).toHaveClass("is-birth-decade");
    expect(table.querySelectorAll(".is-asc-star")).toHaveLength(12);
    expect(screen.getByText(/橙列=本盘出生日所在旬列\(第 26 列/)).toBeInTheDocument();
    expect(screen.queryByLabelText("埃及星钟法")).toBeNull();
  };
  openTab("星钟");
  check("diagonal");
  openTab("设置");
  fireEvent.change(screen.getByLabelText("埃及星钟法"), { target: { value: "transit" } });
  openTab("星钟");
  check("transit");
});


it("参考共升星保留原版命中与可调整容许度，并以点位符号呈现", () => {
  render(<AstroEgyptDecanPanel chartData={tabChart} referenceLayout />);
  openTab("共升星");
  const select = screen.getByLabelText("埃及共升星容许度");
  const table = screen.getByRole("table", { name: "埃及共升星结果" });
  const rows = within(table).getAllByRole("row");
  const expected = PANEL_POINTS.reduce((n, lon) => n + frozenParanCount(lon, 1.5), 0);
  expect(rows).toHaveLength(expected + 1);
  expect(within(rows[1]).getAllByRole("cell")[0].querySelector('[data-planet-id]')).not.toBeNull();
  expect(table.closest(".egypt-reference-card")).not.toBeNull();
  fireEvent.change(select, { target: { value: "0.5" } });
  const expected05 = PANEL_POINTS.reduce((n, lon) => n + frozenParanCount(lon, 0.5), 0);
  expect(within(screen.getByRole("table", { name: "埃及共升星结果" })).getAllByRole("row")).toHaveLength(expected05 + 1);
});
