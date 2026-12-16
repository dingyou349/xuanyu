import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseOpenValue, chooseSelectValue, openSelect } from "./helpers/select";
import { getLegacyZhangSheng, LEGACY_ZS_BRANCHES, LEGACY_ZS_STEMS, LEGACY_ZS_TYPES } from "../src/renderers/bazi/baziLegacyZhangShengSource";
import { BaZiLegacyGodsPanel, BaZiLegacyGuaPanel, BaZiLegacyZhangShengPanel } from "../src/renderers/bazi/BaZiLegacyInteractivePanels";
import { BaZiLegacyBoard, BaZiLegacyInfoPanel } from "../src/renderers/bazi/BaZiLegacyOriginal";
import { BaZiLegacyRelationsPanel, legacyOriginalRelationItems } from "../src/renderers/bazi/BaZiLegacyRelationsOriginal";
import { BaZiLegacyMainLuckPanel, BaZiLegacyOverviewPanel, BaZiLegacySmallLuckPanel } from "../src/renderers/bazi/BaZiLegacyLuckPanels";
import {
  addLegacyDisplayYears,
  legacyAgeText,
  legacyBirthMonthDay,
  legacyGong12GodRows,
  legacyStarCharger,
  legacyStemBranchText,
} from "../src/renderers/bazi/baziLegacyLuckOriginalSource";
import { BaZiAppInfoPanel, nayinElOf, nayinRelate } from "../src/renderers/bazi/BaZiAppInfoPanel";
import { DEFAULT_BAZI_OPT } from "../src/renderers/bazi/settings/baziSettingsConstants";

const source = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
function sourceNode(index: number, memo = new Map<number, any>()): any {
  if (memo.has(index)) return memo.get(index);
  const n = source.nodes[index];
  if (Object.prototype.hasOwnProperty.call(n, "atom")) return n.atom;
  const val: any = n.array ? [] : {};
  memo.set(index, val);
  if (n.array) for (const child of n.array) val.push(sourceNode(child, memo));
  else for (const [key, child] of n.object) val[key] = sourceNode(child, memo);
  return val;
}
function originalBazi(id: string) {
  const c = source.cases.find((v: any) => v.id === id);
  if (typeof c?.expectedRef !== "number") throw Error("Missing original case " + id);
  return sourceNode(c.expectedRef).bazi;
}
const baseline = originalBazi("baseline");
const opt = { ...DEFAULT_BAZI_OPT, uiMode: "legacy" as const };

