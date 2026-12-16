import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TongSheFaPanel, __resetTongSheFaDrafts } from "../src/renderers/tongshefa/TongSheFaPanel";
import { computeTongSheFa, DEFAULT_SELECTION } from "../src/platform/tongshefa/compute";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
// [task-17] collectAiSnapshots() 现会并入 techniqueSnapshots 的持久化模块快照（原版 moduleAiSnapshot 语义：
// 出盘即存、跨页可挂载）。故测试隔离需同时清空它；「unmount 后不再注册」仍以挂载视图断言，原意不变。
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { techniqueContentStore } from "../src/ai/techniqueContentSettings";
import { writeFileSync } from "node:fs";
import { shortTongSheFaName, tongSheFaChoices, tongSheFaPlan } from "../../scripts/audit/lib/technique-workbench-choices.mjs";

const archive = vi.hoisted(() => ({ saveLocal: vi.fn() }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: archive }));

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

/**
 * 统摄法真实工作台：起局输入（四位置选八卦）→ 统摄盘（本卦/互潜/错亲）与
 * 三十二观/三界/爻位/纳甲筮法四页签，全部字段来自原版逐字引擎实算（金标见 parity 套件）；
 * 非法/缺失输入回落技法默认起局且下拉如实显示；AI 快照只注册真实结果。
 */

beforeEach(() => {
  __resetTongSheFaDrafts();
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  techniqueContentStore.reset();
  archive.saveLocal.mockReset();
  archive.saveLocal.mockResolvedValue({ id: "case" });
});

const defaultChart = { kind: "tongshefa", name: "统摄法", params: { options: { ...DEFAULT_SELECTION } } };

it("逐项实际改选四个八卦控件，绑定三个盘面和完整挂载快照", async () => {
  techniqueContentStore.save({ "tongshefa:爻位": true });
  render(<TongSheFaPanel chart={defaultChart} />);
  const rows = [];
  for (const item of tongSheFaPlan) {
    const controls = () => Object.fromEntries(Object.entries(tongSheFaChoices).map(([field, label]) => {
      const text = screen.getByRole("combobox", { name: label }).textContent?.trim() ?? "";
      const value = /^[☰☱☲☳☴☵☶☷]\s+([乾兑离震巽坎艮坤])/.exec(text)?.[1];
      expect(value, `${label}: ${text}`).toBeTruthy();
      return [field, value];
    }));
    const before = controls();
    expect(before[item.field]).not.toBe(item.value);
    const label = tongSheFaChoices[item.field];
    fireEvent.click(screen.getByRole("combobox", { name: label }));
    const offered = screen.getAllByRole("option");
    const option = offered.find(node => node.textContent?.trim().endsWith(`（${item.value}）`));
    expect(option, item.id).toBeDefined();
    const choices = offered.map(node => node.textContent?.trim());
    fireEvent.pointerDown(option!, { pointerType: "mouse" });
    fireEvent.click(option!);
    const selection = controls();
    expect(selection).toEqual(item.selection);
    const panels = Object.fromEntries(["本卦", "互潜", "错亲"].map(title => {
      const panel = screen.getByLabelText(`统摄盘·${title}`);
      const names = [...panel.querySelectorAll(".tongshefa-hexagrams strong")].map(el => shortTongSheFaName(el.textContent ?? ""));
      const stacks = [...panel.querySelectorAll("tbody [role=img]")].map(el => el.getAttribute("aria-label")?.replace(/^自上而下 /, ""));
      expect(names, title).toHaveLength(2);
      expect(stacks, title).toHaveLength(4);
      return [title, { names, stacks }];
    }));
    const mounted = collectMountedAiSnapshots();
    const saved = loadTechniqueSnapshot("tongshefa")?.content;
    expect(mounted).toHaveLength(1);
    expect(mounted[0].id).toBe("tongshefa.pan");
    expect(mounted[0].text).toBe(saved);
    rows.push({ id: item.id, before, choices, selection, panels, snapshot: saved });
  }
  if (process.env.XUANYU_WORKBENCH_CHOICE_OUTPUT) {
    writeFileSync(process.env.XUANYU_WORKBENCH_CHOICE_OUTPUT, JSON.stringify(rows), { flag: "wx" });
  }
}, 30_000);

