import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readZeriScanMoment, setZeriScanMoment } from "./helpers/zeriTime";
import localWorkbenchReference from "./fixtures/zeri-local-workbench-reference.json";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { ZeriScanWorkbench } from "../src/renderers/zeri/ZeriScanWorkbench";
import { ZeriBoard, buildZeriAdoptPatch } from "../src/renderers/zeri/ZeriBoard";
import { QimenZeriPanel } from "../src/renderers/zeri/QimenZeriPanel";
import { BaziZeriPanel } from "../src/renderers/zeri/BaziZeriPanel";
import { HuangliZeriPanel } from "../src/renderers/zeri/HuangliZeriPanel";
import { TianxingZeriPanel } from "../src/renderers/zeri/TianxingZeriPanel";
import { ZiweiZeriPanel } from "../src/renderers/zeri/ZiweiZeriPanel";
import { LiurengZeriPanel } from "../src/renderers/zeri/LiurengZeriPanel";
import { SanshiZeriPanel } from "../src/renderers/zeri/SanshiZeriPanel";
import { TaiyiZeriPanel } from "../src/renderers/zeri/TaiyiZeriPanel";
import * as SS from "../src/platform/zeri/schemeStore.js";
import * as QMSE from "../src/platform/zeri/qimenScanEngine.js";
import * as QMCT from "../src/platform/zeri/qimenConditionTypes.js";
import * as BZSE from "../src/platform/zeri/baziZeriScanEngine.js";
import * as HLSE from "../src/platform/zeri/huangliZeriScanEngine.js";
import * as HLCT from "../src/platform/zeri/huangliZeriConditionTypes.js";
import {
  ZERI_CONDITION_REGISTRIES,
  compileUiTree,
  defaultTreeFor,
  type ZeriUiNode,
} from "../src/renderers/zeri/zeriRegistries";

/**
 * 择日「找局工作台」+ 方案库（本批新增能力）：
 *  · 逐时辰/逐日扫描=真实 platform/zeri 引擎结果（本测试同函数现算对拍，绝不示例行）；
 *  · 进度回调透传 + 扫描中进度上屏 + 取消/失败显式；
 *  · 结果行点击=本面板内按该时刻重新起盘预览（移动端不回写宿主；预览盘=真实引擎在 pick 时刻现算）；
 *  · 冻结纪律（原版）：找局瞬间冻结 时间/地点/参数/条件，跳盘/判读恒用冻结值，改输入后「上一次找局」警示；
 *  · 方案库：原版 schemeStore 实例（qimenZeriSchemeStore…）save/load/rename/delete/export/import
 *    与格式不符 mismatchMsg 显式拒绝；
 *  · 天星分册保持显式「需后端（/electionscan）」，不在本地近似扫描；
 *  · AI 快照 `zeri.scan` 只在有真实结果时注册；找局后附冻结命中段。
 */

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

const DT = { dateStr: "2026-10-17", timeStr: "09:20", zone: "+08:00" };

const QIMEN_OPTIONS = {
  paiPanType: 3, school: "转盘", qijuMethod: "zhirun", timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1,
};

/** 局象全九局树（恒命中，用于对拍行折叠/徽章）。 */
function qimenAllJuTree(): ZeriUiNode {
  return {
    kind: "group",
    children: [{
      kind: "leaf",
      type: "ju_info",
      params: { dun: "", juShu: ["一", "二", "三", "四", "五", "六", "七", "八", "九"], sanYuan: [] },
    }],
  } as ZeriUiNode;
}

function huangliAllTermsTree(): ZeriUiNode {
  return {
    kind: "group",
    children: [{
      kind: "leaf",
      type: "yi_has",
      params: { values: HLCT.HUANGLI_TERM_OPTIONS.map((o: any) => o.value), matchMode: "any" },
    }],
  } as ZeriUiNode;
}