describe("bazi-legacy-interactive-original", () => {
  const four = baseline.fourColumns;

  describe("Windows BaZiZhangSheng.js 十二长生 3x15x12 选择及源表", () => {
    it("三种算法、十天干五纳音及十二地支选项数准确", () => {
      expect(LEGACY_ZS_TYPES).toEqual(["阳顺阴逆火土同", "阴阳同序火土同", "阴阳同序水土同"]);
      expect(LEGACY_ZS_STEMS).toHaveLength(15);
      expect(LEGACY_ZS_BRANCHES).toHaveLength(12);
      const { container } = render(<BaZiLegacyZhangShengPanel />);
      openSelect("十二长生算法");
      expect(screen.getAllByRole("option")).toHaveLength(3);
      chooseOpenValue("0");
      openSelect("天干与纳音五行");
      expect(screen.getAllByRole("option")).toHaveLength(15);
      chooseOpenValue("甲");
      expect(container.querySelectorAll(".xuanyu-bazi-legacy-zhangsheng-cell")).toHaveLength(12);
    });

    it("3 算法真值测试：乙逆行、戊水土同与纳音五行", () => {
      expect(getLegacyZhangSheng("乙", "午", 0)).toBe("长生");
      expect(getLegacyZhangSheng("乙", "亥", 0)).toBe("死");
      expect(getLegacyZhangSheng("乙", "亥", 1)).toBe("长生");
      expect(getLegacyZhangSheng("戊", "寅", 1)).toBe("长生");
      expect(getLegacyZhangSheng("戊", "申", 2)).toBe("长生");
      expect(getLegacyZhangSheng("纳音金", "巳", 0)).toBe("长生");
      expect(getLegacyZhangSheng("纳音金", "巳", 2)).toBe("长生");
      expect(getLegacyZhangSheng("错误", "子", 0)).toBe("");
      expect(getLegacyZhangSheng("甲", "错支", 1)).toBe("");
      expect(getLegacyZhangSheng("甲", "子", 4)).toBe("");
    });

    it("切换算法与天干后十二支数值立即重新计算，没有使用命盘缓存", () => {
      const { container } = render(<BaZiLegacyZhangShengPanel />);
      const vals = () => Array.from(container.querySelectorAll(".xuanyu-bazi-legacy-zhangsheng-cell")).map((x) => x.textContent);
      const initial = vals();
      chooseSelectValue("天干与纳音五行", "乙");
      expect(vals()[6]).toBe("午长生");
      expect(vals()).not.toEqual(initial);
      chooseSelectValue("十二长生算法", "1");
      expect(vals()[11]).toBe("亥长生");
      chooseSelectValue("天干与纳音五行", "纳音金");
      expect(vals()[5]).toBe("巳长生");
    });
  });

  describe("Windows FourZhuGuaDesc.js 卦释和 Gods.js 神煞独立分区", () => {
    it("卦释默认日柱本卦，五柱和三类卦型支持切换", () => {
      const { container } = render(<BaZiLegacyGuaPanel four={four} />);
      openSelect("选择柱卦");
      expect(screen.getAllByRole("option")).toHaveLength(5);
      chooseOpenValue("day");
      openSelect("选择卦型");
      expect(screen.getAllByRole("option")).toHaveLength(3);
      chooseOpenValue("gua64");
      const panel = container.querySelector(".xuanyu-bazi-legacy-gua-result")!;
      expect(panel.textContent).toContain(four.day.gua64.name);
      const checkLines = (rec: any) => {
        const bars = Array.from(container.querySelectorAll(".xuanyu-bazi-legacy-yao"));
        expect(bars).toHaveLength(6);
        expect(bars.map((el: any) => (el.classList.contains("is-yang") ? 1 : 0))).toEqual([...rec.yao].reverse());
      };
      checkLines(four.day.gua64);
      chooseSelectValue("选择柱卦", "year");
      expect(panel.textContent).toContain(four.year.gua64.name);
      checkLines(four.year.gua64);
      chooseSelectValue("选择卦型", "huGua");
      expect(panel.textContent).toContain(four.year.huGua.name);
      checkLines(four.year.huGua);
      chooseSelectValue("选择卦型", "tongGua");
      expect(panel.textContent).toContain(four.year.tongGua.name);
      checkLines(four.year.tongGua);
    });

    it("出生四柱变化后卦释恢复日柱本卦，缺省无卦数据不推断", () => {
      const { rerender, container } = render(<BaZiLegacyGuaPanel four={four} />);
      chooseSelectValue("选择柱卦", "year");
      rerender(<BaZiLegacyGuaPanel four={{ ...four, year: { ...four.year, ganzi: "辛丑" } }} />);
      expect(screen.getByRole("combobox", { name: "选择柱卦" })).toHaveAttribute("data-value", "day");
      rerender(<BaZiLegacyGuaPanel four={{ day: { ganzi: "辛丑" } }} />);
      expect(container.textContent).toContain("源结果未提供卦象");
    });

    it("神煞整柱/天干/地支/太岁四层各自读取，不把其他层混入", () => {
      const { container } = render(<BaZiLegacyGodsPanel four={four} opt={opt} />);
      const year = container.querySelector(".xuanyu-bazi-legacy-gods section")!;
      expect(year).toBeTruthy();
      const text = year.textContent || "";
      const yearGods = [...(four.year.goodGods || []), ...(four.year.neutralGods || []), ...(four.year.badGods || [])];
      const stemGods = [...(four.year.stem.goodGods || []), ...(four.year.stem.neutralGods || []), ...(four.year.stem.badGods || [])];
      const taiGods = four.year.branch.taisuiGods || [];
      for (const god of [...yearGods, ...stemGods, ...taiGods]) expect(text).toContain(god);
      if (taiGods.length) expect(text).toContain("太岁：");
    });

    it("天干合冲与地支合拱会刑冲穿破按 Windows 结构分栏", () => {
      const gan = render(<BaZiLegacyRelationsPanel four={four} dimension="gan" />);
      expect(Array.from(gan.container.querySelectorAll("section h3")).map((n) => n.textContent)).toEqual(["合", "冲"]);
      expect(gan.container.textContent).toContain(Object.keys(four.ganHe)[0]);
      const expectedGan = legacyOriginalRelationItems(four.ganCong, "clash");
      if (expectedGan.length) expect(gan.container.textContent).toContain(expectedGan[0]);
      gan.unmount();
      const zhi = render(<BaZiLegacyRelationsPanel four={four} dimension="zhi" />);
      expect(Array.from(zhi.container.querySelectorAll("section h3")).map((n) => n.textContent)).toEqual(["合", "拱", "会", "刑", "冲", "穿", "破"]);
      for (const key of ["ziHe6", "ziHe3", "ziHui"]) {
        const expected = legacyOriginalRelationItems(four[key], "join");
        if (expected.length) expect(zhi.container.textContent).toContain(expected[0]);
      }
      expect(legacyOriginalRelationItems({ "甲庚冲": [{ cell: "甲", zhu: "年" }, { cell: "庚", zhu: "时" }, { cell: "庚", zhu: "命" }] }, "clash")).toEqual(["甲（年）　冲　庚（时）"]);
      expect(legacyOriginalRelationItems({ "空": [], "坏": null }, "join")).toHaveLength(0);
    });

    it("神煞关停与右栏切换保留真实来源，展示分区正常", () => {
      const { rerender, container } = render(<BaZiLegacyInfoPanel bazi={baseline} opt={{ ...opt, showShenSha: false }} />);
      fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
      expect(container.querySelector(".xuanyu-bazi-legacy-gods")).toBeNull();
      rerender(<BaZiLegacyInfoPanel bazi={baseline} opt={{ ...opt, showShenSha: true }} />);
      expect(container.querySelectorAll(".xuanyu-bazi-legacy-gods section").length).toBeGreaterThanOrEqual(4);
      fireEvent.click(screen.getByRole("tab", { name: "十二长生" }));
      expect(screen.getByLabelText("十二长生算法")).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "卦释" }));
      expect(screen.getByLabelText("选择柱卦")).toBeTruthy();
    });
  });
});

