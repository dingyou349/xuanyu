import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { ConditionBuilder } from "../src/renderers/zeri/ConditionBuilder";
import { ZERI_CONDITION_REGISTRIES, compileUiTree, type ZeriUiNode } from "../src/renderers/zeri/zeriRegistries";
import * as QMSE from "../src/platform/zeri/qimenScanEngine.js";
import * as BZSE from "../src/platform/zeri/baziZeriScanEngine.js";
import * as TYSE from "../src/platform/zeri/taiyiZeriScanEngine.js";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";

/**
 * 择日外壳与十分册面板：
 *  · 外壳十个页签全部可用（两批均已接线；无「尚未移植」占位）；
 *  · 条件构造树（原版注册表编译、停用剔除、空数字框校验）；
 *  · 各分册真实值来自 platform/zeri 原版引擎（本测试用同函数现算对拍），缺参数显式「未取数」；
 *  · AI 快照：有真实结果才注册（id `zeri.scan`），缺参数不注册。
 */

beforeEach(() => {
  __resetAiSnapshots();
});

const DT = { dateStr: "2026-10-17", timeStr: "09:20", zone: "+08:00" };

const ALL_TABS = [
  "天星择日", "奇门择日", "黄历择日", "八字择日", "太乙择日",
  "紫微择日", "六壬择日", "三式择日", "七政择日", "印度择日",
];

describe("择日外壳（ZeriBoard）", () => {
  it("十个分册页签全部可用：无「尚未移植」占位，逐页签挂真实面板", async () => {
    render(<ZeriBoard {...DT} />);
    const tabs = within(screen.getByRole("tablist", { name: "择日分册" })).getAllByRole("tab");
    const labels = tabs.map((t) => t.textContent || "");
    for (const label of ALL_TABS) {
      expect(labels, `页签 ${label}`).toContain(label);
    }
    expect(screen.queryByText(/尚未移植/)).toBeNull();
    // 默认天星分册（条件构造就位）
    expect(await screen.findByText("征象搜索")).toBeVisible();
    expect(screen.queryByText("编译产物")).not.toBeInTheDocument();
    // 切到紫微分册：真实面板上屏（本时刻起盘卡），非占位说明
    fireEvent.click(screen.getByText("紫微择日"));
    expect(await screen.findByText("紫微盘（本时刻）")).toBeVisible();
  });

  it("逐页签切换到面板上屏（十字十盘）", async () => {
    render(<ZeriBoard {...DT} />);
    fireEvent.click(screen.getByText("奇门择日"));
    expect(await screen.findByText("奇门起盘")).toBeVisible();
    fireEvent.click(screen.getByText("八字择日"));
    expect(await screen.findByText("八字四柱")).toBeVisible();
    fireEvent.click(screen.getByText("太乙择日"));
    expect(await screen.findByText("太乙盘（时计）")).toBeVisible();
    fireEvent.click(screen.getByText("黄历择日"));
    expect(await screen.findByText("老黄历日课")).toBeVisible();
    fireEvent.click(screen.getByText("紫微择日"));
    expect(await screen.findByText("紫微盘（本时刻）")).toBeVisible();
    fireEvent.click(screen.getByText("六壬择日"));
    expect(await screen.findByText("六壬课盘（本时刻）")).toBeVisible();
    fireEvent.click(screen.getByText("三式择日"));
    expect(await screen.findByText("三式合一（本时刻三盘）")).toBeVisible();
    fireEvent.click(screen.getByText("七政择日"));
    expect(await screen.findByText("七政择日（原生 Swiss 星历）")).toBeVisible();
    fireEvent.click(screen.getByText("印度择日"));
    expect(await screen.findByText("印度择日（原生 Rust Jyotish）")).toBeVisible();
  });

  it("缺参数（无 dateStr/timeStr）显式「未取数」：十个分册如实标注缺什么", async () => {
    const view = render(<ZeriBoard />);
    // 天星：条件保持可编辑，缺时间时提供输入提示。
    await screen.findByText("征象搜索");
    expect(view.container.textContent).toContain("未取数");
    const snaps = collectMountedAiSnapshots();
    expect(snaps.some((s) => s.id === "zeri.scan" && s.text.includes("未取数"))).toBe(true);
    for (const tab of ["奇门择日", "八字择日", "太乙择日", "黄历择日", "紫微择日", "六壬择日", "三式择日", "七政择日", "印度择日"]) {
      __resetAiSnapshots();
      fireEvent.click(screen.getByText(tab));
      await within(screen.getByRole("tabpanel", { name: tab })).findAllByText(/未取数/);
      expect(view.container.textContent, `${tab} 未取数`).toContain("未取数");
      // 缺参数不注册快照（契约：无结果不注册）
      expect(collectMountedAiSnapshots(), `${tab} 缺参数不得注册快照`).toHaveLength(0);
    }
  });
});