function cfgFromInputs(): { startDate: string; startTime: string; endDate: string; endTime: string } {
  const start = readZeriScanMoment("起始"), end = readZeriScanMoment("结束");
  return { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
}

function qimenWorkbenchProps(overrides: Record<string, unknown> = {}) {
  return {
    label: "奇门择日",
    registry: ZERI_CONDITION_REGISTRIES.qimen,
    uiTree: qimenAllJuTree(),
    options: QIMEN_OPTIONS,
    zone: "+08:00",
    seedDate: "2026-10-17",
    runScan: QMSE.scanQimen as any,
    explainAt: QMSE.explainQimenAt as any,
    badgeColumns: [{ label: "局", pick: (row: any) => String(row.juText || "—") }],
    schemeStore: SS.qimenZeriSchemeStore as any,
    schemeFileLabel: "奇门择日方案",
    onPreviewMoment: vi.fn(),
    ...overrides,
  };
}

const localPanels = {
  奇门: QimenZeriPanel,
  黄历: HuangliZeriPanel,
  八字: BaziZeriPanel,
  太乙: TaiyiZeriPanel,
  紫微: ZiweiZeriPanel,
  六壬: LiurengZeriPanel,
  三式: SanshiZeriPanel,
};
const localCases = Object.entries(localWorkbenchReference.cases).map(([name, reference]) => ({
  name,
  reference,
  Panel: localPanels[name as keyof typeof localPanels],
}));

describe("星阙择日本地分册工作台回放", () => {
  beforeEach(() => vi.setSystemTime(new Date(2026, 10, 20, 12)));

  it.each(localCases)("$name 默认条件、全部命中区间、详情与起盘时刻", async ({ name, reference, Panel }) => {
    const pick = vi.fn();
    const daily = name === "黄历";
    const qimen = name === "奇门";
    const chart = qimen
      ? { params: { latitude: 26.066666666666666, longitude: 119.31666666666666, cityName: "福州" } }
      : { params: { latitude: 30, longitude: 120, cityName: "杭州" } };
    const initialScanOptions = qimen || name === "八字" ? { timeAlg: 0 } : undefined;
    render(<Panel {...{ compact: true, chart, dateStr: "1990-01-01", timeStr: "12:00:00", zone: "+08:00",
      initialScanOptions, onPickDate: pick, onPickSearch: pick }} />);
    expect(screen.getByRole("button", { name: `选择${reference.condition}` })).toBeInTheDocument();
    expect(readZeriScanMoment("起始").date).toBe("2026-11-20");
    if (!daily) {
      expect(screen.getByRole("spinbutton", { name: "找局纬度" })).toHaveValue(qimen ? chart.params.latitude : 39.9);
      expect(screen.getByRole("spinbutton", { name: "找局经度" })).toHaveValue(qimen ? chart.params.longitude : 116.46);
    }
    fireEvent.click(screen.getByRole("button", { name: reference.preset }));
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await screen.findByText(new RegExp(`共 ${reference.rows.length} 个(?:时段|日段)`), {}, { timeout: 20000 });

    const result = within(screen.getByRole("tabpanel", { name: /找局结果/ }));
    const moments = result.getAllByRole("button", { name: /^2026-/ });
    expect(moments.map(button => button.textContent)).toEqual(reference.rows.flat());
    expect(result.getAllByText(new RegExp(reference.badge))).not.toHaveLength(0);
    fireEvent.click(result.getAllByRole("button", { name: "详情 ▼" })[0]);
    expect(await result.findByText((_text, element) => element?.tagName === "DIV" &&
      element.childElementCount === 0 &&
      (element.textContent?.includes(`实际 ${reference.detail} ✓`) ?? false))).toBeInTheDocument();

    const expectPick = (moment: string) => {
      if (daily) expect(pick).toHaveBeenLastCalledWith(moment);
      else expect(pick).toHaveBeenLastCalledWith(expect.objectContaining({
        moment,
        dateStr: moment.slice(0, 10), timeStr: moment.slice(11), zone: "+08:00",
        latitude: qimen ? chart.params.latitude : 39.9, longitude: qimen ? chart.params.longitude : 116.46,
        ...(name === "八字" ? { lonDms: "116e28" } : {}),
      }), expect.any(Object));
    };
    fireEvent.click(moments[0]);
    expectPick(reference.startPick);
    if ("endPick" in reference) {
      fireEvent.click(moments[1]);
      expectPick(reference.endPick);
    }
    fireEvent.click(result.getAllByRole("button", { name: "采用" })[0]);
    expectPick(reference.startPick);
  }, 30000);

  it.each(localCases)("$name 拦截倒置和超上限区间", async ({ name, Panel }) => {
    const daily = name === "黄历";
    render(<Panel compact dateStr="2026-11-20" timeStr="12:00:00" zone="+08:00" />);
    const search = () => fireEvent.click(screen.getByRole("button", { name: "找局" }));
    setZeriScanMoment("结束", { date: "2026-11-19" });
    search();
    expect(await screen.findByRole("alert")).toHaveTextContent(daily
      ? "时间范围无效:结束须不早于起始"
      : "时间范围无效:结束须晚于起始");

    fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
    setZeriScanMoment("结束", { date: "2032-01-01", time: "00:00" });
    search();
    expect(await screen.findByRole("alert")).toHaveTextContent(daily
      ? "跨度 1869 天超上限 1830 天"
      : "跨度 1868 天超上限 1830 天");

    fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
    setZeriScanMoment("结束", { date: "2026-11-20", time: "00:00" });
    search();
    if (daily) {
      expect(await screen.findByText(/共 1 个日段/)).toBeInTheDocument();
      expect(screen.queryByRole("alert")).toBeNull();
    } else {
      expect(await screen.findByRole("alert")).toHaveTextContent("时间范围无效:结束须晚于起始");
    }
  });

  it.each([
    ["00000101000000", "年份不能为 0000"],
    ["20261301000000", "月份须在 01–12（输入 13）"],
    ["20260230000000", "2026 年 2 月只有 28 天（输入 30）"],
    ["20261120240000", "小时须在 00–23（输入 24）"],
    ["20261120126000", "分钟须在 00–59（输入 60）"],
    ["20261120120060", "秒须在 00–59（输入 60）"],
  ])("拒绝无效快捷时间 %s，并保留上一次有效起点", (digits, error) => {
    render(<BaziZeriPanel compact dateStr="2026-11-20" />);
    const start = screen.getByRole("button", { name: "找局起始" });
    fireEvent.doubleClick(start);
    const quick = screen.getByLabelText("找局起始快捷时间");
    fireEvent.change(quick, { target: { value: digits } });
    fireEvent.keyDown(quick, { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent(`快捷时间无效：${error}`);
    fireEvent.keyDown(quick, { key: "Escape" });
    expect(readZeriScanMoment("起始")).toEqual({ date: "2026-11-20", time: "00:00" });
  });

  it.each(localCases)("$name 没有可用条件时提示并禁用找局", ({ Panel }) => {
    render(<Panel compact dateStr="2026-11-20" />);
    fireEvent.click(screen.getByRole("button", { name: /^删除$/ }));
    expect(screen.getAllByText(/请先添加至少一条征象条件/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "找局" })).toBeDisabled();
  });
});

describe("找局工作台（ZeriScanWorkbench，真实引擎）", () => {
  it("扫描范围单击展开日期时分，双击快捷输入后以分钟精度提交", () => {
    const runScan = vi.fn((_args: any) => new Promise(() => {}));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ runScan }) as any)} />);
    const end = screen.getByRole("button", { name: "找局结束" });
    fireEvent.click(end);
    expect(screen.getByLabelText("找局结束时间编辑器")).toBeInTheDocument();
    expect(screen.getByLabelText("分钟")).toBeInTheDocument();
    expect(screen.queryByLabelText("秒")).toBeNull();
    fireEvent.doubleClick(end);
    fireEvent.change(screen.getByLabelText("找局结束快捷时间"), { target: { value: "20261019123045" } });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    expect(runScan.mock.calls[0][0].cfg).toEqual({ startDate: "2026-10-17", startTime: "00:00", endDate: "2026-10-19", endTime: "12:30" });
  });

  it("黄历扫描范围只编辑日期，快速输入不会引入时分", () => {
    const runScan = vi.fn((_args: any) => new Promise(() => {}));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ label: "黄历择日", step: "daily", needsGeo: false, runScan }) as any)} />);
    const end = screen.getByRole("button", { name: "找局结束" });
    fireEvent.click(end);
    expect(screen.getByLabelText("日期")).toBeInTheDocument();
    expect(screen.queryByLabelText("小时")).toBeNull();
    fireEvent.doubleClick(end);
    fireEvent.change(screen.getByLabelText("找局结束快捷时间"), { target: { value: "20261019" } });
    fireEvent.keyDown(screen.getByLabelText("找局结束快捷时间"), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    expect(runScan.mock.calls[0][0].cfg).toEqual({ startDate: "2026-10-17", endDate: "2026-10-19" });
  });

  it("常规范围预设从今日开始，整日包含最后一天", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 18, 12, 0, 0));
    const runScan = vi.fn((_args: any) => new Promise(() => {}));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ seedDate: "2020-01-01", runScan }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name: "7天" }));
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    expect(runScan.mock.calls[0][0].cfg).toEqual({ startDate: "2026-11-18", startTime: "00:00", endDate: "2026-11-24", endTime: "23:59" });
  });

  it.each([
    ["本月", "2026-12-17"], ["三月", "2027-02-16"],
    ["半年", "2027-05-19"], ["一年", "2027-11-17"],
  ])("黄历 %s 预设是从今日起的包含首日日期范围", (name, endDate) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 18, 12, 0, 0));
    const runScan = vi.fn((_args: any) => new Promise(() => {}));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ label: "黄历择日", seedDate: "2020-01-01", step: "daily", needsGeo: false, runScan }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name }));
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    expect(runScan.mock.calls[0][0].cfg).toEqual({ startDate: "2026-11-18", endDate });
  });

  it("天星找局不显示其他技法的日期范围预设", () => {
    render(<TianxingZeriPanel compact dateStr="2026-10-17" zone="+08:00" />);
    expect(screen.queryByRole("button", { name: "今日" })).toBeNull();
    expect(screen.queryByRole("button", { name: "3天" })).toBeNull();
  });

  it("逐时辰扫描=真实引擎结果：命中行/时刻/局徽章与 qimenScanEngine 现算逐项一致；进度回调透传", async () => {
    const progress = vi.fn();
    const view = render(<ZeriScanWorkbench {...(qimenWorkbenchProps({
      runScan: (args: any) => QMSE.scanQimen({ ...args, onProgress: (p: any) => { progress(p); args.onProgress?.(p); } }),
    }) as any)} />);
    setZeriScanMoment("结束", { time: "12:00" });
    const cfg = cfgFromInputs();
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const expected: any = await QMSE.scanQimen({
      cfg,
      geoParams: { zone: "+08:00", ad: 1 },
      options: QIMEN_OPTIONS,
      tree: QMCT.compileQimenTree(qimenAllJuTree() as any),
    });
    expect(expected.intervals.length).toBeGreaterThan(0);
    await waitFor(() => expect(view.container.textContent).toContain(`共 ${expected.intervals.length} 个时段`));
    const text = view.container.textContent || "";
    for (const row of expected.intervals) {
      expect(text, `行 ${row.start}`).toContain(row.start);
      expect(text, `行 ${row.end}`).toContain(row.end);
    }
    expect(text).toContain(expected.intervals[0].juText);
    // 进度回调透传（末次 done=total，hits=命中行数）
    expect(progress).toHaveBeenCalled();
    const last = progress.mock.calls[progress.mock.calls.length - 1][0];
    expect(last.done).toBe(last.total);
    expect(last.hits).toBe(expected.intervals.length);
  });

  it("扫描中进度上屏 + 取消：stub 扫描器 onProgress 显示「扫描中 1/2 样」，取消后收口", async () => {
    let rejectScan: (e: any) => void = () => {};
    const runScan = vi.fn((args: any) => new Promise((resolve, reject) => {
      rejectScan = reject;
      args.signal?.addEventListener?.("abort", () => {
        const err: any = new Error("scan aborted");
        err.name = "AbortError";
        reject(err);
      });
      args.onProgress?.({ done: 1, total: 2, hits: 0, partial: [] });
      void resolve;
    }));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ runScan }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(screen.getByText(/扫描中 1\/2 样 · 已命中 0/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "取消扫描" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "取消扫描" })).toBeNull());
    expect(runScan).toHaveBeenCalledTimes(1);
    const text = document.body.textContent || "";
    expect(text).not.toContain("找局失败");
    void rejectScan;
  });

  it("条件编译不通过：不发起扫描并显式报错；引擎异常（起止倒挂）如实上屏", async () => {
    const runScan = vi.fn();
    const view = render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ runScan, uiTree: { kind: "group", children: [] } as ZeriUiNode }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain("请修正搜索条件"));
    expect(runScan).not.toHaveBeenCalled();

    // 引擎异常路径：结束早于开始 → 引擎抛「时间范围无效」
    const view2 = render(<ZeriScanWorkbench {...(qimenWorkbenchProps() as any)} />);
    setZeriScanMoment("结束", { date: "2026-10-16" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view2.container.textContent).toContain("时间范围无效"));
  });

  it("结果行点击=该时刻预览（onPreviewMoment 收冻结行 pick/pickEnd）；「详情▼」=冻结树逐叶判读", async () => {
    const onPreviewMoment = vi.fn();
    const view = render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ onPreviewMoment }) as any)} />);
    setZeriScanMoment("结束", { time: "12:00" });
    const cfg = cfgFromInputs();
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const expected: any = await QMSE.scanQimen({
      cfg, geoParams: { zone: "+08:00", ad: 1 }, options: QIMEN_OPTIONS,
      tree: QMCT.compileQimenTree(qimenAllJuTree() as any),
    });
    const row = expected.intervals[0];
    await waitFor(() => expect(screen.getAllByRole("button", { name: row.start }).length).toBeGreaterThan(0));
    // 点击「开始」= 起始 pick 起盘（首行；行序渲染，[0] 即首行单元）
    fireEvent.click(screen.getAllByRole("button", { name: row.start })[0]);
    expect(onPreviewMoment).toHaveBeenLastCalledWith(row.pick, expect.objectContaining({ options: QIMEN_OPTIONS, geo: expect.objectContaining({ zone: "+08:00" }) }));
    // 点击「结束」= 结束 pick 起盘（[0] 即首行的结束单元）
    fireEvent.click(screen.getAllByRole("button", { name: row.end })[0]);
    expect(onPreviewMoment).toHaveBeenLastCalledWith(row.pickEnd, expect.objectContaining({ options: QIMEN_OPTIONS, geo: expect.objectContaining({ zone: "+08:00" }) }));
    // 详情 = 冻结判读树（设定/实际，实际值=引擎在 pick 现算）
    fireEvent.click(screen.getAllByRole("button", { name: "详情 ▼" })[0]);
    await waitFor(() => expect(view.container.textContent).toContain("实际"));
    const explain: any = QMSE.explainQimenAt({
      geoParams: { zone: "+08:00", ad: 1 }, options: QIMEN_OPTIONS,
      tree: QMCT.compileQimenTree(qimenAllJuTree() as any), t: row.pick,
    });
    expect(explain.tree.pass).toBe(true);
    expect(view.container.textContent).toContain(`实际 ${explain.tree.actual}`);
  });

  it("冻结纪律：扫描后改动输入 → 「上一次找局」警示；结果行仍按冻结值可判读", async () => {
    const view = render(<ZeriScanWorkbench {...(qimenWorkbenchProps() as any)} />);
    setZeriScanMoment("结束", { time: "12:00" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain("共 7 个时段"));
    expect(view.container.textContent).not.toContain("上一次找局");
    // 回「扫描设置」改输入 → 旧结果标「上一次找局」
    fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
    setZeriScanMoment("结束", { time: "06:00" });
    fireEvent.click(screen.getByRole("tab", { name: /找局结果/ }));
    expect(view.container.textContent).toContain("上一次找局");
    // 结果行仍可判读（冻结值）
    fireEvent.click(screen.getAllByRole("button", { name: "详情 ▼" })[0]);
    await waitFor(() => expect(view.container.textContent).toContain("实际"));
  });

  it("地点缺省取宿主 chart.params（经纬度预填；面板传入 defaultGeo）", () => {
    const wb = render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ defaultGeo: { lat: "39.9", lon: "116.4" } }) as any)} />);
    expect((screen.getByLabelText("找局纬度") as HTMLInputElement).value).toBe("39.9");
    expect((screen.getByLabelText("找局经度") as HTMLInputElement).value).toBe("116.4");
    wb.unmount();
    // 面板级：宿主 chart.params.latitude/longitude → 工作台预填
    const view = render(<BaziZeriPanel {...DT} chart={{ params: { latitude: 39.9, longitude: 116.4 } } as any} />);
    expect((screen.getByLabelText("找局纬度") as HTMLInputElement).value).toBe("39.9");
    expect((screen.getByLabelText("找局经度") as HTMLInputElement).value).toBe("116.4");
    view.unmount();
  });

  it("冻结树取「剔停用后」形：判读「设定」列与快照条件描述都不含停用行（叶序 zip 不错位）", async () => {
    const snapTexts: Array<string | null> = [];
    const twoLeafTree: ZeriUiNode = {
      kind: "group",
      children: [
        { kind: "leaf", type: "ju_info", params: { dun: "", juShu: ["一", "二", "三", "四", "五", "六", "七", "八", "九"], sanYuan: [] } },
        { kind: "leaf", type: "pattern_ji", enabled: false, params: { names: ["青龙回首"], palaces: [], matchMode: "any" } },
      ],
    } as ZeriUiNode;
    const view = render(
      <ZeriScanWorkbench {...(qimenWorkbenchProps({
        uiTree: twoLeafTree,
        onSnapshotText: (t: string | null) => { if (t) snapTexts.push(t); },
        snapshotBuilder: (f: any) => JSON.stringify(f.uiTree),
      }) as any)} />,
    );
    setZeriScanMoment("结束", { time: "02:00" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain("共 "));
    // 快照上抛的冻结 UI 树=只含启用叶（停用的 pattern_ji 已剔除）
    const snapFrozen = JSON.parse(snapTexts[snapTexts.length - 1] as string);
    expect(snapFrozen.children).toHaveLength(1);
    expect(snapFrozen.children[0].type).toBe("ju_info");
    // 判读「设定」列也只配对启用叶：出现局象摘要，不出现停用行摘要（青龙回首）
    fireEvent.click(screen.getAllByRole("button", { name: "详情 ▼" })[0]);
    await waitFor(() => expect(view.container.textContent).toContain("设定"));
    expect(view.container.textContent).toContain("一局/二局");
    expect(view.container.textContent).not.toContain("青龙回首");
  });

  it("逐日扫描（黄历日粒度口径）：行折叠/天数与 scanHuangli 现算一致；无地点输入", async () => {
    const view = render(
      <ZeriScanWorkbench
        {...({
          label: "黄历择日",
          registry: ZERI_CONDITION_REGISTRIES.huangli,
          uiTree: huangliAllTermsTree(),
          options: {},
          zone: "+08:00",
          step: "daily",
          needsGeo: false,
          seedDate: "2026-10-17",
          runScan: HLSE.scanHuangli as any,
          explainAt: HLSE.explainHuangliAt as any,
          badgeColumns: [{ label: "黄历", pick: (row: any) => String(row.badge || "—") }],
          durationOf: (row: any) => `${row.days} 天`,
          schemeStore: SS.huangliZeriSchemeStore as any,
          schemeFileLabel: "黄历择日方案",
          onPreviewMoment: vi.fn(),
        } as any)}
      />,
    );
    expect(screen.queryByLabelText("找局纬度")).toBeNull();
    expect(view.container.textContent).toContain("逐日");
    setZeriScanMoment("结束", { date: "2026-10-19" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const expected: any = await HLSE.scanHuangli({
      cfg: { startDate: "2026-10-17", endDate: "2026-10-19" },
      tree: HLCT.compileHuangliTree(huangliAllTermsTree() as any),
    });
    expect(expected.intervals.length).toBeGreaterThan(0);
    await waitFor(() => expect(view.container.textContent).toContain(`共 ${expected.intervals.length} 个日段`));
    for (const row of expected.intervals) {
      expect(view.container.textContent).toContain(row.start);
      expect(view.container.textContent).toContain(`${row.days} 天`);
    }
  });
});

// Tabs expose matching panels.
describe("方案库（原版 schemeStore 实例）", () => {
  it("本命资料按参考方案结构保存，找局仍接收冻结本命", async () => {
    const natal = { yearZhi: "午", dayGan: "壬", dayZhi: "辰", label: "庚午年 壬辰日" };
    const natalInput = { date: "1990-05-18", time: "08:30", zone: "+08:00", gender: 1 };
    const runScan = vi.fn(async () => ({ intervals: [], truncated: false }));
    const options = { ...QIMEN_OPTIONS, _natal: natal, _natalInput: natalInput };
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ options, runScan }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(runScan).toHaveBeenCalledWith(expect.objectContaining({ options })));
    expect(SS.qimenZeriSchemeStore.listHistory()[0].config).toMatchObject({ options: QIMEN_OPTIONS, natal, natalInput });
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
    fireEvent.change(screen.getByLabelText("方案名"), { target: { value: "本命方案" } });
    fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
    const config = SS.qimenZeriSchemeStore.listSchemes()[0].config;
    expect(config).toMatchObject({ options: QIMEN_OPTIONS, natal, natalInput });
    expect(config.options).not.toHaveProperty("_natal");
  });

  it("offers a keyboard-focusable button to open the scheme file picker", () => {
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps() as any)} />);
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
    const input = screen.getByLabelText("导入方案文件") as HTMLInputElement;
    const openPicker = vi.spyOn(input, "click").mockImplementation(() => {});
    const button = screen.getByRole("button", { name: "导入方案(JSON)" });
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(openPicker).toHaveBeenCalledOnce();
  });

  it("保存/载入/改名/删除：storageKey 走原版实例；载入回灌 cfg/geo/options/tree", async () => {
    const onLoadScheme = vi.fn();
    const onTreeChange = vi.fn();
    const tree = qimenAllJuTree();
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ uiTree: tree, onLoadScheme, onTreeChange }) as any)} />);
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
    fireEvent.change(screen.getByLabelText("方案名"), { target: { value: "开庭吉时" } });
    fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
    const saved = SS.qimenZeriSchemeStore.listSchemes();
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("开庭吉时");
    expect(saved[0].config.cfg.startDate).toBe("2026-10-17");
    expect(saved[0].tree).toEqual(JSON.parse(JSON.stringify(tree)));

    // 改活值（载入后应被方案回灌覆盖）
    fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
    setZeriScanMoment("结束", { date: "2026-11-01" });
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
    // 载入 → 回灌 cfg/geo/options/tree（载入后自动回「扫描设置」）
    fireEvent.click(screen.getByRole("button", { name: "载入" }));
    expect(readZeriScanMoment("结束").date).toBe("2026-10-17");
    expect(onTreeChange).toHaveBeenCalledWith(saved[0].tree);
    expect(onLoadScheme).toHaveBeenCalledTimes(1);

    // 改名需在方案库里操作
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));

    // 改名（同名覆盖语义）
    fireEvent.click(screen.getByRole("button", { name: "改名" }));
    fireEvent.change(screen.getByLabelText("方案新名"), { target: { value: "签约吉时" } });
    fireEvent.click(screen.getByRole("button", { name: "存" }));
    expect(SS.qimenZeriSchemeStore.listSchemes()[0].name).toBe("签约吉时");

    // 删除
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(SS.qimenZeriSchemeStore.listSchemes()).toHaveLength(0);
  });

  it("导出=原版格式头 JSON；导入同名覆盖；格式不符显式拒绝（mismatchMsg）", async () => {
    const clicks: Array<{ href: string; download: string }> = [];
    const spy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
    try {
      render(<ZeriScanWorkbench {...(qimenWorkbenchProps() as any)} />);
      fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
      fireEvent.change(screen.getByLabelText("方案名"), { target: { value: "甲方案" } });
      fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
      fireEvent.click(screen.getByRole("button", { name: "导出全部(JSON)" }));
      expect(clicks).toHaveLength(1);
      expect(clicks[0].download).toContain("奇门择日方案");
      const exportedText = clicks[0].href.startsWith("data:") ? decodeURIComponent(clicks[0].href.split(",")[1]) : "";
      const exported = JSON.parse(exportedText);
      expect(exported.format).toBe("horosa-qimen-zeri-schemes");
      expect(exported.schemes).toHaveLength(1);

      // 格式不符（天星导出格式）→ 显式拒绝，不落库
      const tianxingDoc = JSON.stringify({ format: "horosa-zeri-schemes", version: 1, schemes: [{ name: "x", tree: tree0() }] });
      fireEvent.change(screen.getByLabelText("导入方案文件"), {
        target: { files: [new File([tianxingDoc], "wx.json", { type: "application/json" })] },
      });
      await waitFor(() => expect(document.body.textContent || "").toContain("不是奇门择日方案导出文件"));
      expect(SS.qimenZeriSchemeStore.listSchemes()).toHaveLength(1);

      // 合法导入（同名覆盖）
      fireEvent.change(screen.getByLabelText("导入方案文件"), {
        target: { files: [new File([exportedText], "qm.json", { type: "application/json" })] },
      });
      await waitFor(() => expect(document.body.textContent || "").toContain("已导入 1 个方案"));
      expect(SS.qimenZeriSchemeStore.listSchemes()).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("找局后「最近找局」历史出现该次配置（pushHistory 原版口径）", async () => {
    const runScan = vi.fn(async () => ({ intervals: [], truncated: false }));
    render(<ZeriScanWorkbench {...(qimenWorkbenchProps({ runScan }) as any)} />);
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(runScan).toHaveBeenCalledTimes(1));
    const history = SS.qimenZeriSchemeStore.listHistory();
    expect(history.length).toBeGreaterThan(0);
    expect(history[0].config.cfg.startDate).toBe("2026-10-17");
    fireEvent.click(screen.getByRole("tab", { name: /方案库/ }));
    await waitFor(() => expect(screen.getByText(/最近找局/)).toBeTruthy());
  });
});