describe("统摄法面板 · 统摄盘与起局输入", () => {
  it("占时使用紧凑输入，改变上下文不重起统摄盘", () => {
    render(<TongSheFaPanel chart={{ ...defaultChart, params: { ...defaultChart.params,
      date:"1990-01-01", time:"12:00:00", zone:"+08:00", latitude:30, longitude:120 } }} />);
    const board = screen.getByLabelText("统摄盘·本卦").textContent;
    expect(screen.queryByRole("group", {name:"统摄法时间微调"})).toBeNull();
    fireEvent.doubleClick(screen.getByRole("button", {name:"统摄法时间"}));
    fireEvent.change(screen.getByRole("textbox", {name:"统摄法快捷时间"}), {target:{value:"20010203131415"}});
    expect(screen.getByRole("button", {name:"统摄法时间"})).toHaveTextContent("2001-02-03 13:14:15");
    expect(screen.getByLabelText("统摄盘·本卦").textContent).toBe(board);
  });

  it("推演页签为每项提供双向关联并可用方向键切换", async () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    const list = screen.getByRole("tablist", { name: "统摄法推演页签" });
    const tabs = within(list).getAllByRole("tab");
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls")!);
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
    expect(tabs[1]).toHaveFocus();
  });
  it("默认起局渲染本卦/互潜/错亲三盘与左右卦名（与引擎结果同源）", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    const result = computeTongSheFa(DEFAULT_SELECTION);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(screen.getByLabelText("统摄法真实排盘")).toBeTruthy();
    for (const [panel, leftHex, rightHex] of [
      ["统摄盘·本卦", result.model.baseLeft, result.model.baseRight],
      ["统摄盘·互潜", result.model.mutualLeft, result.model.mutualRight],
      ["统摄盘·错亲", result.model.oppositeLeft, result.model.oppositeRight],
    ] as Array<[string, any, any]>) {
      const el = screen.getByLabelText(panel);
      expect(el.textContent, `${panel} 左卦`).toContain(leftHex.gua.name);
      expect(el.textContent, `${panel} 右卦`).toContain(rightHex.gua.name);
      const table = el.querySelector("table");
      expect(table, `${panel} 须为矩阵表`).toBeTruthy();
      expect(table!.querySelectorAll("tbody tr"), `${panel} 六行结构`).toHaveLength(6);
    }
    expect(screen.getByLabelText("统摄盘·本卦").textContent).toContain("风雷益");
    expect(screen.getByLabelText("统摄盘·本卦").textContent).toContain("地雷复");
    expect(screen.getByLabelText("统摄盘·互潜").textContent).toContain("山地剥");
    expect(screen.getByLabelText("统摄盘·错亲").textContent).toContain("雷风恒");
  });

  it("改选太阴八卦后统摄盘按引擎实算更新", async () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    await choose("太阴·本体", "☰天（乾）");
    const expected = computeTongSheFa({ ...DEFAULT_SELECTION, taiyin: "乾" });
    expect(expected.ok).toBe(true);
    if (!expected.ok) return;
    const el = screen.getByLabelText("统摄盘·本卦");
    expect(el.textContent).toContain(expected.model.baseLeft.gua.name);
    expect(el.textContent).toContain(expected.model.baseRight.gua.name);
    expect(screen.getByRole("combobox", { name: "太阴·本体" }).textContent).toContain("乾");
  });

  it("chart 缺参数/非法卦名回落默认起局，下拉如实显示且不出现 undefined/NaN", () => {
    const { container } = render(
      <TongSheFaPanel chart={{ kind: "tongshefa", params: { options: { taiyin: "龍", taiyang: 42 } } }} />,
    );
    expect(screen.getByRole("combobox", { name: "太阴·本体" }).textContent).toContain("巽");
    expect(screen.getByRole("combobox", { name: "太阳·方法" }).textContent).toContain("坤");
    expect(container.textContent).not.toContain("undefined");
    expect(container.textContent).not.toContain("NaN");
  });

  it("无 chart 也能起局（技法默认起局，不取时间）", () => {
    const bare = render(<TongSheFaPanel />);
    expect(bare.container.textContent).toContain("风雷益");
    expect(screen.getByRole("combobox", { name: "少阳·认识" }).textContent).toContain("震");
  });

  it("盘面边框开关同步切换三盘的网格线", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    const stage = within(screen.getByRole("main", { name: "统摄法盘面" }));
    const tables = stage.getAllByRole("table");
    const toggle = stage.getByRole("switch", { name: "显示边框" });
    expect(tables).toHaveLength(3);
    expect(toggle).toBeChecked();
    const before = tables.map(table => table.textContent);
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    for (const table of tables) expect(table).toHaveAttribute("data-gridlines", "hidden");
    expect(tables.map(table => table.textContent)).toEqual(before);
    fireEvent.click(toggle);
    for (const table of tables) expect(table).toHaveAttribute("data-gridlines", "visible");
  });
});