describe("行运 MainDirectionSimple/MainDirection/SmallDirection 深度对齐", () => {
  it("出生月日与大运流年字段直接取黄金盘，未伪造起运", () => {
    expect(legacyBirthMonthDay(baseline)).toEqual({ month: 5, day: 18 });
    expect(baseline.directTime).toBe("1996-06-28 23:30:00");
    const { container } = render(<BaZiLegacyMainLuckPanel bazi={baseline} opt={opt} />);
    expect(container.textContent).toContain("上运时间：");
    expect(container.textContent).toContain("7岁");
    expect(container.textContent).toContain("1996");
    expect(screen.getByRole("tabpanel").textContent).toContain(baseline.direction[0].mainDirect.ganzi);
    expect(within(screen.getByLabelText("大运选择")).getAllByRole("tab")).toHaveLength(Math.min(baseline.direction.length, 8));
  });

  it("大运切换后流年取对应十年原始数据、动态年龄与纳音", () => {
    render(<BaZiLegacyMainLuckPanel bazi={baseline} opt={{ ...opt, ageStyle: "real" }} />);
    const tabs = within(screen.getByLabelText("大运选择")).getAllByRole("tab");
    fireEvent.click(tabs[1]);
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    const second = baseline.direction[1];
    expect(screen.getByRole("tabpanel").textContent).toContain(second.mainDirect.ganzi);
    const firstYear = second.subDirect[0];
    const yearBtn = screen.getByRole("button", { name: `查看流年 ${firstYear.ganzi} ${second.startYear}年详情` });
    expect(yearBtn.textContent).toContain("16周岁");
    fireEvent.click(yearBtn);
    expect(yearBtn.getAttribute("aria-expanded")).toBe("true");
    const parent = yearBtn.closest(".xuanyu-bazi-legacy-year-source")!;
    expect(parent.textContent).toContain(firstYear.naying);
    expect(parent.textContent).toContain(firstYear.stem.cell);
    expect(parent.textContent).toContain(firstYear.branch.cell);
    expect(parent.textContent).toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(yearBtn.getAttribute("aria-expanded")).toBe("false");
    expect(parent.textContent).not.toContain("值年星宿：");
  });

  it("行运概略每个大运逐年展开，按需星宿且八运分页语义", () => {
    const { container } = render(<BaZiLegacyOverviewPanel bazi={baseline} opt={opt} />);
    expect(container.querySelectorAll(".xuanyu-bazi-legacy-luck-col")).toHaveLength(baseline.direction.length);
    expect(container.querySelectorAll(".xuanyu-bazi-legacy-year-source")).toHaveLength(baseline.direction.reduce((sum: number, d: any) => sum + d.subDirect.length, 0));
    const d = baseline.direction[0];
    const yearBtn = screen.getByRole("button", { name: `查看流年 ${d.subDirect[0].ganzi} ${d.startYear}年详情` });
    expect(yearBtn.textContent).toContain(d.subDirect[0].ganzi);
    expect(container.textContent).not.toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(container.textContent).toContain("值年星宿：");
    expect(container.textContent).toContain(d.subDirect[0].stem.cell);
  });

  it("小运流年为两个可独立展开的源柱，前者不显示流年星宿", () => {
    const { container } = render(<BaZiLegacySmallLuckPanel bazi={baseline} opt={opt} />);
    expect(container.querySelectorAll(".xuanyu-bazi-legacy-small-luck-row")).toHaveLength(baseline.smallDirection.length);
    const s = baseline.smallDirection[0];
    const smallBtn = screen.getByRole("button", { name: `查看${s.year}小运${s.direct.ganzi}` });
    const yearBtn = screen.getByRole("button", { name: `查看${s.year}流年${s.yearGanzi.ganzi}` });
    expect(smallBtn.textContent).toContain(s.direct.ganzi);
    expect(yearBtn.textContent).toContain(s.yearGanzi.ganzi);
    fireEvent.click(smallBtn);
    expect(smallBtn.closest(".xuanyu-bazi-legacy-disclosure")?.textContent).toContain(s.direct.naying);
    expect(smallBtn.closest(".xuanyu-bazi-legacy-disclosure")?.textContent).not.toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(yearBtn.closest(".xuanyu-bazi-legacy-disclosure")?.textContent).toContain("值年星宿：");
    expect(container.querySelector(".xuanyu-bazi-legacy-small-luck-age")?.textContent).toContain("1岁");
  });

  it("切换右栏八页签激活全交互；空数据保持暂无资料", () => {
    const { container } = render(<BaZiLegacyInfoPanel bazi={baseline} opt={opt} />);
    expect(container.querySelector(".xuanyu-bazi-legacy-luck-overview")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "大运" }));
    expect(screen.getByLabelText("大运选择")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "小运" }));
    expect(screen.getByLabelText("小运流年双柱")).toBeTruthy();
    const empty = render(<BaZiLegacyOverviewPanel bazi={{ direction: [] }} />);
    expect(empty.container.textContent).toContain("源结果未提供此项数据");
  });

  it("历史年跨公元纪年绝不出现0年，且旧主盘十年表用同一算术", () => {
    expect(addLegacyDisplayYears(-2, 0)).toBe(-2);
    expect(addLegacyDisplayYears(-2, 1)).toBe(-1);
    expect(addLegacyDisplayYears(-2, 2)).toBe(1);
    expect(addLegacyDisplayYears(-2, 3)).toBe(2);
    expect(addLegacyDisplayYears(-1, 1)).toBe(1);
    expect(addLegacyDisplayYears(1, -1)).toBe(-1);
    expect(Number.isNaN(addLegacyDisplayYears(0, 2))).toBe(true);
    const historical = {
      nongli: {}, fourColumns: {},
      direction: [{ startYear: -2, age: 1, mainDirect: { ganzi: "甲子" }, subDirect: [{ ganzi: "甲子" }, { ganzi: "乙丑" }, { ganzi: "丙寅" }, { ganzi: "丁卯" }] }],
    };
    const { container } = render(<BaZiLegacyBoard bazi={historical} opt={opt} />);
    const rows = Array.from(container.querySelectorAll(".xuanyu-bazi-legacy-sub-row"));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("-2"), expect.stringContaining("-1"), expect.stringContaining("1"), expect.stringContaining("2"),
    ]);
    expect(rows.some((row) => row.textContent?.includes("0岁"))).toBe(false);
  });

  it("虚岁/周岁数值口径遵循baziAgeText，十神全称来自原始相对关系", () => {
    expect(legacyAgeText(1, "real")).toBe("0周岁");
    expect(legacyAgeText(7, "real")).toBe("6周岁");
    expect(legacyAgeText(7, "nominal")).toBe("7岁");
    expect(legacyAgeText(7)).toBe("7周岁");
    expect(legacyAgeText(null, "real")).toBe("");
    expect(legacyStemBranchText({ cell: "甲", polar: "Positive", element: "Wood", relative: "伤" })).toBe("阳甲木•伤官");
    expect(legacyStemBranchText(baseline.direction[0].mainDirect.stem)).toBe("阳壬水•劫财");
    expect(legacyGong12GodRows(null)).toHaveLength(0);
    expect(legacyGong12GodRows({ "运": { "干": { name: "青龙" }, "支": { name: "朱雀" } } })).toEqual(["大运：青龙，朱雀"]);
  });

  it("星宿按Solar.fromYmd→Lunar.getXiu 计算，尊重已有源结果与错误年", () => {
    const birth = legacyBirthMonthDay(baseline);
    const star = legacyStarCharger(null, 1996, birth.month, birth.day);
    expect(star.name).toBeTruthy();
    expect(star.event).toBeTruthy();
    expect(legacyStarCharger({ name: "缓存", event: "原始事件" }, 1996, birth.month, birth.day)).toEqual({ name: "缓存", event: "原始事件" });
    expect(legacyStarCharger(null, Number.NaN, 5, 18)).toEqual({});
    expect(legacyStarCharger(null, 0, 5, 18)).toEqual({});
  });
});