function tree0() {
  return { kind: "group", children: [{ kind: "leaf", type: "aspect", params: {} }] };
}

describe("分册面板接线", () => {
  it("八字面板：工作台逐时辰找局 → 结果行点击=面板内按 pick 起盘预览（真实引擎）+ 返回宿主 + 快照附冻结命中段", async () => {
    const view = render(<BaziZeriPanel {...DT} dateStr="2026-11-20" />);
    setZeriScanMoment("结束", { time: "12:00" });
    const cfg = cfgFromInputs();
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const baziOptions = { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年" };
    const baziTree = compileUiTree(ZERI_CONDITION_REGISTRIES.bazi, defaultTreeFor(ZERI_CONDITION_REGISTRIES.bazi));
    expect(baziTree.ok).toBe(true);
    const expected: any = await BZSE.scanBazi({
      cfg,
      geoParams: { zone: "+08:00", ad: 1 },
      options: baziOptions,
      tree: baziTree.compiled,
    });
    expect(expected.intervals.length).toBeGreaterThan(0);
    await waitFor(() => expect(view.container.textContent).toContain(`共 ${expected.intervals.length} 个时段`));
    const row = expected.intervals[0];
    // 点击结果行 → 面板内预览
    fireEvent.click(screen.getByRole("button", { name: row.start }));
    await waitFor(() => expect(view.container.textContent).toContain("找局预览"));
    expect(view.container.textContent).toContain("未回写宿主");
    const pickPan: any = BZSE.computeBaziScanPan(
      { zone: "+08:00", ad: 1 }, baziOptions, row.pick.slice(0, 10), row.pick.slice(11),
    );
    const pickDayGz = pickPan.four.day.ganzi || pickPan.four.day.ganZhi;
    expect(view.container.textContent).toContain(`${pickDayGz}　纳音`);
    // 快照（同屏唯一 zeri.scan）：附冻结命中段
    const snaps = collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].text).toContain("[命中时段]");
    expect(snaps[0].text).toContain(row.pillarText);
    // 返回宿主时刻（不回写宿主=不改 props，仅面板预览态）
    fireEvent.click(screen.getByRole("button", { name: "返回宿主时刻" }));
    expect(view.container.textContent).not.toContain("找局预览");
    const hostPan: any = BZSE.computeBaziScanPan({ zone: "+08:00", ad: 1 }, baziOptions, "2026-11-20", "09:20:00");
    expect(view.container.textContent).toContain(`${hostPan.four.day.ganzi || hostPan.four.day.ganZhi}　纳音`);
  });

  it("黄历面板：日粒度工作台接线（真实 scanHuangli 对拍，无时刻/地点输入）", async () => {
    const view = render(<HuangliZeriPanel dateStr="2026-10-17" zone="+08:00" />);
    expect(view.container.textContent).toContain("找局工作台");
    expect(screen.queryByLabelText("找局纬度")).toBeNull();
    setZeriScanMoment("结束", { date: "2026-10-19" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const hlTree = compileUiTree(ZERI_CONDITION_REGISTRIES.huangli, defaultTreeFor(ZERI_CONDITION_REGISTRIES.huangli));
    const expected: any = await HLSE.scanHuangli({ cfg: { startDate: "2026-10-17", endDate: "2026-10-19" }, tree: hlTree.compiled });
    await waitFor(() => expect(view.container.textContent).toContain(`共 ${expected.intervals.length} 个日段`));
    if (expected.intervals.length === 0) {
      expect(view.container.textContent).toContain("时间范围内无满足条件的日子");
    }
  });

  it("天星面板：找局工作台已接线（桌面/网页同一 electionscan/scan 通道）；取数失败上屏真实传输错误", async () => {
    const view = render(<TianxingZeriPanel {...DT} />);
    expect(view.container.textContent).toContain("找局工作台");
    // vitest 无后端/无 Tauri 桥 → 点击找局真发请求并失败，必须上屏真实传输错误（不是 blanket「需后端」）
    fireEvent.change(screen.getByLabelText("找局纬度"), { target: { value: "39.9" } });
    fireEvent.change(screen.getByLabelText("找局经度"), { target: { value: "116.4" } });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain("本地预测服务不可达"));
    expect(view.container.textContent).toContain("electionscan/scan");
    expect(view.container.textContent).not.toContain("需后端");
  });

  it("奇门/紫微/六壬/三式/太乙面板：占位已换真实工作台（找局按钮 + 方案库 + 结果区）", () => {
    const panels: Array<[string, any]> = [
      ["奇门", QimenZeriPanel], ["紫微", ZiweiZeriPanel], ["六壬", LiurengZeriPanel],
      ["三式", SanshiZeriPanel], ["太乙", TaiyiZeriPanel],
    ];
    for (const [name, Panel] of panels) {
      const view = render(<Panel {...DT} />);
      expect(view.container.textContent, `${name} 占位应消失`).not.toContain("未接 UI 时间轴");
      expect(view.container.textContent, `${name} 工作台`).toContain("找局工作台");
      expect(screen.getByRole("button", { name: "找局" }), `${name} 找局按钮`).toBeTruthy();
      expect(screen.getByRole("tab", { name: /方案库/ }), `${name} 方案库`).toBeTruthy();
      expect(screen.getByRole("tab", { name: /找局结果/ }), `${name} 结果区`).toBeTruthy();
      view.unmount();
    }
  });
});

