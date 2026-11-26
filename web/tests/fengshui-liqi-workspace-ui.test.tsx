import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import {
  FengshuiEngineWorkspacePanel, LIQI_SCHOOLS, SCHOOL_GROUPS, MODE_OPTIONS, TIPS, BAGUA_TIPS, MEMBER_RULE,
  BAGUA_METHODS, FILTERS, CENTER_OPTIONS, PERIOD_OPTIONS, TAG_LABEL,
} from "../src/renderers/FengshuiEngineWorkspacePanel";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { clearModuleAISnapshot, loadModuleAISnapshot } from "../src/platform/fengshui/moduleAiSnapshot.js";
import { buildSnapshot } from "../src/platform/fengshui/LiqiWorkspace.jsx";
import { xuankong } from "../src/platform/fengshui/xuankong.js";
import { mingli } from "../src/platform/fengshui/mingli.js";
import oracle from "./fixtures/fengshui-engine-liqi-original-source-oracle.json";

/**
 * 风水理气工作台（原版 LiqiWorkspace.js 逐字副本接线）验收：
 *  - 十八派与 FengShuiMain 的 LIQI_SCHOOLS 完全一致；每派缺省参数真挂载不崩（原版 mount 冒烟口径）；
 *  - 参数不足 → 原版「参数不足,尚未起盘」卡（不臆造盘面）；AI 快照不注册；
 *  - 有真实结果 → 快照文本与原版 buildSnapshot 同源同文（wiring 校验），桥进 fengshui.liqi-workspace；
 *  - 面板文字常量与 FengShuiMain 原版逐字一致（meta.uiConstants 金标）。
 */

const META = (oracle as any).meta;