describe("统摄法面板 · 四推演页签字段对齐原版", () => {
  it("三十二观：四位置卡与 OBSERVE_32 同源取文", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    expect(screen.getByText(/太阴·本体：☴风/)).toBeTruthy();
    expect(screen.getByText(/太阳·方法：☷地/)).toBeTruthy();
    expect(screen.getByText("怎样看待万物本质：")).toBeTruthy();
    expect(screen.getByText("邂逅的一切，皆是鲜活的体验，它不可分析、无法言说。")).toBeTruthy();
    expect(screen.getByText(/自然规律威压，社会关系禁锢，唯有逆流抗争，才可求真知。/)).toBeTruthy();
  });

  it("三界：三界说明 + 八卦全文（选中位置标签）", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    fireEvent.click(screen.getByRole("tab", { name: "三界" }));
    expect(screen.getByText("三爻（天界）")).toBeTruthy();
    expect(screen.getByText(/此爻代表【至高的存在】/)).toBeTruthy();
    expect(screen.getByText("八卦全文（固定显示全部八卦）：")).toBeTruthy();
    // 选中的三卦（巽/坤/震）标注所在位置；巽只出现在太阴位
    const detail = within(screen.getByRole("tabpanel", { name: "三界" }));
    expect(detail.getAllByText("太阴·本体").length).toBe(1);
    expect(detail.getAllByText("太阳·方法").length).toBe(1);
    expect(detail.getAllByText("少阳·认识").length + detail.getAllByText("少阴·宇宙").length).toBe(2);
    // 坤：三界皆阴；乾：三界皆阳
    expect(screen.getByText("三界阴阳：天界阴 · 人界阴 · 地界阴")).toBeTruthy();
    expect(screen.getByText("三界阴阳：天界阳 · 人界阳 · 地界阳")).toBeTruthy();
  });

  it("爻位：逐爻取舍判语与取舍总览（与快照同源）", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    fireEvent.click(screen.getByRole("tab", { name: "爻位" }));
    expect(screen.getByText("6爻：无上")).toBeTruthy();
    expect(screen.getByText(/左侧益卦，思想上/)).toBeTruthy();
    expect(screen.getByText("6爻（神明）为阳（否）。我蔑视【超然物外的神明】。")).toBeTruthy();
    expect(screen.getByText("6爻（规训）为阴（认）。我看重【规矩与训戒】。")).toBeTruthy();
    expect(screen.getByText("取舍总览")).toBeTruthy();
    expect(screen.getByText("我看重")).toBeTruthy();
    expect(screen.getByText("我蔑视")).toBeTruthy();
    expect(screen.getAllByText(/思想·本真：本质或真理/).length).toBeGreaterThan(0);
  });

  it("纳甲筮法：主关系/五行展开/五友/大局/世应/升降/爻变", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    fireEvent.click(screen.getByRole("tab", { name: "纳甲筮法" }));
    const result = computeTongSheFa(DEFAULT_SELECTION);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(screen.getByText(result.model.mainRelation)).toBeTruthy();
    expect(screen.getByText(new RegExp(result.model.mainRelationLabel))).toBeTruthy();
    expect(screen.getByText(new RegExp(`左卦：${result.model.leftElem}（思想） · ${result.model.leftHouseLabel}`))).toBeTruthy();
    const table = screen.getByRole("table", { name: "左右卦五行展开" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(screen.getByText(/鬼=压力与拘束/)).toBeTruthy();
    expect(screen.getByText(/世爻=着眼点；应爻=吸引点。/)).toBeTruthy();
    expect(screen.getByText("五友：左卦为主")).toBeTruthy();
    expect(screen.getByText("五友：右卦为主")).toBeTruthy();
    expect(screen.getByText("大局")).toBeTruthy();
    expect(screen.getByText("升降")).toBeTruthy();
    expect(screen.getByText("爻变")).toBeTruthy();
    // 默认盘左卦六穿、右卦六合（金标 fields.leftBigPattern/rightBigPattern.type）
    expect(screen.getByText("左卦：六穿")).toBeTruthy();
    expect(screen.getByText("右卦：六合")).toBeTruthy();
    // 爻变：默认盘 6/5 爻有变
    expect(screen.getByText("6爻有变")).toBeTruthy();
    expect(screen.getByText("4爻不变")).toBeTruthy();
  });
});