describe("采用找局结果 · 写回宿主（只写时空事实，不重算扫描）", () => {
  it("工作台「采用」：onAdoptMoment 收到冻结行时刻/时区/经纬度；载荷不含扫描判读或结果行", async () => {
    const onAdoptMoment = vi.fn();
    const runScan = vi.fn(QMSE.scanQimen);
    const view = render(
      <ZeriScanWorkbench
        {...(qimenWorkbenchProps({
          defaultGeo: { lat: "39.9", lon: "116.4", pos: "北京" },
          onAdoptMoment,
          runScan,
        }) as any)}
      />,
    );
    setZeriScanMoment("结束", { time: "12:00" });
    const cfg = cfgFromInputs();
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const expected: any = await QMSE.scanQimen({
      cfg,
      geoParams: { zone: "+08:00", lat: 39.9, lon: 116.4, gpsLat: 39.9, gpsLon: 116.4, pos: "北京", ad: 1, gender: 1 },
      options: QIMEN_OPTIONS,
      tree: QMCT.compileQimenTree(qimenAllJuTree() as any),
    });
    const row = expected.intervals[0];
    await waitFor(() => expect(screen.getAllByRole("button", { name: "采用" }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole("button", { name: "采用" })[0]);
    expect(onAdoptMoment).toHaveBeenCalledTimes(1);
    const payload = onAdoptMoment.mock.calls[0][0];
    expect(payload).toEqual({
      moment: row.pick,
      dateStr: row.pick.slice(0, 10),
      timeStr: row.pick.slice(11),
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      pos: "北京",
    });
    // 载荷只含时空事实：绝不携带扫描判读/结果行/条件树
    expect(Object.keys(payload).sort()).toEqual(["dateStr", "latitude", "longitude", "moment", "pos", "timeStr", "zone"]);
    expect(view.container.textContent).toContain(`已采用 ${payload.dateStr} ${payload.timeStr}`);
    expect(runScan).toHaveBeenCalledTimes(1);
    // 采用后清掉面板内预览态（宿主时刻生效）
    expect(view.container.textContent).not.toContain("找局预览");
  });

  it("无宿主回调时不渲染「采用」：不制造不可用的死按钮", async () => {
    const view = render(<ZeriScanWorkbench {...(qimenWorkbenchProps() as any)} />);
    setZeriScanMoment("结束", { time: "12:00" });
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain("共 "));
    expect(screen.queryByRole("button", { name: "采用" })).toBeNull();
  });

  it("ZeriBoard 接线：采用 → onRecalculate 收到 date/time/zone 补丁；经纬度映射由纯函数覆盖", async () => {
    const onRecalculate = vi.fn();
    const chart = { kind: "zeri", params: { date: "2026-10-17", time: "09:20", zone: "+08:00" } };
    const view = render(
      <ZeriBoard chart={chart} dateStr="2026-10-17" timeStr="09:20" zone="+08:00" initialTab="huanglizeri" onRecalculate={onRecalculate} />,
    );
    await screen.findByRole("button", { name: "找局结束" });
    setZeriScanMoment("结束", { date: "2027-10-16" });
    const hlTree = compileUiTree(ZERI_CONDITION_REGISTRIES.huangli, defaultTreeFor(ZERI_CONDITION_REGISTRIES.huangli));
    expect(hlTree.ok).toBe(true);
    const expected: any = await HLSE.scanHuangli({
      cfg: { startDate: "2026-10-17", endDate: "2027-10-16" },
      tree: hlTree.compiled,
    });
    expect(expected.intervals.length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    await waitFor(() => expect(view.container.textContent).toContain(`共 ${expected.intervals.length} 个日段`));
    fireEvent.click(screen.getAllByRole("button", { name: "采用" })[0]);
    expect(onRecalculate).toHaveBeenCalledTimes(1);
    const patch = onRecalculate.mock.calls[0][0];
    expect(patch.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(patch.time).toMatch(/^\d{2}:\d{2}(:\d{2})?$/);
    expect(patch.zone).toBe("+08:00");
    expect(patch).not.toHaveProperty("intervals");
    expect(patch).not.toHaveProperty("tree");
    expect(view.container.textContent).toContain("已采用");

    // 纯函数：冻结经纬度/地点映射进宿主补丁；不得夹带扫描结果
    expect(buildZeriAdoptPatch({
      moment: "2026-10-17 12:00", dateStr: "2026-10-17", timeStr: "12:00",
      zone: "+08:00", latitude: 39.9, longitude: 116.4, pos: "北京",
    })).toEqual({
      date: "2026-10-17", time: "12:00", zone: "+08:00",
      latitude: 39.9, longitude: 116.4, cityName: "北京", place: "北京",
    });
  });
});