describe("八字 PC 原版右栏：全源神煞、盲派、纳音、分野及五行权重", () => {
  it("只合并完全相同的公历时刻，保留不同的钟表时间和真太阳时", () => {
    const date = "1988-12-03", time = "20:15:00";
    const baziResult = { ...baseline, nongli: { ...baseline.nongli, clockTime: `${date} ${time}`, solarTime: `${date} 20:28:49` } };
    const view = render(<BaZiAppInfoPanel baziResult={baziResult} chartParams={{ date, time }} />);
    const overview = view.container.querySelector("#bazi-card-hero") as HTMLElement;
    expect(within(overview).getAllByText(`${date} ${time}`)).toHaveLength(1);
    expect(overview).toHaveTextContent("出生公历");
    expect(overview).toHaveTextContent("真太阳时1988-12-03 20:28:49");
    view.rerender(<BaZiAppInfoPanel baziResult={{ ...baziResult, nongli: { ...baziResult.nongli, clockTime: `${date} 21:15:00` } }} chartParams={{ date, time }} />);
    expect(overview).toHaveTextContent("钟表时间1988-12-03 21:15:00");
  });

  it("源分野藏干五行加权与身强身弱优先Rust数据，不按默认JS重算", () => {
    const b = originalBazi("derived-1-年-common-fenye");
    expect(b.wuxingStat.cangVersion).toBe("fenye");
    render(<BaZiAppInfoPanel baziResult={b} school="zonghe" />);
    const panel = screen.getByLabelText("八字研学信息甲板");
    expect(within(panel).getByText(/分野加权/)).toBeTruthy();
    for (const s of b.wuxingStat.scores) expect(within(panel).getAllByText(String(s.percent) + "%").length).toBeGreaterThan(0);
    expect(within(panel).getByText(b.wuxingStat.dayMaster.verdict)).toBeTruthy();
  });

  it("原版盲派专属四柱主宾、做功线路、废神和说明完整出现", () => {
    render(<BaZiAppInfoPanel baziResult={baseline} school="mangpai" />);
    const panel = screen.getByLabelText("八字盲派结构");
    for (const c of baseline.mangpai.cells) {
      expect(within(panel).getByText(c.label + "·" + c.role)).toBeTruthy();
      expect(within(panel).getByText(c.gan + c.zhi)).toBeTruthy();
    }
    for (const z of baseline.mangpai.zuogong) expect(panel.querySelector('[title="' + z.text + '"]')).toBeTruthy();
    expect(within(panel).getByText("废神：" + baseline.mangpai.feishen.join("、"))).toBeTruthy();
    expect(within(panel).getByText(baseline.mangpai.note)).toBeTruthy();
    expect(screen.queryByLabelText("八字纳音古法")).toBeNull();
  });

  it("纳音古法以年柱为纲并准确展示胎元第五柱及生克关系", () => {
    render(<BaZiAppInfoPanel baziResult={baseline} school="nayin" />);
    const panel = screen.getByLabelText("八字纳音古法");
    const ordered = ["year", "month", "day", "time", "tai"].map((k) => baseline.fourColumns[k]);
    expect(within(panel).getByText("以年柱为纲")).toBeTruthy();
    expect(within(panel).getByText("胎元")).toBeTruthy();
    expect(panel.querySelectorAll(".xuanyu-bazi-nayin-row")).toHaveLength(5);
    for (let i = 0; i < ordered.length; i++) {
      const p = ordered[i];
      expect(panel.querySelectorAll(".xuanyu-bazi-nayin-row")[i].textContent).toContain("纳音长生 " + p.nayingPhase);
      const chain = panel.querySelectorAll(".xuanyu-bazi-nayin-chain-seg")[i];
      expect(chain.textContent).toContain(nayinElOf(p.naying));
      if (i < 4) expect(chain.textContent).toContain(nayinRelate(nayinElOf(p.naying), nayinElOf(ordered[i + 1].naying)));
    }
    expect(screen.queryByLabelText("八字盲派结构")).toBeNull();
  });

  it("月令分野在全部流派常驻，真实余中本气只突出唯一当令区间", () => {
    for (const school of ["zonghe", "mangpai", "nayin"]) {
      const { unmount } = render(<BaZiAppInfoPanel baziResult={baseline} school={school} />);
      const panel = screen.getByLabelText("八字月令分野");
      expect(within(panel).getByText("月令司令（分野·" + baseline.fenYe.versionLabel + "）")).toBeTruthy();
      expect(within(panel).getByText(baseline.fenYe.ruler.gan + " 司令")).toBeTruthy();
      expect(panel.querySelectorAll(".xuanyu-bazi-fenye-seg")).toHaveLength(baseline.fenYe.segments.length);
      expect(panel.querySelectorAll(".xuanyu-bazi-fenye-seg.is-active")).toHaveLength(1);
      unmount();
    }
  });

  it("保留真实原版杂格判词条件，不篡改格局结果", () => {
    render(<BaZiAppInfoPanel baziResult={baseline} school="geju" />);
    const za = baseline.gejuYongShen.zaGe[0];
    expect(screen.getByText(za.name)).toBeTruthy();
    expect(screen.getByText(za.cond)).toBeTruthy();
    expect(screen.getByText(za.note)).toBeTruthy();
    expect(screen.getByText(baseline.gejuYongShen.geju.name)).toBeTruthy();
  });

  it("胎元、命宫、身宫、串宫沿用原版source四柱附加宫位，无默认假命宫", () => {
    render(<BaZiAppInfoPanel baziResult={baseline} school="zonghe" />);
    const panel = screen.getByLabelText("八字三元宫位");
    for (const [label, key] of [["胎元", "tai"], ["命宫", "ming"], ["身宫", "shen"], ["串宫", "ming12"]]) {
      const item = baseline.fourColumns[key];
      const expected = label === "串宫" ? item?.zhi || "" : item?.ganzi || item?.ganZhi || (item?.stem?.cell || "") + (item?.branch?.cell || "");
      expect(within(panel).getByText(label)).toBeTruthy();
      if (expected) expect(within(panel).getByText(expected)).toBeTruthy();
    }
  });

  it("原版纳音五行生克映射与未知值拒绝伪造", () => {
    expect(nayinRelate("木", "木")).toBe("比和");
    expect(nayinRelate("木", "火")).toBe("我生");
    expect(nayinRelate("木", "土")).toBe("我克");
    expect(nayinRelate("火", "木")).toBe("生我");
    expect(nayinRelate("土", "木")).toBe("克我");
    expect(nayinRelate("木", "")).toBe("");
    expect(nayinElOf("海中金")).toBe("金");
  });
});