describe("统摄法面板 · AI 快照只注册真实结果", () => {
  it("挂载与持久化快照共用内容选择，保留完整原文及改选后的结果", async () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    const expected = computeTongSheFa(DEFAULT_SELECTION);
    expect(expected.ok).toBe(true);
    if (!expected.ok) return;
    expect(loadTechniqueSnapshot("tongshefa")?.content).toBe(expected.snapshot);
    expect(expected.snapshot).toContain("【爻位】");
    expect(collectMountedAiSnapshots()[0].text).not.toContain("【爻位】");
    expect(collectAiSnapshots().map(snapshot => snapshot.id)).toEqual(["tongshefa.pan"]);

    techniqueContentStore.save({ "tongshefa:爻位": true });
    expect(collectAiSnapshots()[0].text).toBe(expected.snapshot);
    await choose("太阳·方法", "☲火（离）");
    const snaps = collectAiSnapshots();
    const updated = computeTongSheFa({ ...DEFAULT_SELECTION, taiyang: "离" });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(snaps).toHaveLength(1);
    expect(snaps[0].text).toBe(updated.snapshot);
    expect(snaps[0].text).not.toBe(expected.snapshot);
    techniqueContentStore.reset();
  });

  it("卸载后快照注销（无结果不留存）", () => {
    const view = render(<TongSheFaPanel chart={defaultChart} />);
    expect(collectAiSnapshots()).toHaveLength(1);
    view.unmount();
    expect(collectMountedAiSnapshots()).toHaveLength(0);
    expect(collectAiSnapshots().map(snapshot => snapshot.id)).toEqual(["tongshefa"]);
  });

  it("快照文本含原版推演段：本卦/六爻/潜藏/亲和/三十二观/世应/五行关系/五友/大局与动变", () => {
    render(<TongSheFaPanel chart={defaultChart} />);
    const text = collectAiSnapshots()[0].text;
    for (const anchor of ["【本卦】", "【六爻】", "【潜藏】", "【亲和】", "【三十二观】", "【世应】", "【五行关系】", "【五友】", "【大局与动变】"]) {
      expect(text).toContain(anchor);
    }
  });
});


describe("统摄法事盘", () => {
  it("占问时地只作事盘上下文，保存当前四卦与调整后的时地", async () => {
    const chart = { ...defaultChart, coreVersion: "source-v1", calculatedAt: "2026-01-01T00:00:00Z",
      params: { ...defaultChart.params, date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" } };
    render(<TongSheFaPanel chart={chart} />);
    const before = screen.getByLabelText("统摄盘·本卦").textContent;
    fireEvent.doubleClick(screen.getByRole("button", { name: "统摄法时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "统摄法快捷时间" }), { target: { value: "19900101120400" } });
    expect(screen.getByRole("button", { name: "统摄法时间" }).textContent).toContain("12:04:00");
    expect(screen.getByLabelText("统摄盘·本卦").textContent).toBe(before);
    await choose("太阴·本体", "☰天（乾）");
    fireEvent.click(screen.getByRole("button", { name: "保存为事盘" }));
    fireEvent.change(screen.getByLabelText("事件名称"), { target: { value: "示例事盘" } });
    fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
    await waitFor(() => expect(archive.saveLocal).toHaveBeenCalledOnce());
    const [saved, metadata] = archive.saveLocal.mock.calls[0];
    expect(saved.params).toMatchObject({ date: "1990-01-01", time: "12:04:00", zone: "+08:00", latitude: 30, longitude: 120,
      options: { ...DEFAULT_SELECTION, taiyin: "乾" } });
    expect(saved.result.selection.taiyin).toBe("乾");
    expect(saved.result.snapshot).toBe((computeTongSheFa({ ...DEFAULT_SELECTION, taiyin: "乾" }) as any).snapshot);
    expect(metadata).toMatchObject({ recordType: "case", name: "示例事盘" });
  });
});


it("同一工作区切换子技法后保留卦象和占问时地，换另一盘时不沿用", async () => {
  const chart = { ...defaultChart, coreVersion: "source-v1", calculatedAt: "2026-01-01T00:00:00Z",
    params: { ...defaultChart.params, date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" } };
  const view = render(<TongSheFaPanel chart={chart} />);
  await choose("太阴·本体", "☰天（乾）");
  fireEvent.doubleClick(screen.getByRole("button", { name: "统摄法时间" }));
  fireEvent.change(screen.getByRole("textbox", { name: "统摄法快捷时间" }), { target: { value: "19900101120400" } });
  fireEvent.click(screen.getByRole("tab", { name: "三界" }));
  view.unmount();
  const restored = render(<TongSheFaPanel chart={{ ...chart }} />);
  expect(screen.getByRole("combobox", { name: "太阴·本体" }).textContent).toContain("乾");
  expect(screen.getByRole("button", { name: "统摄法时间" }).textContent).toContain("12:04:00");
  expect(screen.getByRole("tab", { name: "三界" }).getAttribute("aria-selected")).toBe("true");
  restored.rerender(<TongSheFaPanel chart={{ ...chart, params: { ...chart.params, date: "1991-01-01" } }} />);
  expect(screen.getByRole("combobox", { name: "太阴·本体" }).textContent).toContain("巽");
  expect(screen.getByRole("button", { name: "统摄法时间" }).textContent).toContain("12:00:00");
});
