import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import fixture from "./fixtures/taiyi-historical-v312.json";
import { buildSavedTaiyiContext } from "../src/ai/savedTaiyiContext";
import { freezeTaiyiCase, taiyiCaseForArchive, taiyiSnapshotMeta } from "../src/platform/taiyi/case";
import { buildAiExportDocument } from "../src/platform/aiExport";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { applyTaiyiSchool } from "../src/platform/taiyi/taiyiSchool.js";
import { buildTaiyiSnapshotText } from "../src/platform/sanshi/taiyiSnapshotSlice.js";
import * as Duanfa from "../src/platform/taiyi/taiyiDuanfa.js";
import * as Shuli from "../src/platform/taiyi/taiyiShuli.js";
import * as Geju from "../src/platform/taiyi/taiyiGeju.js";
import * as Nayin from "../src/platform/taiyi/taiyiNayin.js";
import * as Core from "../src/platform/taiyi/TaiYiCore.js";

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

describe("太乙真实工作台", () => {
  const chart = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0, showBoardMark: false } };

  it("渲染十六宫与主客定算等原版字段", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    expect(within(screen.getByTestId("taiyi-stage")).getByText(computeTaiyiPan(chart.params).pan!.kook!.text!)).toBeVisible();
    expect(within(screen.getByRole("region", { name: "三算摘要" })).getAllByRole("definition").length).toBe(5);
    fireEvent.click(screen.getByRole("tab", { name: "十六宫" }));
    const table = await screen.findByRole("table", { name: "太乙十六宫" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(17);
    fireEvent.click(screen.getByRole("tab", { name: "断法" }));
    expect(screen.getAllByText(/断法/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/数理 \/ 格局 \/ 纳音/).length).toBeGreaterThan(0);
  });

  it("切换计类后按原版核重新排盘（年计）", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    await choose("太乙计类", "年计太乙");
    const expected = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 0, tn: 0 });
    await waitFor(() => {
      expect(within(screen.getByRole("region", { name: "盘面要素摘要" })).getByText("太乙落宫").parentElement)
        .toHaveTextContent(expected.pan!.taiyiPalace!);
    });
  });

  it("表单目录选项（params.options）在面板上生效：计类/积年", async () => {
    render(
      <TaiYiNativeBoard
        chart={{ kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", options: { style: 0, tn: 1 } } }}
      />,
    );
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("年计太乙");
    expect(screen.getByRole("combobox", { name: "太乙积年法" })).toHaveTextContent("太乙金镜");
    await screen.findByLabelText("太乙概览");
    const expected = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 0, tn: 1 });
    expect(expected.ok).toBe(true);
    expect(within(screen.getByTestId("taiyi-stage")).getByText(expected.pan!.kook!.text!)).toBeVisible();
  });

  it("命法（style=5）时性别选项同样按表单 options 取值", async () => {
    render(
      <TaiYiNativeBoard
        chart={{ kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", options: { style: 5, sex: 0 } } }}
      />,
    );
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("太乙命法");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("女");
  });

  it("将盘式和流派分组，并让盘面标注选择实际影响圆盘", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    expect(screen.getByRole("button", { name: "盘式选项" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "流派设置" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "确定" })).toBeTruthy();
    const mark = screen.getByRole("combobox", { name: "太乙盘面标注" });
    expect(mark).toHaveTextContent("关(简洁)");
    const board = screen.getByTestId("taiyi-stage");
    expect(within(board).queryAllByRole("button", { name: /宫$/ })).toHaveLength(0);
    await choose("太乙盘面标注", "开(分野/高亮/连线/点击)");
    expect(mark).toHaveTextContent("开(增强)");
    expect(within(board).getAllByRole("button", { name: /宫$/ })).toHaveLength(16);
    fireEvent.click(within(board).getByRole("button", { name: "午宫" }));
    expect(screen.getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("region", { name: "午宫 · 大威" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "流派设置" }));
    expect(screen.getByRole("button", { name: "流派设置" })).toHaveAttribute("aria-expanded", "false");
  });

  it("常规盘可选未知，命法仅提供男女，切回常规盘保留未知选择", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await choose("太乙命法性别", "未知");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("未知");
    await choose("太乙计类", "太乙命法");
    const sex = screen.getByRole("combobox", { name: "太乙命法性别" });
    expect(sex).toHaveTextContent("男");
    fireEvent.click(sex);
    expect(screen.getAllByRole("option").map((item) => item.textContent)).toEqual(["男", "女"]);
    fireEvent.keyDown(sex, { key: "Escape" });
    await choose("太乙计类", "时计太乙");
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("时计太乙");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("未知");
  });

  it("缺日期时明确拒绝，不渲染任何宫位", async () => {
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: {} }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实公历日期/);
    expect(screen.queryByRole("table", { name: "太乙十六宫" })).toBeNull();
  });
});