describe("条件构造树（ConditionBuilder）", () => {
  it("allows the condition joiner to open by keyboard without selecting its parent row", () => {
    const registry = ZERI_CONDITION_REGISTRIES.bazi;
    const tree: ZeriUiNode = { ...registry.newGroup("all"), children: [registry.newLeaf("zhi_relation"), registry.newLeaf("zhi_relation")] };
    render(<ConditionBuilder registry={registry} tree={tree} onChange={() => {}} />);
    const joiner = screen.getByRole("combobox", { name: /条件连接方式/ });
    joiner.focus();
    expect(fireEvent.keyDown(joiner, { key: "Enter" })).toBe(true);
    // A real browser synthesizes the button click for Enter; jsdom does not.
    fireEvent.click(joiner);
    expect(joiner).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("option", { name: "或" })).toBeInTheDocument();
  });

  it("names each editable condition parameter", () => {
    const registry = ZERI_CONDITION_REGISTRIES.bazi;
    const tree: ZeriUiNode = { ...registry.newGroup("all"), children: [registry.newLeaf("zhi_relation")] };
    render(<ConditionBuilder registry={registry} tree={tree} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "参数…" }));
    expect(screen.getByRole("combobox", { name: "柱A" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "柱B" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "关系" })).toBeVisible();
  });

  it("原版注册表编译：默认树可编译，添加条件/停用/取反即时反映在编译产物上", () => {
    const registry = ZERI_CONDITION_REGISTRIES.qimen;
    let tree: ZeriUiNode = { ...registry.newGroup("all"), children: [registry.newLeaf("pattern_ji")] };
    const seen: string[] = [];
    const onChange = (next: ZeriUiNode) => { tree = next; };
    const view = render(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    expect(screen.getByText("1 条条件可搜索")).toBeVisible();
    // 添加条件
    fireEvent.click(screen.getByText("+ 添加条件"));
    view.rerender(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    expect(compileUiTree(registry, tree).enabledLeaves).toBe(2);
    // 停用第二行 → 编译只剩 1 条启用
    const enables = screen.getAllByText("启用");
    fireEvent.click(enables[1]);
    view.rerender(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    const outcome = compileUiTree(registry, tree);
    expect(outcome.enabledLeaves).toBe(1);
    expect(outcome.disabledLeaves).toBe(1);
    expect(screen.getByText(/停用 1 条/)).toBeTruthy();
  });

  it("空数字框红框 + 行内提示（emptyNumberFieldError 同判据），编译预览如实报错", () => {
    const registry = ZERI_CONDITION_REGISTRIES.tianxing;
    let tree: ZeriUiNode = { ...registry.newGroup("all"), children: [registry.newLeaf("aspect")] };
    const onChange = (next: ZeriUiNode) => { tree = next; };
    const view = render(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    fireEvent.click(screen.getByText("参数…"));
    view.rerender(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    const orbInput = view.container.querySelector('input[type="number"]') as HTMLInputElement;
    expect(orbInput).toBeTruthy();
    fireEvent.change(orbInput, { target: { value: "" } });
    view.rerender(<ConditionBuilder registry={registry} tree={tree} onChange={onChange} />);
    expect(screen.getAllByText(/不能留空/).length).toBeGreaterThan(0);
    expect(screen.getByText(/条件有误/)).toBeVisible();
  });

  it("全部分册注册表可比对（十家类型数全登记，十家全部在批且可编译默认树）", () => {
    expect(Object.keys(ZERI_CONDITION_REGISTRIES).length).toBe(10);
    for (const [key, registry] of Object.entries(ZERI_CONDITION_REGISTRIES)) {
      expect(Object.keys(registry.types).length, `${key} 条件类型`).toBeGreaterThanOrEqual(7);
      expect(registry.inBatch, `${key} 在批`).toBe(true);
      const outcome = compileUiTree(registry, { ...registry.newGroup("all"), children: [registry.newLeaf(Object.keys(registry.types)[0])] });
      expect(outcome.ok, `${key} 首个类型默认树`).toBe(true);
    }
  });
});

describe("五个分册面板：真实值 / AI 快照 / 未取数", () => {
  it("奇门面板：局/值符/九宫来自 computeQimenScanPan 现算值；快照 id=zeri.scan", async () => {
    const seeds = QMSE.buildQimenScanSeeds(2026, 2026, "+08:00");
    const expected = QMSE.computeQimenScanPan(
      { zone: "+08:00", ad: 1 },
      { paiPanType: 3, school: "转盘", qijuMethod: "zhirun", timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 },
      seeds, "2026-10-17", "09:20:00",
    );
    expect(expected).toBeTruthy();
    const view = render(<ZeriBoard {...DT} initialTab="qimenzeri" />);
    await screen.findByText("奇门起盘");
    expect(view.container.textContent).toContain(expected.juText);
    const firstCell = expected.cells[0];
    expect(view.container.textContent).toContain(`${firstCell.palaceName}宫`);
    expect(view.container.textContent).toContain(firstCell.door);
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("奇门");
    expect(snaps[0].text).toContain(expected.juText);
    expect(snaps[0].text).toContain(`值符：${expected.zhiFu}`);
  });

  it("八字面板：四柱干支来自 computeBaziScanPan 现算值", async () => {
    const expected = BZSE.computeBaziScanPan(
      { zone: "+08:00", ad: 1 },
      { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年" },
      "2026-10-17", "09:20:00",
    );
    expect(expected).toBeTruthy();
    const view = render(<ZeriBoard {...DT} initialTab="bazizeri" />);
    await screen.findByText("八字四柱");
    const dayGz = expected.four.day.ganzi || expected.four.day.ganZhi;
    expect(view.container.textContent).toContain(`${dayGz}　纳音`);
    const snaps = collectMountedAiSnapshots();
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].text).toContain(dayGz);
  });

  it("太乙面板：局与落宫来自 computeTaiyiScanPan 现算值", async () => {
    const expected = TYSE.computeTaiyiScanPan({ zone: "+08:00", ad: 1 }, { tn: 0, after23NewDay: 0, lateZiHourUseNextDay: 1 }, "2026-10-17", "09:20:00");
    expect(expected).toBeTruthy();
    const view = render(<ZeriBoard {...DT} initialTab="taiyizeri" />);
    await screen.findByText("太乙盘（时计）");
    expect(view.container.textContent).toContain(expected.kook.text);
    expect(view.container.textContent).toContain(`（数 ${expected.taiyiNum ?? "—"}）`);
    const snaps = collectMountedAiSnapshots();
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].text).toContain(expected.kook.text);
  });

  it("黄历面板：建除/值宿/宜忌来自 buildHuangliDay 现算值，判读树逐叶实值", async () => {
    const day: any = buildHuangliDay(2026, 10, 17, 12);
    const view = render(<ZeriBoard {...DT} initialTab="huanglizeri" />);
    await screen.findByText("老黄历日课");
    expect(view.container.textContent).toContain(day.jianchu.name);
    expect(view.container.textContent).toContain(day.xiu.name);
    const snaps = collectMountedAiSnapshots();
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].text).toContain(day.jianchu.name);
    expect(snaps[0].text).toContain("建除");
  });

  it("天星面板：条件编译为原版 compileTree 产物；找局工作台接线，无结果时快照显式未取数", async () => {
    render(<ZeriBoard {...DT} initialTab="tianxing" />);
    expect(await screen.findByText(/已选 \d+ 条条件/)).toBeVisible();
    expect(screen.queryByText(/编译通过|compile 产物/)).toBeNull();
    // 真值链已接线：找局工作台消费原生 electionscan/scan（runSegmentedRemoteScan 分段）
    expect(screen.getByText("找局工作台（逐月分段扫描）与命中区间")).toBeTruthy();
    const snaps = collectMountedAiSnapshots();
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].text).toContain("未取数");
    expect(snaps[0].text).toContain("compileTree");
  });
});

