import React from "react";
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import * as Duanfa from "../src/platform/taiyi/taiyiDuanfa.js";
import * as Shuli from "../src/platform/taiyi/taiyiShuli.js";
import * as Geju from "../src/platform/taiyi/taiyiGeju.js";
import * as Nayin from "../src/platform/taiyi/taiyiNayin.js";
import * as Core from "../src/platform/taiyi/TaiYiCore.js";

/**
 * 太乙右栏六页签（概览 / 十六宫 / 神煞 / 八门 / 断法 / 命法）。
 *
 * 真实性断言全部与本盘 computeTaiyiPan + 现有纯派生函数（Duanfa/Shuli/Geju/Nayin）逐值对照，
 * 不写死任何读数。八门 / 命法的后端段未随本机时，必须显式「未取数」且不得以静态表冒充。
 */
const CHART = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 } };
const PAN_CACHE = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 }).pan as any;

const TABS = [
  { name: "概览", panel: "太乙概览" },
  { name: "十六宫", panel: "太乙十六宫页" },
  { name: "神煞", panel: "太乙神煞" },
  { name: "八门", panel: "太乙八门" },
  { name: "断法", panel: "太乙断法页" },
] as const;

function tab(name: string) {
  return screen.getByRole("tab", { name });
}

describe("太乙六页签 · 结构与可切换性", () => {
  it("常规盘的五个页签按参考顺序呈现，逐页切换只显示当前面板", () => {
    render(<TaiYiNativeBoard chart={CHART} />);

    for (const { name } of TABS) {
      expect(tab(name)).toBeTruthy();
    }
    expect(tab("概览")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("太乙概览")).toBeVisible();

    for (const { name, panel } of TABS) {
      fireEvent.click(tab(name));
      expect(tab(name)).toHaveAttribute("aria-selected", "true");
      const currentPanel = screen.getByLabelText(panel);
      expect(tab(name)).toHaveAttribute("aria-controls", currentPanel.id);
      expect(currentPanel).toBeVisible();
      for (const other of TABS.filter((t) => t.name !== name)) {
        expect(tab(other.name)).toHaveAttribute("aria-selected", "false");
        expect(screen.getByLabelText(other.panel)).not.toBeVisible();
      }
    }
  });

  it("页签支持方向键/Home/End 键盘切换", async () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    act(() => tab("概览").focus());
    fireEvent.keyDown(tab("概览"), { key: "ArrowRight" });
    await waitFor(() => expect(tab("十六宫")).toHaveAttribute("aria-selected", "true"));
    expect(tab("十六宫")).toHaveFocus();
    fireEvent.keyDown(tab("十六宫"), { key: "End" });
    await waitFor(() => expect(tab("断法")).toHaveAttribute("aria-selected", "true"));
    expect(tab("断法")).toHaveFocus();
    fireEvent.keyDown(tab("断法"), { key: "Home" });
    await waitFor(() => expect(tab("概览")).toHaveAttribute("aria-selected", "true"));
    expect(tab("概览")).toHaveFocus();
  });
});

describe("太乙六页签 · 概览与十六宫真实数据", () => {
  it("概览摘要与三算/盘面要素均取本盘真实读数", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    const pan = PAN_CACHE;
    const overview = screen.getByLabelText("太乙概览");
    const text = overview.textContent || "";
    const shuli = Shuli.computeTaiyiShuli(pan);

    const summary = within(overview).getByRole("region", { name: "三算摘要" });
    expect(overview.querySelector("section")).toBe(summary);
    for (const tag of [...shuli.home, ...shuli.away, ...shuli.set]) expect(summary).toHaveTextContent(tag);
    const elements = within(within(overview).getByRole("region", { name: "盘面要素摘要" }));
    expect(elements.getByText("太乙数").parentElement?.querySelector("dd")).toHaveTextContent(String(pan.taiyiNum));
    expect(elements.getByText("太乙落宫").parentElement?.querySelector("dd")).toHaveTextContent(pan.taiyiPalace);
    expect(elements.getByText("文昌").parentElement?.querySelector("dd")).toHaveTextContent(pan.skyeyes);
    expect(text).not.toMatch(/示例|示意|待补/);
  });

  it("十六宫表逐宫等于本盘 palace16（宫名与临宫星曜一致）", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    fireEvent.click(tab("十六宫"));
    const pan = PAN_CACHE;
    const table = screen.getByRole("table", { name: "太乙十六宫" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(pan.palace16.length + 1);
    pan.palace16.forEach((row: any, index: number) => {
      const cells = within(rows[index + 1]).getAllByRole("cell");
      expect(rows[index + 1].querySelector("th")?.textContent).toBe(row.palace);
      expect(cells[0].textContent).toBe((row.items || []).join("、") || "无临宫星曜");
    });
  });
});