describe("太乙已保存工作台与流派隔离", () => {
  const school = { jishen: "default", wenchang: "default", keJianChen: "default", sanji: "default", youshen: "default", shijiCoord: "default" };
  function source(): any {
    return {
      kind: "taiyi",
      name: "独立参考盘",
      recordType: "case",
      coreVersion: "taiyi-case-v1",
      calculatedAt: "2026-11-15T00:00:00Z",
      params: { ...fixture.cases[0].params, options: { style: 3, tn: 0, sex: 1, timeBasis: "direct", after23NewDay: 1, lateZiHourUseNextDay: 1, gameTheory: 0 } },
      result: fixture.cases[0].result,
      settings: { schema: "taiyi-case-v1", source: "backend", school },
    };
  }

  beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("rejects a missing center or repeated ring palace rather than exporting a partial saved pan", () => {
    const saved = source();
    expect(buildSavedTaiyiContext(saved).status).toBe("ready");
    for (const palace16 of [saved.result.palace16.slice(0, 16), saved.result.palace16.map((row: any) => ({ ...row, palace: "子" }))]) {
      const invalid = { ...saved, result: { ...saved.result, palace16 } };
      expect(buildSavedTaiyiContext(invalid).status).toBe("missing");
      expect(buildAiExportDocument({ kind: "taiyi", chart: invalid }).hasSnapshot).toBe(false);
    }
  });

  it("accepts an entered minute with omitted zero seconds while preserving the frozen reference pan", () => {
    const saved = source();
    const short = { ...saved, params: { ...saved.params, time: "12:00" } };
    expect(buildSavedTaiyiContext(short).status).toBe("ready");
    expect(buildSavedTaiyiContext(short).content).toContain("日期：1500-02-29 12:00:00");
    expect(buildSavedTaiyiContext({ ...short, params: { ...short.params, time: "12:01" } }).status).toBe("missing");
  });

  it("does not reuse a complete snapshot for another record or changed raw result", () => {
    const original = source();
    const frozen = freezeTaiyiCase(original, original.params, original.result, "backend", school)!;
    expect(frozen).toBeTruthy();
    const body = buildSavedTaiyiContext(frozen).content;
    saveTechniqueSnapshot("taiyi", body, taiyiSnapshotMeta(original, frozen));
    expect(taiyiCaseForArchive(original, resolveTechniqueSnapshotForChart("taiyi", original)).result).toEqual(original.result);
    for (const different of [{ ...original, id: "other-record" }, { ...original, result: { ...original.result, homeCal: -1 } }]) {
      expect(Boolean(resolveTechniqueSnapshotForChart("taiyi", different))).toBe(false);
      expect(() => taiyiCaseForArchive(different, resolveTechniqueSnapshotForChart("taiyi", original))).toThrow();
    }
  });

  it("rejects changed school metadata on a newly frozen workspace", () => {
    const original = source();
    const frozen = freezeTaiyiCase(original, original.params, original.result, "backend", school)!;
    expect(buildSavedTaiyiContext({ ...frozen, settings: { ...frozen.settings, school: { ...school, jishen: "逆" } } }).status).toBe("missing");
  });

  it("rebuilds palace16 and patches affected school sections without mutating the frozen base pan", () => {
    const original = source();
    const baseSections = structuredClone(original.result.sections);
    const basePalace16 = structuredClone(original.result.palace16);
    const selected = { jishen: "default", wenchang: "无重留", keJianChen: "default", sanji: "default", youshen: "default" };
    const pan = applyTaiyiSchool(original.result, selected).pan;
    expect(pan.homeCal).not.toBe(original.result.homeCal);
    expect(pan.sections).not.toEqual(baseSections);
    expect(pan.palace16).not.toEqual(basePalace16);
    expect(original.result.sections).toEqual(baseSections);
    expect(original.result.palace16).toEqual(basePalace16);
    const frozen = freezeTaiyiCase(original, original.params, pan, "backend", selected)!;
    const context = buildSavedTaiyiContext(frozen);
    expect(context.status).toBe("ready");
    expect(context.content).toContain("[流派与底盘口径]");
    expect(context.content).toContain("已按当前流派重算受影响神煞、主客定三算与将参落宫，并同步更新十六宫标记与对应章节断语。");
    expect(context.content).toContain(`流派覆盖：${pan._schoolNote}`);
    expect(context.content).toContain(`主算：${pan.homeCal}`);
    const patchedHome = pan.sections.find((section: any) => section.title === "主客定算")!.rows[0].value;
    expect(String(patchedHome)).toContain(String(pan.homeCal));
    expect(buildAiExportDocument({ kind: "taiyi", chart: frozen }).text).toContain(context.content);
    render(<TaiYiNativeBoard chart={frozen} />);
    expect(screen.getByTestId("taiyi-school-basis")).toHaveTextContent("已按当前流派重算受影响神煞、主客定三算与将参落宫，并同步更新十六宫标记与对应章节断语。");
  });

  it("leaves the default-school reference text unchanged", () => {
    const original = source();
    const context = buildSavedTaiyiContext(original);
    const content = buildTaiyiSnapshotText({
      ...original.result,
      options: { styleLabel: "时计太乙", accumLabel: "太乙统宗", methodLabel: "太乙统宗", methodSource: "《太乙統宗寶鑑》", sexLabel: "男", timeBasisLabel: "直接时间", daySwitchLabel: "23点算第二天", gameTheoryLabel: "关闭" },
    });
    expect(context.content).toBe(content);
  });

  it("shows a corrupt frozen workspace as unavailable until an explicit recast, without showing its old conclusion", () => {
    const original = source();
    const frozen = freezeTaiyiCase(original, original.params, original.result, "backend", school)!;
    const invalid = { ...frozen, params: { ...frozen.params, date: "1500-03-01" } };
    const network = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>(() => {}));
    render(<TaiYiNativeBoard chart={invalid} />);
    expect(Boolean(screen.queryByTestId("taiyi-backend-conclusion"))).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent("不一致");
    expect(network.mock.calls.filter(([url]) => String(url).includes("/charts/calculate"))).toEqual([]);
  });
});