function selectSchool(value: string) {
  chooseSelectValue("风水画布与理气流派", value);
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  clearModuleAISnapshot("fengshui");
  clearModuleAISnapshot("fengshui");
  // 原版 mount 冒烟同款环境补丁（jsdom 无 ResizeObserver / matchMedia）。
  if (!(window as any).ResizeObserver) {
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
  if (!window.matchMedia) {
    (window as any).matchMedia = (query: string) => ({
      matches: false, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("风水理气工作台 · 原版 LiqiWorkspace 接线", () => {
  it.each([["zibai", "日紫白"], ["zeri", "候选日课"]])("%s 的日期可启用、编辑和清空", async (school, label) => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool(school);
    const selectDate = `${label}日期`;
    expect(screen.queryByRole("button", { name: selectDate })).toBeNull();
    const toggle = screen.getByLabelText(label, { exact: true });
    fireEvent.click(within(toggle).getByText("启用", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: selectDate }));
    const editor = within(screen.getByRole("dialog", { name: `${selectDate}时间编辑器` }));
    expect(editor.getByRole("combobox", { name: "日期" })).toBeEnabled();
    expect(editor.queryByRole("combobox", { name: "小时" })).toBeNull();
    const year = editor.getByRole("spinbutton", { name: "年份" });
    fireEvent.focus(year);
    fireEvent.change(year, { target: { value: "2024" } });
    fireEvent.keyDown(year, { key: "Enter" });
    expect(screen.getByRole("button", { name: selectDate })).toHaveTextContent(/2024-/);
    fireEvent.keyDown(year, { key: "Escape" });
    fireEvent.click(within(toggle).getByText("不用", { exact: true }));
    expect(screen.queryByRole("button", { name: selectDate })).toBeNull();
    if (school === "zibai") expect(screen.queryByLabelText("时(0-23,空=不显)")).toBeNull();
  });

  it("面板文字常量与原版 FengShuiMain 逐字一致（金标 meta.uiConstants）", () => {
    expect(META.uiConstants.LIQI_SCHOOLS).toEqual(LIQI_SCHOOLS);
    expect(LIQI_SCHOOLS).toHaveLength(18);
    expect(META.uiConstants.MODE_OPTIONS).toEqual(MODE_OPTIONS);
    expect(META.uiConstants.SCHOOL_GROUPS).toEqual(SCHOOL_GROUPS);
    expect(META.uiConstants.TIPS).toEqual(TIPS);
    expect(META.uiConstants.BAGUA_TIPS).toEqual(BAGUA_TIPS);
    expect(META.uiConstants.MEMBER_RULE).toEqual(MEMBER_RULE);
    expect(META.uiConstants.BAGUA_METHODS).toEqual(BAGUA_METHODS);
    expect(META.uiConstants.FILTERS).toEqual(FILTERS);
    expect(META.uiConstants.CENTER_OPTIONS).toEqual(CENTER_OPTIONS);
    expect(META.uiConstants.PERIOD_OPTIONS).toEqual(PERIOD_OPTIONS);
    expect(META.uiConstants.TAG_LABEL).toEqual(TAG_LABEL);
  });

  it.each(LIQI_SCHOOLS.map((s) => [s]))("流派 %s 缺省参数真挂载不崩、左栏参数列在", async (school) => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool(school);
    await waitFor(() => {
      expect(document.querySelector(".horosa-fengshui-liqi")).toBeTruthy();
      expect(document.querySelector(".horosa-fengshui-liqi-params")).toBeTruthy();
    });
    expect((document.querySelector(".horosa-fengshui-liqi") as HTMLElement).textContent!.length).toBeGreaterThan(0);
  });

  it("命理派缺省（命主年未填）= 原版不可用态：参数不足卡；无真实结果不注册快照", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("mingli");
    await waitFor(() => expect(screen.getByText("参数不足,尚未起盘")).toBeTruthy());
    expect(screen.getByText(/命理派须先在参数中填写「命主年」/)).toBeTruthy();
    expect(screen.getByLabelText("命主年（空=未录）")).toHaveValue(null);
    // 无真实结果时：挂载注册表为空，且持久化仓库也不得出现 fengshui 快照（不写假数据）。
    expect(collectMountedAiSnapshots()).toEqual([]);
    expect(loadTechniqueSnapshot("fengshui")).toBeNull();
    // 填命主年 → 真实盘与快照（原版 mingli 引擎逐字输出）
    fireEvent.change(screen.getByLabelText("命主年（空=未录）"), { target: { value: "1990" } });
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.liqi-workspace"));
    const snap = collectAiSnapshots().find((s) => s.id === "fengshui.liqi-workspace")!;
    const expected = buildSnapshot("mingli", mingli({ mingYear: 1990, isMale: true, zhaiZuoGua: "坎" }));
    expect(snap.text).toBe(expected);
    expect(snap.text).toContain("【风水·命理派】");
  });

  it("玄空飞星缺省起盘：快照与原版 buildSnapshot 同源同文（wiring 校验），并由 moduleAiSnapshot shim 留存", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("xuankong");
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.liqi-workspace"));
    const stored = loadModuleAISnapshot("fengshui");
    expect(stored && stored.meta && stored.meta.source).toBe("liqi");
    expect(document.body.textContent).toContain("理气起盘 · 玄空飞星");     // 原版快捷条口径提示
    const expected = buildSnapshot("xuankong", xuankong(9, "午", {
      year: new Date().getFullYear(), month: undefined, jian: false, tiVariant: "shen", deg: "",
      yinYangZhai: "yang", school: "shen", jianBoundary: 3, wuHuangSplit: "xiagua", shousha: {},
    }));
    expect(stored!.content).toBe(expected);
    expect(stored!.content).toContain("【风水·玄空飞星】");
    expect(document.querySelector("svg")).toBeTruthy();     // 中栏洛书盘（SVG）
  });

  it("切到画布派：理气工作台隐藏保活（display:none），参数不丢；切回后同一状态", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("xuankong");
    await waitFor(() => expect(document.querySelector(".horosa-fengshui-liqi")).toBeTruthy());
    chooseSelectValue("元运", "5");
    selectSchool("naqi");
    expect(screen.getByTestId("fengshui-liqi-workspace-host").style.display).toBe("none");
    selectSchool("xuankong");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "5"));
  });
});