describe("太乙六页签 · 神煞真实派生", () => {
  it("十精/诸神之算/风游/十二支落神逐项来自本盘派生函数", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    fireEvent.click(tab("神煞"));
    const pan = PAN_CACHE;
    const text = screen.getByLabelText("太乙神煞").textContent || "";

    const shiJing = Duanfa.computeShiJing(pan);
    expect(shiJing).toHaveLength(10);
    for (const item of shiJing) expect(text).toContain(`${item.name}·${item.at}`);

    const shenSuan = Duanfa.computeShenSuan(pan);
    for (const name of Object.keys(shenSuan)) expect(text).toContain(name);

    expect(text).toContain(`${pan.threewindPalace}(${pan.threewindNum})`);
    expect(text).toContain(`${pan.fivewindPalace}(${pan.fivewindNum})`);
    expect(text).toContain(`${pan.eightwindPalace}(${pan.eightwindNum})`);
    expect(text).toContain(`${pan.bigyoPalace}(${pan.bigyoNum})`);
    expect(text).toContain(`${pan.smyoPalace}(${pan.smyoNum})`);
    expect(text).toContain(`${pan.homeGeneralPalace}(${pan.homeGeneral})`);
    expect(text).toContain(`${pan.awayGeneralPalace}(${pan.awayGeneral})`);
    expect(text).toContain(`${pan.kingbase} / ${pan.officerbase} / ${pan.pplbase}`);

    expect(pan.branch12).toHaveLength(12);
    for (const row of pan.branch12) expect(text).toContain(row.branch);
  });
});

describe("太乙六页签 · 八门与命法 fail-closed", () => {
  it("本地 core 无「八门与宿曜」段时明确未取数，且不出现静态八门吉凶表", () => {
    const pan = PAN_CACHE;
    expect(pan.eightDoorDuty).toBeUndefined();
    expect(Duanfa.activeDoorJixiong(pan)).toBeNull();

    render(<TaiYiNativeBoard chart={CHART} />);
    fireEvent.click(tab("八门"));
    const text = screen.getByLabelText("太乙八门").textContent || "";
    expect(text).toContain("八门与宿曜");
    expect(text).toContain("本盘暂未提供「八门与宿曜」数据");
    // 静态八门表若被拿来冒充盘面，会以「门·吉凶」成对出现；这里必须不存在。
    for (const fake of ["开门·大吉", "休门·大吉", "生门·大吉", "景门·小吉", "死门·大凶"]) {
      expect(text).not.toContain(fake);
    }
  });

  it("style=5 命法：真实性别/纪元/时计基盘保留，命局与行限缺字段逐项未取数", async () => {
    const lifeParams = { date: "2026-10-17", time: "12:00:00", style: 5, sex: 0 };
    const lifePan = computeTaiyiPan(lifeParams).pan as any;
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", name: "太乙", params: lifeParams }} />);
    fireEvent.click(tab("命法"));
    const life = screen.getByLabelText("太乙命法");
    await within(life).findByText(/本盘暂未提供命法数据/);
    const text = life.textContent || "";

    expect(text).toContain("本盘暂未提供命法数据");
    for (const label of ["命局", "命宫", "身宫", "飞禄", "飞马", "黑符", "阳九 / 百六", "阳九行限", "百六行限", "十二命宫排列"]) {
      expect(text).toContain(label);
    }
    expect((text.match(/未取数/g) || []).length).toBeGreaterThanOrEqual(8);
    // 可真实取到的字段不得被一并标成未取数：性别、太乙纪元、本盘局式
    expect(text).toContain(lifePan.options.sexLabel);
    expect(text).toContain("本盘局式（时计基盘）");
    expect(text).toContain(lifePan.kook.text);
    expect(text).not.toMatch(/示例|示意|待补/);
  });

  it("非命法计类时不提供空的命法页签", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    expect(screen.queryByRole("tab", { name: "命法" })).toBeNull();
  });
});

describe("太乙六页签 · 断法完整保留", () => {
  it("断法、数理、格局、纳音和胜负来自本盘派生，保留可展开的中文盘文", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    fireEvent.click(tab("断法"));
    const pan = PAN_CACHE;
    const text = screen.getByLabelText("太乙断法页").textContent || "";

    const sanyuan = Duanfa.computeSanyuan(pan);
    expect(sanyuan).toBeTruthy();
    expect(text).toContain(sanyuan);

    const shuli = Shuli.computeTaiyiShuli(pan);
    for (const tag of [...shuli.home, ...shuli.away, ...shuli.set]) expect(text).toContain(tag);

    const victory = Duanfa.computeVictory(pan, Geju.computeGeju(pan));
    expect(text).toContain(victory.side);
    for (const reason of victory.reasons) expect(text).toContain(reason);

    const nayin = Nayin.computeTaiyiNayin(pan);
    expect(text).toContain(`${nayin.pillar}柱 ${nayin.ganzhi}·${nayin.nayin}`);

    const snapshot = Core.buildTaiyiSnapshotLines(pan);
    expect(snapshot.length).toBeGreaterThan(0);
    fireEvent.click(within(screen.getByLabelText("太乙断法页")).getByText("完整盘文字快照"));
    expect(screen.getByLabelText("太乙断法页").textContent).toContain(snapshot[0]);

    expect(screen.getByLabelText("太乙断法页")).not.toHaveTextContent(/全部字段|"palace16"/);
  });
});

describe("太乙判读共享组件契约", () => {
  it("使用铺满宽度的公共页签、可换行的十六宫表和键值卡片", () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    expect(screen.getByRole("tablist", { name: "太乙面板页签" })).toHaveAttribute("data-tab-fill", "true");
    const clock = screen.getByRole("region", { name: "时空基准" });
    expect(clock).toHaveAttribute("data-slot", "card");
    expect(within(clock).getByText("当地时间", { selector: "dt" })).toBeVisible();
    fireEvent.click(tab("十六宫"));
    expect(screen.getByRole("table", { name: "太乙十六宫" })).toHaveAttribute("data-wrap", "true");
  });
});