const SIX_TABS_CHART = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 } };
const PAN_CACHE = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 }).pan as any;
const TABS = [
  { name: "概览", panel: "太乙概览" },
  { name: "十六宫", panel: "太乙十六宫页" },
  { name: "神煞", panel: "太乙神煞" },
  { name: "八门", panel: "太乙八门" },
  { name: "断法", panel: "太乙断法页" },
] as const;
const tab = (name: string) => screen.getByRole("tab", { name });

describe("太乙六页签 · 结构与可切换性", () => {
  it("常规盘的五个页签按参考顺序呈现，逐页切换只显示当前面板", () => {
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    for (const { name } of TABS) expect(tab(name)).toBeTruthy();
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    fireEvent.click(tab("十六宫"));
    const pan = PAN_CACHE;
    const rows = within(screen.getByRole("table", { name: "太乙十六宫" })).getAllByRole("row");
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    fireEvent.click(tab("神煞"));
    const pan = PAN_CACHE;
    const text = screen.getByLabelText("太乙神煞").textContent || "";
    const shiJing = Duanfa.computeShiJing(pan);
    expect(shiJing).toHaveLength(10);
    for (const item of shiJing) expect(text).toContain(`${item.name}·${item.at}`);
    for (const name of Object.keys(Duanfa.computeShenSuan(pan))) expect(text).toContain(name);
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    fireEvent.click(tab("八门"));
    const text = screen.getByLabelText("太乙八门").textContent || "";
    expect(text).toContain("八门与宿曜");
    expect(text).toContain("本盘暂未提供「八门与宿曜」数据");
    for (const fake of ["开门·大吉", "休门·大吉", "生门·大吉", "景门·小吉", "死门·大凶"]) expect(text).not.toContain(fake);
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
    for (const label of ["命局", "命宫", "身宫", "飞禄", "飞马", "黑符", "阳九 / 百六", "阳九行限", "百六行限", "十二命宫排列"]) expect(text).toContain(label);
    expect((text.match(/暂无数据/g) || []).length).toBeGreaterThanOrEqual(8);
    expect(text).toContain(lifePan.options.sexLabel);
    expect(text).toContain("本盘局式（时计基盘）");
    expect(text).toContain(lifePan.kook.text);
    expect(text).not.toMatch(/示例|示意|待补/);
  });

  it("非命法计类时不提供空的命法页签", () => {
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    expect(screen.queryByRole("tab", { name: "命法" })).toBeNull();
  });
});

describe("太乙六页签 · 断法完整保留", () => {
  it("断法、数理、格局、纳音和胜负来自本盘派生，保留可展开的中文盘文", () => {
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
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
    render(<TaiYiNativeBoard chart={SIX_TABS_CHART} />);
    expect(screen.getByRole("tablist", { name: "太乙面板页签" })).toHaveAttribute("data-tab-fill", "true");
    const clock = screen.getByRole("region", { name: "时空基准" });
    expect(clock).toHaveAttribute("data-slot", "card");
    expect(within(clock).getByText("当地时间", { selector: "dt" })).toBeVisible();
    fireEvent.click(tab("十六宫"));
    expect(screen.getByRole("table", { name: "太乙十六宫" })).toHaveAttribute("data-wrap", "true");
  });
});
